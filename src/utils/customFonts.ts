import { useEffect, useState } from 'react';
import type { ConcreteFontId, CustomFontId, CustomFontMeta, FontPresetId } from '../types/iptv';
import { FONT_STACKS } from '../constants/themes';

export const CUSTOM_FONT_PREFIX = 'custom:';
export const DEFAULT_FONT_PROFILE_ID = 'default';
export const MAX_CUSTOM_FONTS_PER_PROFILE = 10;
export const MAX_CUSTOM_FONT_BYTES = 2 * 1024 * 1024; // 2 MB
export const CUSTOM_FONTS_EVENT = 'retrosat-custom-fonts-updated';

const DB_NAME = 'retrosat_custom_fonts_db';
const DB_VERSION = 1;
const STORE_NAME = 'fonts';
const META_CACHE_KEY = 'retrosat_custom_fonts_meta_v1';

interface StoredCustomFontRecord extends CustomFontMeta {
  data: ArrayBuffer;
}

export type UploadCustomFontResult =
  | { ok: true; font: CustomFontMeta }
  | {
      ok: false;
      error:
        | 'invalid_type'
        | 'too_large'
        | 'limit_reached'
        | 'invalid_font'
        | 'storage_error';
    };

let memoryCache: CustomFontMeta[] | null = null;
const registeredFaces = new Map<string, FontFace>();
let initPromise: Promise<CustomFontMeta[]> | null = null;

export function isCustomFontId(value: unknown): value is CustomFontId {
  return typeof value === 'string' && value.startsWith(CUSTOM_FONT_PREFIX) && value.length > CUSTOM_FONT_PREFIX.length;
}

export function toCustomFontId(fontId: string): CustomFontId {
  return `${CUSTOM_FONT_PREFIX}${fontId}`;
}

export function extractCustomFontKey(value: string): string | null {
  if (!isCustomFontId(value)) return null;
  return value.slice(CUSTOM_FONT_PREFIX.length);
}

function readMetaCache(): CustomFontMeta[] {
  if (memoryCache !== null) return memoryCache;
  if (typeof window === 'undefined') {
    memoryCache = [];
    return memoryCache;
  }
  try {
    const raw = window.localStorage.getItem(META_CACHE_KEY);
    if (!raw) {
      memoryCache = [];
      return memoryCache;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryCache = parsed.filter(
        (item): item is CustomFontMeta =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.familyName === 'string' &&
          (item.format === 'ttf' || item.format === 'otf')
      ).map((item) => ({
        ...item,
        profileId: typeof item.profileId === 'string' ? item.profileId : DEFAULT_FONT_PROFILE_ID,
        fileName: typeof item.fileName === 'string' ? item.fileName : `${item.name}.${item.format}`,
        sizeBytes: typeof item.sizeBytes === 'number' ? item.sizeBytes : 0,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
      }));
      return memoryCache;
    }
  } catch {
    // Ignore storage read errors
  }
  memoryCache = [];
  return memoryCache;
}

function writeMetaCache(list: CustomFontMeta[]): void {
  memoryCache = list;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(META_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors for metadata
  }
  window.dispatchEvent(new CustomEvent(CUSTOM_FONTS_EVENT, { detail: list }));
}

export function getCachedCustomFonts(profileId: string = DEFAULT_FONT_PROFILE_ID): CustomFontMeta[] {
  return readMetaCache().filter((f) => (f.profileId || DEFAULT_FONT_PROFILE_ID) === profileId);
}

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open custom font store'));
  });
}

function stripData(rec: StoredCustomFontRecord): CustomFontMeta {
  return {
    id: rec.id,
    profileId: rec.profileId || DEFAULT_FONT_PROFILE_ID,
    name: rec.name,
    fileName: rec.fileName,
    format: rec.format,
    sizeBytes: rec.sizeBytes,
    familyName: rec.familyName,
    createdAt: rec.createdAt,
  };
}

function hasValidSfntHeader(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  const sig = view.getUint32(0, false);
  // TrueType: 0x00010000, 'true' (0x74727565), 'typ1' (0x74797031)
  // OpenType CFF: 'OTTO' (0x4F54544F)
  return (
    sig === 0x00010000 ||
    sig === 0x4f54544f ||
    sig === 0x74727565 ||
    sig === 0x74797031
  );
}

function deriveFontDisplayName(fileName: string): string {
  const withoutExt = fileName.replace(/\.(ttf|otf)$/i, '').trim();
  const cleaned = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 48) || 'Custom Font';
}

async function registerFontFace(meta: CustomFontMeta, data: ArrayBuffer): Promise<void> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return;
  }
  const existing = registeredFaces.get(meta.id);
  if (existing) {
    document.fonts.delete(existing);
    registeredFaces.delete(meta.id);
  }
  const face = new FontFace(meta.familyName, data.slice(0));
  const loaded = await face.load();
  document.fonts.add(loaded);
  registeredFaces.set(meta.id, loaded);
}

function unregisterFontFace(id: string): void {
  const existing = registeredFaces.get(id);
  if (existing && typeof document !== 'undefined' && document.fonts) {
    document.fonts.delete(existing);
  }
  registeredFaces.delete(id);
}

export function loadAndRegisterAllCustomFonts(): Promise<CustomFontMeta[]> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const db = await openFontDb();
      const records = await new Promise<StoredCustomFontRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as StoredCustomFontRecord[]) || []);
        req.onerror = () => reject(req.error ?? new Error('Read failed'));
      });
      db.close();

      records.sort((a, b) => a.createdAt - b.createdAt);
      const metas: CustomFontMeta[] = [];
      for (const rec of records) {
        const meta = stripData(rec);
        metas.push(meta);
        if (rec.data instanceof ArrayBuffer) {
          try {
            await registerFontFace(meta, rec.data);
          } catch {
            // Skip unreadable font face without crashing app startup
          }
        }
      }
      writeMetaCache(metas);
      return metas;
    } catch {
      return readMetaCache();
    }
  })();
  return initPromise;
}

export async function saveCustomFont(
  file: File,
  profileId: string = DEFAULT_FONT_PROFILE_ID
): Promise<UploadCustomFontResult> {
  const lowerName = file.name.toLowerCase();
  let format: 'ttf' | 'otf' | null = null;
  if (lowerName.endsWith('.ttf')) format = 'ttf';
  else if (lowerName.endsWith('.otf')) format = 'otf';
  if (!format) {
    return { ok: false, error: 'invalid_type' };
  }

  if (file.size <= 0) {
    return { ok: false, error: 'invalid_font' };
  }

  if (file.size > MAX_CUSTOM_FONT_BYTES) {
    return { ok: false, error: 'too_large' };
  }

  const allExisting = await loadAndRegisterAllCustomFonts();
  const profileExisting = allExisting.filter(
    (f) => (f.profileId || DEFAULT_FONT_PROFILE_ID) === profileId
  );
  if (profileExisting.length >= MAX_CUSTOM_FONTS_PER_PROFILE) {
    return { ok: false, error: 'limit_reached' };
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return { ok: false, error: 'storage_error' };
  }

  if (!hasValidSfntHeader(buffer)) {
    return { ok: false, error: 'invalid_font' };
  }

  const id = `cf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const meta: CustomFontMeta = {
    id,
    profileId,
    name: deriveFontDisplayName(file.name),
    fileName: file.name,
    format,
    sizeBytes: file.size,
    familyName: `RetroSatCustom_${id}`,
    createdAt: Date.now(),
  };

  try {
    await registerFontFace(meta, buffer);
  } catch {
    return { ok: false, error: 'invalid_font' };
  }

  const record: StoredCustomFontRecord = {
    ...meta,
    data: buffer,
  };

  try {
    const db = await openFontDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Write failed'));
    });
    db.close();
  } catch {
    unregisterFontFace(meta.id);
    return { ok: false, error: 'storage_error' };
  }

  const next = [...readMetaCache(), meta];
  writeMetaCache(next);
  return { ok: true, font: meta };
}

export async function deleteCustomFont(
  id: string,
  profileId: string = DEFAULT_FONT_PROFILE_ID
): Promise<CustomFontMeta[]> {
  unregisterFontFace(id);
  try {
    const db = await openFontDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Delete failed'));
    });
    db.close();
  } catch {
    // Still remove from metadata cache so UI stays responsive
  }
  const next = readMetaCache().filter((f) => f.id !== id);
  writeMetaCache(next);
  return next.filter((f) => (f.profileId || DEFAULT_FONT_PROFILE_ID) === profileId);
}

export function resolveFontFamily(
  fontId: FontPresetId | undefined | null,
  fallbackId: ConcreteFontId,
  customFonts?: CustomFontMeta[]
): string {
  const fallbackStack = FONT_STACKS[fallbackId] ?? FONT_STACKS.sans_serif;
  if (!fontId || fontId === 'default') {
    return fallbackStack;
  }
  if (isCustomFontId(fontId)) {
    const key = extractCustomFontKey(fontId);
    const list = customFonts ?? readMetaCache();
    const match = key ? list.find((f) => f.id === key) : undefined;
    if (match) {
      return `"${match.familyName}", ${fallbackStack}`;
    }
    return fallbackStack;
  }
  return FONT_STACKS[fontId as ConcreteFontId] ?? fallbackStack;
}

export function formatFontBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(kb >= 1024 * 10 ? 1 : 2)} MB`;
}

export function useCustomFonts(profileId: string = DEFAULT_FONT_PROFILE_ID): CustomFontMeta[] {
  const [fonts, setFonts] = useState<CustomFontMeta[]>(() => getCachedCustomFonts(profileId));

  useEffect(() => {
    let active = true;
    const sync = () => {
      if (active) setFonts(getCachedCustomFonts(profileId));
    };
    window.addEventListener(CUSTOM_FONTS_EVENT, sync);
    void loadAndRegisterAllCustomFonts().then(() => sync());
    return () => {
      active = false;
      window.removeEventListener(CUSTOM_FONTS_EVENT, sync);
    };
  }, [profileId]);

  return fonts;
}
