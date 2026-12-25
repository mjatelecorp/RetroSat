import type { Channel, StreamFormat } from '../types/iptv';

export function detectStreamFormat(url: string, kodiManifestType?: string): StreamFormat {
  const lower = url.toLowerCase().split('?')[0];
  if (kodiManifestType?.toLowerCase().includes('mpd') || lower.endsWith('.mpd')) {
    return 'mpd';
  }
  if (
    kodiManifestType?.toLowerCase().includes('hls') ||
    lower.endsWith('.m3u8') ||
    lower.endsWith('.m3u')
  ) {
    return 'hls';
  }
  if (
    lower.endsWith('.mp4') ||
    lower.endsWith('.mkv') ||
    lower.endsWith('.avi') ||
    lower.endsWith('.mov') ||
    lower.endsWith('.m4v') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.ogg')
  ) {
    return 'mp4';
  }
  if (url.toLowerCase().includes('.mpd')) return 'mpd';
  if (url.toLowerCase().includes('.m3u8')) return 'hls';
  return 'auto';
}

export function buildCallsign(name: string, index: number): string {
  const cleaned = name
    .replace(/\[.*?\]|\(.*?\)/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();

  if (!cleaned) return `CH${String(index + 1).padStart(2, '0')}`;

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 5).toUpperCase();
  }
  const initials = words
    .slice(0, 4)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return initials.length >= 2 ? initials : cleaned.slice(0, 5).toUpperCase();
}

function extractAttr(line: string, attr: string): string | undefined {
  const regex = new RegExp(`${attr}=(?:"([^"]*)"|'([^']*)'|([^\\s,]*))`, 'i');
  const match = line.match(regex);
  if (!match) return undefined;
  return (match[1] ?? match[2] ?? match[3] ?? '').trim() || undefined;
}

function extractAttrValues(line: string, attr: string): string[] {
  const regex = new RegExp(`(?:^|[\\s,])${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s]*))`, 'ig');
  const values: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!raw) continue;
    for (const part of raw.split(/[\s,;]+/)) {
      const cleaned = part.trim();
      if (cleaned) values.push(cleaned);
    }
  }
  return values;
}

export function isXmlOrGzipEpgPath(rawUrl: string): boolean {
  const cleanPath = rawUrl.trim().toLowerCase().split('?')[0].split('#')[0];
  return cleanPath.endsWith('.xml') || cleanPath.endsWith('.xml.gz');
}

function resolveCandidateEpgUrl(candidate: string, baseUrl?: string): string | null {
  const trimmed = candidate.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return null;
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

/**
 * Extracts XMLTV (.xml / .xml.gz) EPG URLs embedded inside an .m3u / .m3u8 playlist:
 * - #EXTM3U / #EXTINF attributes: url-tvg, x-tvg-url, tvg-url, epg-url, url-epg, xmltv-url (hyphen or underscore)
 * - Directive lines: #URL-TVG:, #X-TVG-URL:, #EXT-X-TVG:, #EXT-X-EPG:, #EPG-URL:, #EPG:
 * - Direct .xml / .xml.gz URLs or relative references inside headers, comments, or playlist lines
 */
export function extractEpgUrlsFromM3u(
  rawText: string,
  baseUrl?: string,
  extraHeaderValue?: string
): string[] {
  const found: string[] = [];
  const seen = new Set<string>();

  const pushCandidate = (candidate: string) => {
    const resolved = resolveCandidateEpgUrl(candidate, baseUrl);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      found.push(resolved);
    }
  };

  if (extraHeaderValue) {
    for (const part of extraHeaderValue.split(/[\s,;]+/)) {
      const cleaned = part.trim();
      if (cleaned) pushCandidate(cleaned);
    }
  }

  const trimmed = rawText.trim();
  if (!trimmed) return found;

  const lines = trimmed.split(/\r?\n/);
  const epgAttrs = [
    'url-tvg',
    'x-tvg-url',
    'tvg-url',
    'epg-url',
    'url-epg',
    'xmltv-url',
    'url_tvg',
    'x_tvg_url',
    'tvg_url',
    'epg_url',
    'url_epg',
    'xmltv_url',
  ];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // 1. Standard M3U EPG attributes (single or comma/space-separated list)
    if (line.startsWith('#')) {
      for (const attr of epgAttrs) {
        for (const val of extractAttrValues(line, attr)) {
          pushCandidate(val);
        }
      }

      // 2. Custom directive forms like #URL-TVG:https://... or #EPG: https://...
      const directiveMatch = line.match(
        /^#(?:URL-TVG|X-TVG-URL|EXT-X-TVG|EXT-X-EPG|EPG-URL|XMLTV-URL|EPG)\s*:\s*(.+)$/i
      );
      if (directiveMatch) {
        for (const part of directiveMatch[1].split(/[\s,;]+/)) {
          const cleaned = part.trim().replace(/^["']|["']$/g, '');
          if (cleaned) pushCandidate(cleaned);
        }
      }
    }

    // 3. Any explicit .xml or .xml.gz URLs anywhere in M3U headers, comments, or lines
    const absXmlRegex =
      /https?:\/\/[^\s"'<>|,]+?\.xml(?:\.gz)?(?:\?[^\s"'<>|,]*)?(?:#[^\s"'<>|,]*)?/gi;
    let absMatch: RegExpExecArray | null;
    while ((absMatch = absXmlRegex.exec(line)) !== null) {
      pushCandidate(absMatch[0]);
    }

    // 4. Standalone relative .xml / .xml.gz path on a non-comment line when baseUrl is known
    if (baseUrl && !line.startsWith('#') && isXmlOrGzipEpgPath(line)) {
      pushCandidate(line);
    }
  }

  return found;
}

export function isValidStreamUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseM3uOrStreamInput(
  rawText: string,
  sourceId: string,
  startingNumber = 200
): Channel[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Single direct stream URL (.m3u8, .mpd, .mp4) — skip raw .xml / .xml.gz EPG files
  if (!trimmed.includes('\n') && isValidStreamUrl(trimmed)) {
    if (isXmlOrGzipEpgPath(trimmed)) return [];
    const format = detectStreamFormat(trimmed);
    const urlObj = new URL(trimmed);
    const tail = urlObj.pathname.split('/').filter(Boolean).pop() || 'Direct Stream';
    const name = tail.replace(/\.(m3u8|mpd|mp4|webm)$/i, '') || 'Direct Stream';
    return [
      {
        id: `${sourceId}-direct-1`,
        number: startingNumber,
        name: `${name} (${format.toUpperCase()})`,
        callsign: buildCallsign(name, 0),
        url: trimmed,
        format,
        group: format === 'mpd' ? 'MPEG-DASH' : 'Direct Streams',
        sourceId,
      },
    ];
  }

  const lines = trimmed.split(/\r?\n/);
  const channels: Channel[] = [];

  let pendingMeta: {
    name?: string;
    tvgId?: string;
    logo?: string;
    group?: string;
    chno?: number;
    kodiManifestType?: string;
    drmLicenseType?: string;
    drmLicenseKey?: string;
  } = {};

  let nextNumber = startingNumber;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTM3U')) {
      continue;
    }

    if (line.startsWith('#EXTINF:')) {
      const tvgId = extractAttr(line, 'tvg-id');
      const tvgName = extractAttr(line, 'tvg-name');
      const rawLogo = extractAttr(line, 'tvg-logo') || extractAttr(line, 'logo');
      const logo = rawLogo && isValidStreamUrl(rawLogo) ? rawLogo : undefined;
      const group = extractAttr(line, 'group-title') || 'General';
      const chnoRaw = extractAttr(line, 'tvg-chno');
      const parsedChno = chnoRaw ? parseInt(chnoRaw, 10) : NaN;

      const commaIdx = line.indexOf(',');
      const displayTitle =
        commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : tvgName || 'Untitled Channel';

      pendingMeta = {
        ...pendingMeta,
        name: displayTitle || tvgName || `Channel ${nextNumber}`,
        tvgId: tvgId || displayTitle || undefined,
        logo: logo || pendingMeta.logo,
        group,
        chno: Number.isFinite(parsedChno) && parsedChno > 0 ? parsedChno : undefined,
      };
      continue;
    }

    if (line.startsWith('#EXTIMG:')) {
      const imgUrl = line.slice('#EXTIMG:'.length).trim();
      if (isValidStreamUrl(imgUrl)) {
        pendingMeta.logo = imgUrl;
      }
      continue;
    }

    if (line.startsWith('#EXTGRP:')) {
      const grp = line.slice('#EXTGRP:'.length).trim();
      if (grp) pendingMeta.group = grp;
      continue;
    }

    if (line.startsWith('#KODIPROP:')) {
      const prop = line.slice('#KODIPROP:'.length).trim();
      const eqIdx = prop.indexOf('=');
      if (eqIdx > 0) {
        const key = prop.slice(0, eqIdx).trim().toLowerCase();
        const val = prop.slice(eqIdx + 1).trim();
        if (key === 'inputstream.adaptive.manifest_type') {
          pendingMeta.kodiManifestType = val;
        } else if (key === 'inputstream.adaptive.license_type') {
          pendingMeta.drmLicenseType = val;
        } else if (key === 'inputstream.adaptive.license_key') {
          pendingMeta.drmLicenseKey = val;
        }
      }
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    // Stream URL line (ignore .xml / .xml.gz EPG links so they only populate the EPG list)
    if (isValidStreamUrl(line) && !isXmlOrGzipEpgPath(line)) {
      const assignedNumber = pendingMeta.chno ?? nextNumber;
      if (!pendingMeta.chno) {
        nextNumber += 1;
      } else {
        nextNumber = Math.max(nextNumber, assignedNumber + 1);
      }

      const name = pendingMeta.name || `Channel ${assignedNumber}`;
      const format = detectStreamFormat(line, pendingMeta.kodiManifestType);

      channels.push({
        id: `${sourceId}-${channels.length + 1}-${assignedNumber}`,
        number: assignedNumber,
        name,
        callsign: buildCallsign(name, channels.length),
        url: line,
        format,
        group: pendingMeta.group || (format === 'mpd' ? 'MPEG-DASH' : 'General'),
        logo: pendingMeta.logo,
        tvgId: pendingMeta.tvgId,
        sourceId,
        drmLicenseType: pendingMeta.drmLicenseType,
        drmLicenseKey: pendingMeta.drmLicenseKey,
      });

      pendingMeta = {};
    } else {
      pendingMeta = {};
    }
  }

  return channels;
}
