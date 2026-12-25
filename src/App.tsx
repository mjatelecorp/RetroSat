import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cast,
  Check,
  ChevronDown,
  Copy,
  Gamepad2,
  Layers,
  LayoutList,
  ListVideo,
  MoreVertical,
  Search,
  Settings,
  Tv,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  BuiltInSkinId,
  CategorySortMode,
  CategoryViewMode,
  Channel,
  ChannelSortMode,
  ChannelViewMode,
  CustomThemeDefinition,
  EpgProgram,
  EpgSource,
  PlaylistSource,
  SkinId,
  ThemeMode,
  ThemeOverridePayload,
  VhsEffectsConfig,
  XtreamPortalConnection,
} from './types/iptv';
import {
  ASPECT_RATIO_MODES,
  DECODER_OPTIONS,
  DEFAULT_GROUPS_VIDEOS,
  DEFAULT_VHS_EFFECTS,
  DEFAULT_WEATHER3_CONFIG,
  EPG_CHANNEL_MODES,
  FONT_STACKS,
  RECEIVER_SKINS,
  SCALE_TIER_OPTIONS,
  buildDepthBevelShadow,
  normalizeAspectRatio,
  normalizeAppLanguage,
  normalizeEpgChannelMode,
  normalizeGuideScrollSpeed,
  normalizeOsdStyle,
  normalizeOsdDisplayDuration,
  normalizeScaleTier,
  normalizeScreenBezelType,
  normalizeShadowMaskType,
  normalizeTransponderMode,
  normalizeActiveEpgLimit,
  resolveThemeSkin,
} from './constants/themes';
import {
  BUILTIN_SOURCE,
  DEFAULT_CHANNELS,
  generateDefaultEpg,
} from './data/defaultLineup';
import { getCurrentAndNextProgram } from './utils/epgLookup';
import { fetchTextWithCorsFallback } from './utils/epgFetcher';
import { parseXmltv } from './utils/xmltvParser';
import { buildCallsign, isValidStreamUrl, parseM3uOrStreamInput } from './utils/m3uParser';
import { loadAndRegisterAllCustomFonts } from './utils/customFonts';
import { CrtVideoPlayer } from './components/CrtVideoPlayer';
import { EpgGuideGrid } from './components/EpgGuideGrid';
import {
  CATEGORY_SORT_OPTIONS,
  CATEGORY_VIEW_OPTIONS,
  CHANNEL_SORT_OPTIONS,
  CHANNEL_VIEW_OPTIONS,
  ChannelDirectory,
  filterAndSortChannels,
  getChannelDirectoryGroups,
} from './components/ChannelDirectory';
import { RetroRemoteControl } from './components/RetroRemoteControl';
import { SettingsStudio } from './components/SettingsStudio';
import { SkinStripeBar } from './components/ReceiverSkinGraphics';
import { AppOpener } from './components/AppOpener';
import {
  createTranslator,
  resolveAppLanguage,
  t,
  translateChannelSortOption,
  translateChannelViewLabel,
  translateDecoderOption,
  translateEpgChannelMode,
} from './i18n/translations';

const STORAGE_KEYS = {
  channels: 'retrosat_channels_v1',
  sources: 'retrosat_sources_v1',
  skin: 'retrosat_skin_v1',
  themeMode: 'retrosat_theme_mode_v1',
  effects: 'retrosat_effects_v1',
  activeChannelId: 'retrosat_active_ch_v1',
  channelSortMode: 'retrosat_ch_sort_v1',
  channelViewMode: 'retrosat_ch_view_v1',
  categorySortMode: 'retrosat_cat_sort_v1',
  categoryViewMode: 'retrosat_cat_view_v1',
  channelViewCounts: 'retrosat_ch_views_v1',
  recentChannelIds: 'retrosat_recent_ch_v1',
  showBuiltinDemo: 'retrosat_show_demo_v2',
  selectedPlaylistId: 'retrosat_playlist_id_v1',
  epgSources: 'retrosat_epg_sources_v1',
  xtreamPortals: 'retrosat_xtream_portals_v1',
  customThemes: 'retrosat_custom_themes_v1',
  themeOverrides: 'retrosat_theme_overrides_v1',
};

function AppStaticOverlayCanvas({ opacityPct }: { opacityPct: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (opacityPct <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 192;
    const height = 108;
    canvas.width = width;
    canvas.height = height;
    const imgData = ctx.createImageData(width, height);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = 0;

    const drawNoise = (now: number) => {
      if (!reducedMotion && now - lastDraw < 48) {
        rafId = requestAnimationFrame(drawNoise);
        return;
      }
      lastDraw = now;
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const shade = Math.floor(Math.random() * 255);
        data[i] = shade;
        data[i + 1] = shade;
        data[i + 2] = shade;
        data[i + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawNoise);
      }
    };

    if (reducedMotion) {
      drawNoise(0);
      return;
    }

    rafId = requestAnimationFrame(drawNoise);
    return () => cancelAnimationFrame(rafId);
  }, [opacityPct]);

  if (opacityPct <= 0) return null;
  const alpha = Math.max(0, Math.min(0.5, opacityPct / 100));
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full object-cover pointer-events-none z-[90]"
      style={{
        opacity: alpha,
        imageRendering: 'pixelated',
        mixBlendMode: 'screen',
      }}
    />
  );
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const LEGACY_BUILTIN_IDS = new Set([
  'ch-036',
  'ch-098',
  'ch-099',
  'ch-100',
  'ch-101',
  'ch-102',
  'ch-103',
  'ch-104',
  'ch-105',
  'ch-106',
  'ch-999',
]);

function loadChannelsWithMigration(): Channel[] {
  const stored = loadJson<Channel[]>(STORAGE_KEYS.channels, DEFAULT_CHANNELS);
  const storedBuiltinsById = new Map(
    stored
      .filter((ch) => ch.sourceId === 'builtin-sat' || (!ch.sourceId && LEGACY_BUILTIN_IDS.has(ch.id)))
      .map((ch) => [ch.id, ch])
  );

  const refreshedBuiltins = DEFAULT_CHANNELS.map((def) => {
    const prev = storedBuiltinsById.get(def.id);
    if (prev && typeof prev.isFavorite === 'boolean') {
      return { ...def, isFavorite: prev.isFavorite };
    }
    return def;
  });

  const userChannels = stored.filter(
    (ch) =>
      !ch.url.startsWith('blob:') &&
      ch.sourceId !== 'builtin-sat' &&
      !(!ch.sourceId && LEGACY_BUILTIN_IDS.has(ch.id))
  );

  return [...refreshedBuiltins, ...userChannels];
}

function loadSourcesWithMigration(): PlaylistSource[] {
  const stored = loadJson<PlaylistSource[]>(STORAGE_KEYS.sources, [BUILTIN_SOURCE]);
  const userSources = stored.filter((src) => src.id !== 'builtin-sat');
  return [BUILTIN_SOURCE, ...userSources];
}

export default function App() {
  const [channels, setChannels] = useState<Channel[]>(loadChannelsWithMigration);
  const [sources, setSources] = useState<PlaylistSource[]>(loadSourcesWithMigration);
  const [epgPrograms, setEpgPrograms] = useState<EpgProgram[]>(() =>
    generateDefaultEpg(Date.now())
  );
  const [xmltvChannelNames, setXmltvChannelNames] = useState<Record<string, string>>(
    {}
  );
  const [epgSources, setEpgSources] = useState<EpgSource[]>(() =>
    loadJson<EpgSource[]>(STORAGE_KEYS.epgSources, [])
  );
  const [customThemes, setCustomThemes] = useState<CustomThemeDefinition[]>(() =>
    loadJson<CustomThemeDefinition[]>(STORAGE_KEYS.customThemes, [])
  );
  const [themeOverrides, setThemeOverrides] = useState<
    Record<string, ThemeOverridePayload>
  >(() => loadJson<Record<string, ThemeOverridePayload>>(STORAGE_KEYS.themeOverrides, {}));
  const [skinId, setSkinId] = useState<SkinId>(() => {
    const stored = loadJson<string>(STORAGE_KEYS.skin, 'retro');
    const savedCustom = loadJson<CustomThemeDefinition[]>(STORAGE_KEYS.customThemes, []);
    if (stored in RECEIVER_SKINS || savedCustom.some((c) => c.id === stored)) {
      return stored as SkinId;
    }
    return 'retro';
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>(() =>
    loadJson<ThemeMode>(STORAGE_KEYS.themeMode, 'dark')
  );
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: light)').matches
  );
  const [effects, setEffects] = useState<VhsEffectsConfig>(() => {
    const saved = loadJson<Partial<VhsEffectsConfig>>(STORAGE_KEYS.effects, {});
    return {
      ...DEFAULT_VHS_EFFECTS,
      ...saved,
      fxBlur: typeof saved.fxBlur === 'boolean' ? saved.fxBlur : false,
      fxNoise: typeof saved.fxNoise === 'boolean' ? saved.fxNoise : false,
      fxScanlines: typeof saved.fxScanlines === 'boolean' ? saved.fxScanlines : false,
      fxShadowMask: typeof saved.fxShadowMask === 'boolean' ? saved.fxShadowMask : false,
      fxScreenBezel: typeof saved.fxScreenBezel === 'boolean' ? saved.fxScreenBezel : false,
      screenBezelType: normalizeScreenBezelType(saved.screenBezelType),
      shadowMaskType: normalizeShadowMaskType(saved.shadowMaskType),
      aspectRatio: normalizeAspectRatio(saved.aspectRatio),
      fullscreenAspectRatio: normalizeAspectRatio(
        saved.fullscreenAspectRatio ?? saved.aspectRatio
      ),
      windowAspectRatio: normalizeAspectRatio(
        saved.windowAspectRatio ?? saved.aspectRatio
      ),
      transponderMode: normalizeTransponderMode(saved.transponderMode),
      osdStyle: normalizeOsdStyle(saved.osdStyle),
      osdDisplayDuration: normalizeOsdDisplayDuration(saved.osdDisplayDuration),
      epgChannelMode: normalizeEpgChannelMode(saved.epgChannelMode),
      epgDetailed: typeof saved.epgDetailed === 'boolean' ? saved.epgDetailed : true,
      transponderTopLogo:
        typeof saved.transponderTopLogo === 'boolean' ? saved.transponderTopLogo : true,
      titleFont: 'default',
      bodyFont: 'default',
      restartVideoStream:
        typeof saved.restartVideoStream === 'boolean' ? saved.restartVideoStream : false,
      forceLandscapeFullscreen:
        typeof saved.forceLandscapeFullscreen === 'boolean'
          ? saved.forceLandscapeFullscreen
          : false,
      groupsVideos: {
        ...DEFAULT_GROUPS_VIDEOS,
        ...(saved.groupsVideos || {}),
      },
      showFullscreenClock: (() => {
        try {
          if (!localStorage.getItem('retrosat_fs_clock_default_on_v1')) {
            localStorage.setItem('retrosat_fs_clock_default_on_v1', '1');
            return true;
          }
        } catch {
          // Ignore storage errors
        }
        return typeof saved.showFullscreenClock === 'boolean'
          ? saved.showFullscreenClock
          : true;
      })(),
      fullscreenClockPosition: (() => {
        try {
          if (!localStorage.getItem('retrosat_fs_clock_pos_top_left_v1')) {
            localStorage.setItem('retrosat_fs_clock_pos_top_left_v1', '1');
            return 'top_left';
          }
        } catch {
          // Ignore storage errors
        }
        return saved.fullscreenClockPosition === 'top_left' ||
          saved.fullscreenClockPosition === 'top_middle' ||
          saved.fullscreenClockPosition === 'top_right'
          ? saved.fullscreenClockPosition
          : 'top_left';
      })(),
      textSize: normalizeScaleTier(saved.textSize),
      screenScale: normalizeScaleTier(saved.screenScale),
      activeEpgLimit: normalizeActiveEpgLimit(saved.activeEpgLimit),
      weather3: {
        ...DEFAULT_WEATHER3_CONFIG,
        ...(saved.weather3 || {}),
      },
      language: normalizeAppLanguage(saved.language),
      guideScrollSpeed: normalizeGuideScrollSpeed(saved.guideScrollSpeed),
      guidePlaylistId:
        typeof saved.guidePlaylistId === 'string' && saved.guidePlaylistId.trim()
          ? saved.guidePlaylistId
          : 'all',
      epgJrPrevueStyle:
        typeof saved.epgJrPrevueStyle === 'boolean' ? saved.epgJrPrevueStyle : false,
    };
  });
  const [activeChannelId, setActiveChannelId] = useState<string>(() => {
    const defaultId = DEFAULT_CHANNELS.find((c) => c.id === 'ch-100')?.id ?? DEFAULT_CHANNELS[0].id;
    const saved = loadJson<string>(STORAGE_KEYS.activeChannelId, defaultId);
    return channels.some((c) => c.id === saved) ? saved : defaultId;
  });
  const [previousChannelId, setPreviousChannelId] = useState<string>(
    DEFAULT_CHANNELS[0].id
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('guide');
  const [channelNumberInput, setChannelNumberInput] = useState('');
  const [volume, setVolume] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [volumeOsdTick, setVolumeOsdTick] = useState<number>(0);
  const [remotePlayToggleTick, setRemotePlayToggleTick] = useState<number>(0);
  const [remoteAspectTick, setRemoteAspectTick] = useState<number>(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [, setXtreamPortals] = useState<XtreamPortalConnection[]>(() =>
    loadJson<XtreamPortalConnection[]>(STORAGE_KEYS.xtreamPortals, [])
  );
  const [channelSortMode, setChannelSortMode] = useState<ChannelSortMode>(() =>
    loadJson<ChannelSortMode>(STORAGE_KEYS.channelSortMode, 'unsorted')
  );
  const [channelViewMode, setChannelViewMode] = useState<ChannelViewMode>(() =>
    loadJson<ChannelViewMode>(STORAGE_KEYS.channelViewMode, 'list')
  );
  const [categorySortMode, setCategorySortMode] = useState<CategorySortMode>(() =>
    loadJson<CategorySortMode>(STORAGE_KEYS.categorySortMode, 'unsorted')
  );
  const [categoryViewMode, setCategoryViewMode] = useState<CategoryViewMode>(() =>
    loadJson<CategoryViewMode>(STORAGE_KEYS.categoryViewMode, 'list')
  );
  const [channelViewCounts, setChannelViewCounts] = useState<Record<string, number>>(() =>
    loadJson<Record<string, number>>(STORAGE_KEYS.channelViewCounts, {})
  );
  const [recentChannelIds, setRecentChannelIds] = useState<string[]>(() => {
    const stored = loadJson<string[]>(STORAGE_KEYS.recentChannelIds, []);
    if (Array.isArray(stored) && stored.length > 0) return stored;
    const savedCounts = loadJson<Record<string, number>>(
      STORAGE_KEYS.channelViewCounts,
      {}
    );
    const viewedKeys = Object.entries(savedCounts)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);
    if (viewedKeys.length > 0) return viewedKeys;
    return [activeChannelId];
  });
  const [showBuiltinDemo, setShowBuiltinDemo] = useState<boolean>(() => {
    const saved = loadJson<boolean>(STORAGE_KEYS.showBuiltinDemo, false);
    return typeof saved === 'boolean' ? saved : false;
  });
  const [externalPlaylistAction, setExternalPlaylistAction] = useState<{
    mode: 'm3u' | 'xtream';
    tick: number;
  } | null>(null);
  const externalPlaylistTickRef = useRef(0);

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(() =>
    loadJson<string>(STORAGE_KEYS.selectedPlaylistId, 'all')
  );
  const [channelQuery, setChannelQuery] = useState('');
  const [channelGroup, setChannelGroup] = useState('All');
  const [selectedContentCategory, setSelectedContentCategory] = useState<string | null>(null);
  const [channelSearchOpen, setChannelSearchOpen] = useState(false);
  const [guideMoreMenuOpen, setGuideMoreMenuOpen] = useState(false);
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);
  const [contentMoreMenuOpen, setContentMoreMenuOpen] = useState(false);
  const [castMenuOpen, setCastMenuOpen] = useState(false);
  const [castState, setCastState] = useState<'disconnected' | 'connecting' | 'connected'>(
    'disconnected'
  );
  const [castNotice, setCastNotice] = useState<string | null>(null);
  const [castUrlCopied, setCastUrlCopied] = useState(false);

  const lang = effects.language;
  const tr = createTranslator(lang);

  useEffect(() => {
    document.documentElement.lang = resolveAppLanguage(lang);
  }, [lang]);

  // Sync Text Size to root html rem scale
  useEffect(() => {
    const factor =
      SCALE_TIER_OPTIONS.find((s) => s.id === effects.textSize)?.textFactor ?? 1;
    document.documentElement.style.fontSize = `${16 * factor}px`;
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [effects.textSize]);

  // Preload uploaded custom TTF/OTF fonts from IndexedDB
  useEffect(() => {
    void loadAndRegisterAllCustomFonts();
  }, []);

  const digitTimerRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const guideMoreMenuRef = useRef<HTMLDivElement | null>(null);
  const playlistMenuRef = useRef<HTMLDivElement | null>(null);
  const contentMoreMenuRef = useRef<HTMLDivElement | null>(null);
  const castMenuRef = useRef<HTMLDivElement | null>(null);
  const channelSearchInputRef = useRef<HTMLInputElement | null>(null);
  const epgSourcesRef = useRef<EpgSource[]>(epgSources);
  epgSourcesRef.current = epgSources;

  useEffect(() => {
    setGuideMoreMenuOpen(false);
    setPlaylistMenuOpen(false);
    setContentMoreMenuOpen(false);
    setCastMenuOpen(false);
    if (activeTab !== 'channels') {
      setChannelSearchOpen(false);
    }
  }, [activeTab]);

  useEffect(() => {
    if (channelSearchOpen) {
      window.setTimeout(() => {
        channelSearchInputRef.current?.focus();
      }, 20);
    }
  }, [channelSearchOpen]);

  useEffect(() => {
    if (
      !guideMoreMenuOpen &&
      !playlistMenuOpen &&
      !contentMoreMenuOpen &&
      !castMenuOpen &&
      !channelSearchOpen
    ) {
      return;
    }
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (guideMoreMenuOpen && guideMoreMenuRef.current && !guideMoreMenuRef.current.contains(target)) {
        setGuideMoreMenuOpen(false);
      }
      if (playlistMenuOpen && playlistMenuRef.current && !playlistMenuRef.current.contains(target)) {
        setPlaylistMenuOpen(false);
      }
      if (
        contentMoreMenuOpen &&
        contentMoreMenuRef.current &&
        !contentMoreMenuRef.current.contains(target)
      ) {
        setContentMoreMenuOpen(false);
      }
      if (castMenuOpen && castMenuRef.current && !castMenuRef.current.contains(target)) {
        setCastMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGuideMoreMenuOpen(false);
        setPlaylistMenuOpen(false);
        setContentMoreMenuOpen(false);
        setCastMenuOpen(false);
        setChannelSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    guideMoreMenuOpen,
    playlistMenuOpen,
    contentMoreMenuOpen,
    castMenuOpen,
    channelSearchOpen,
  ]);

  // Listen for Device System dark/light mode changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    setSystemPrefersLight(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Live broadcast clock
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Re-sync saved .xml / .xml.gz EPG URLs on startup so the EPG Guide stays populated across reloads
  useEffect(() => {
    const urlSources = epgSourcesRef.current.filter((src) => Boolean(src.url));
    if (urlSources.length === 0) return;

    let cancelled = false;
    const preferredKeys = new Set<string>();
    for (const ch of channels) {
      const tvg = (ch.tvgId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const name = (ch.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const call = (ch.callsign || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (tvg) preferredKeys.add(tvg);
      if (name) preferredKeys.add(name);
      if (call) preferredKeys.add(call);
    }

    (async () => {
      for (const src of urlSources) {
        if (cancelled || !src.url) break;
        try {
          const { text } = await fetchTextWithCorsFallback(src.url);
          if (cancelled) break;
          const { programs, channelNames } = parseXmltv(
            text,
            preferredKeys.size > 0 ? preferredKeys : undefined
          );
          if (programs.length === 0) continue;
          handleImportEpg(programs, channelNames, {
            ...src,
            programCount: programs.length,
            status: 'loaded',
            errorMessage: undefined,
            updatedAt: Date.now(),
          });
        } catch {
          // Leave existing persisted source metadata untouched if offline
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist user receiver settings, playlists, profiles & server catalog
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.channels,
        JSON.stringify(channels.filter((ch) => !ch.url.startsWith('blob:')))
      );
      localStorage.setItem(STORAGE_KEYS.sources, JSON.stringify(sources));
      localStorage.setItem(STORAGE_KEYS.skin, JSON.stringify(skinId));
      localStorage.setItem(STORAGE_KEYS.themeMode, JSON.stringify(themeMode));
      localStorage.setItem(STORAGE_KEYS.effects, JSON.stringify(effects));
      localStorage.setItem(STORAGE_KEYS.activeChannelId, JSON.stringify(activeChannelId));
      localStorage.setItem(STORAGE_KEYS.channelSortMode, JSON.stringify(channelSortMode));
      localStorage.setItem(STORAGE_KEYS.channelViewMode, JSON.stringify(channelViewMode));
      localStorage.setItem(STORAGE_KEYS.categorySortMode, JSON.stringify(categorySortMode));
      localStorage.setItem(STORAGE_KEYS.categoryViewMode, JSON.stringify(categoryViewMode));
      localStorage.setItem(
        STORAGE_KEYS.channelViewCounts,
        JSON.stringify(channelViewCounts)
      );
      localStorage.setItem(
        STORAGE_KEYS.recentChannelIds,
        JSON.stringify(recentChannelIds)
      );
      localStorage.setItem(
        STORAGE_KEYS.showBuiltinDemo,
        JSON.stringify(showBuiltinDemo)
      );
      localStorage.setItem(
        STORAGE_KEYS.selectedPlaylistId,
        JSON.stringify(selectedPlaylistId)
      );
      localStorage.setItem(STORAGE_KEYS.epgSources, JSON.stringify(epgSources));
      localStorage.setItem(STORAGE_KEYS.customThemes, JSON.stringify(customThemes));
      localStorage.setItem(
        STORAGE_KEYS.themeOverrides,
        JSON.stringify(themeOverrides)
      );
    } catch {
      // Ignore quota errors on large playlists
    }
  }, [
    channels,
    sources,
    skinId,
    themeMode,
    effects,
    activeChannelId,
    channelSortMode,
    channelViewMode,
    categorySortMode,
    categoryViewMode,
    channelViewCounts,
    recentChannelIds,
    showBuiltinDemo,
    selectedPlaylistId,
    epgSources,
    customThemes,
    themeOverrides,
  ]);

  const resolvedMode: 'dark' | 'light' =
    themeMode === 'system' ? (systemPrefersLight ? 'light' : 'dark') : themeMode;

  const skin = useMemo(
    () => resolveThemeSkin(skinId, resolvedMode, customThemes, themeOverrides),
    [skinId, resolvedMode, customThemes, themeOverrides]
  );

  const disabledSourceIds = useMemo(
    () =>
      new Set(sources.filter((src) => src.enabled === false).map((src) => src.id)),
    [sources]
  );

  const visibleChannels = useMemo(() => {
    return channels.filter((ch) => {
      const isBuiltin =
        ch.sourceId === BUILTIN_SOURCE.id ||
        (!ch.sourceId && LEGACY_BUILTIN_IDS.has(ch.id));
      if (!showBuiltinDemo && isBuiltin) return false;
      if (ch.sourceId && disabledSourceIds.has(ch.sourceId)) return false;
      return true;
    });
  }, [channels, showBuiltinDemo, disabledSourceIds]);

  const effectiveEpgPrograms = useMemo(() => {
    const enabledEpgs = epgSources.filter((s) => s.enabled !== false);
    const activeEpgs = enabledEpgs.slice(0, effects.activeEpgLimit);
    const activeMap = new Map(activeEpgs.map((s) => [s.id, (s.timeOffsetHours ?? 0) * 3600 * 1000]));

    return epgPrograms
      .filter((p) => !p.epgSourceId || activeMap.has(p.epgSourceId))
      .map((p) => {
        if (!p.epgSourceId) return p;
        const offsetMs = activeMap.get(p.epgSourceId) ?? 0;
        if (offsetMs === 0) return p;
        return {
          ...p,
          start: p.start + offsetMs,
          stop: p.stop + offsetMs,
        };
      });
  }, [epgPrograms, epgSources, effects.activeEpgLimit]);

  const playlistOptions = useMemo(() => {
    return sources
      .filter(
        (src) =>
          src.enabled !== false && (showBuiltinDemo || src.id !== BUILTIN_SOURCE.id)
      )
      .map((src) => {
        const count =
          src.id === BUILTIN_SOURCE.id
            ? visibleChannels.filter(
                (ch) =>
                  ch.sourceId === BUILTIN_SOURCE.id ||
                  (!ch.sourceId && LEGACY_BUILTIN_IDS.has(ch.id))
              ).length
            : visibleChannels.filter((ch) => ch.sourceId === src.id).length;
        return {
          ...src,
          visibleCount: count,
        };
      });
  }, [sources, showBuiltinDemo, visibleChannels]);

  const activePlaylistId = useMemo(() => {
    if (playlistOptions.length === 0) return '';
    return playlistOptions.some((src) => src.id === selectedPlaylistId)
      ? selectedPlaylistId
      : playlistOptions[0].id;
  }, [selectedPlaylistId, playlistOptions]);

  const directoryPlaylistChannels = useMemo(() => {
    if (!activePlaylistId) return [];
    if (activePlaylistId === BUILTIN_SOURCE.id) {
      return visibleChannels.filter(
        (ch) =>
          ch.sourceId === BUILTIN_SOURCE.id ||
          (!ch.sourceId && LEGACY_BUILTIN_IDS.has(ch.id))
      );
    }
    return visibleChannels.filter((ch) => ch.sourceId === activePlaylistId);
  }, [visibleChannels, activePlaylistId]);

  const activePlaylistName = useMemo(() => {
    const selectedSource = activePlaylistId
      ? playlistOptions.find((s) => s.id === activePlaylistId)
      : playlistOptions.find((s) => s.type !== 'builtin') ?? playlistOptions[0];
    return selectedSource?.name || sources[0]?.name || 'RetroSat';
  }, [activePlaylistId, playlistOptions, sources]);

  const { guideChannels, guidePlaylistName } = useMemo(() => {
    const targetId = effects.guidePlaylistId || 'all';
    if (targetId === BUILTIN_SOURCE.id) {
      const demoList = channels.filter(
        (ch) =>
          ch.sourceId === BUILTIN_SOURCE.id ||
          (!ch.sourceId && LEGACY_BUILTIN_IDS.has(ch.id))
      );
      return {
        guideChannels: demoList.length > 0 ? demoList : visibleChannels,
        guidePlaylistName: BUILTIN_SOURCE.name,
      };
    }
    if (targetId !== 'all') {
      const matchedSource = sources.find(
        (s) => s.id === targetId && s.enabled !== false
      );
      if (matchedSource) {
        const sourceChannels = channels.filter(
          (ch) => ch.sourceId === matchedSource.id
        );
        return {
          guideChannels: sourceChannels,
          guidePlaylistName: matchedSource.name,
        };
      }
    }
    return {
      guideChannels: visibleChannels,
      guidePlaylistName: activePlaylistName,
    };
  }, [
    effects.guidePlaylistId,
    channels,
    visibleChannels,
    sources,
    activePlaylistName,
  ]);

  const hasXtreamInDirectory = useMemo(() => {
    if (activePlaylistId === 'all') {
      return playlistOptions.some((s) => s.type === 'xtream');
    }
    return playlistOptions.some(
      (s) => s.id === activePlaylistId && s.type === 'xtream'
    );
  }, [playlistOptions, activePlaylistId]);

  const channelGroups = useMemo(
    () =>
      getChannelDirectoryGroups(
        directoryPlaylistChannels,
        effects.groupsVideos,
        hasXtreamInDirectory
      ),
    [directoryPlaylistChannels, effects.groupsVideos, hasXtreamInDirectory]
  );

  const activeChannelGroup = channelGroups.includes(channelGroup)
    ? channelGroup
    : channelGroups[0] ?? 'All';

  const filteredDirectoryChannels = useMemo(
    () =>
      filterAndSortChannels({
        channels: directoryPlaylistChannels,
        activeGroup: activeChannelGroup,
        query: channelQuery,
        sortMode: channelSortMode,
        channelViewCounts,
        recentChannelIds,
      }),
    [
      directoryPlaylistChannels,
      activeChannelGroup,
      channelQuery,
      channelSortMode,
      channelViewCounts,
      recentChannelIds,
    ]
  );

  const activeChannel = useMemo(() => {
    return (
      visibleChannels.find((c) => c.id === activeChannelId) ??
      visibleChannels[0] ??
      channels[0] ??
      DEFAULT_CHANNELS[0]
    );
  }, [visibleChannels, channels, activeChannelId]);

  const effectivePlayerChannel = activeChannel;

  const { current: currentProgram, next: nextProgram } = useMemo(
    () =>
      getCurrentAndNextProgram(
        activeChannel,
        effectiveEpgPrograms,
        nowMs,
        xmltvChannelNames
      ),
    [activeChannel, effectiveEpgPrograms, nowMs, xmltvChannelNames]
  );

  const handleSelectChannel = useCallback(
    (ch: Channel) => {
      setRecentChannelIds((prev) =>
        [ch.id, ...prev.filter((id) => id !== ch.id)].slice(0, 50)
      );
      if (ch.id !== activeChannel.id) {
        setPreviousChannelId(activeChannel.id);
        setActiveChannelId(ch.id);
        setChannelViewCounts((prev) => ({
          ...prev,
          [ch.id]: (prev[ch.id] ?? 0) + 1,
        }));
      }
      setChannelNumberInput('');
    },
    [activeChannel.id]
  );

  const handleChannelStep = useCallback(
    (delta: -1 | 1) => {
      const pool =
        directoryPlaylistChannels.length > 0
          ? directoryPlaylistChannels
          : visibleChannels;
      if (pool.length === 0) return;
      const idx = pool.findIndex((c) => c.id === activeChannel.id);
      const nextIdx =
        idx >= 0
          ? (idx + delta + pool.length) % pool.length
          : delta > 0
            ? 0
            : pool.length - 1;
      handleSelectChannel(pool[nextIdx]);
    },
    [directoryPlaylistChannels, visibleChannels, activeChannel.id, handleSelectChannel]
  );

  const handlePreviousChannel = useCallback(() => {
    const prev = visibleChannels.find((c) => c.id === previousChannelId);
    if (prev) {
      handleSelectChannel(prev);
    }
  }, [visibleChannels, previousChannelId, handleSelectChannel]);

  const handleVolumeStep = useCallback(
    (delta: -1 | 1) => {
      if (delta > 0 && isMuted) {
        const nextVol =
          volume === 0 ? 0.5 : Math.min(1, Math.round((volume + 0.1) * 10) / 10);
        setVolume(nextVol);
        setIsMuted(false);
      } else {
        const nextVol = Math.min(
          1,
          Math.max(0, Math.round((volume + delta * 0.1) * 10) / 10)
        );
        setVolume(nextVol);
        if (nextVol === 0) {
          setIsMuted(true);
        } else if (delta > 0) {
          setIsMuted(false);
        }
      }
      setVolumeOsdTick((t) => t + 1);
    },
    [volume, isMuted]
  );

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (!next && volume === 0) {
        setVolume(0.5);
      }
      return next;
    });
    setVolumeOsdTick((t) => t + 1);
  }, [volume]);

  const handleSetVolume = useCallback((nextVolume: number) => {
    const clamped = Math.min(1, Math.max(0, Math.round(nextVolume * 100) / 100));
    setVolume(clamped);
    setIsMuted(clamped === 0);
    setVolumeOsdTick((t) => t + 1);
  }, []);

  const channelNumberInputRef = useRef(channelNumberInput);
  channelNumberInputRef.current = channelNumberInput;

  const confirmChannelInput = useCallback(
    (overrideDigits?: string): boolean => {
      if (digitTimerRef.current) {
        window.clearTimeout(digitTimerRef.current);
        digitTimerRef.current = null;
      }
      const code = (overrideDigits ?? channelNumberInputRef.current).trim();
      if (!code) return false;
      const targetNum = parseInt(code, 10);
      const pool =
        directoryPlaylistChannels.length > 0
          ? directoryPlaylistChannels
          : visibleChannels;
      const match =
        pool.find((c) => c.number === targetNum) ??
        visibleChannels.find((c) => c.number === targetNum);
      if (match) {
        channelNumberInputRef.current = '';
        handleSelectChannel(match);
        return true;
      }
      channelNumberInputRef.current = '';
      setChannelNumberInput('');
      return false;
    },
    [directoryPlaylistChannels, visibleChannels, handleSelectChannel]
  );

  const handleDigitPress = useCallback(
    (digit: string) => {
      if (digitTimerRef.current) {
        window.clearTimeout(digitTimerRef.current);
        digitTimerRef.current = null;
      }
      const next = (channelNumberInputRef.current + digit).slice(0, 4);
      channelNumberInputRef.current = next;
      setChannelNumberInput(next);
      // On the Mobile/Tablet Remote screen, wait for Select/Go rather than auto-tuning early
      const isMobileRemote =
        activeTab === 'remote' &&
        typeof window !== 'undefined' &&
        window.innerWidth < 1024;
      if (!isMobileRemote) {
        digitTimerRef.current = window.setTimeout(() => {
          confirmChannelInput(next);
        }, 2000);
      }
    },
    [confirmChannelInput, activeTab]
  );

  // PC Keyboard controls: arrows for channel/volume, number keys (including numpad) for direct channel entry
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      const isFullscreenActive = Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element | null })
            .webkitFullscreenElement
      );
      const canUsePlaybackKeys =
        isFullscreenActive || activeTab === 'guide' || activeTab === 'remote';

      // Number keys 0-9 (top row and numpad)
      const digit = /^[0-9]$/.test(e.key)
        ? e.key
        : /^Numpad([0-9])$/.exec(e.code)?.[1] ?? null;
      if (digit !== null && (isFullscreenActive || activeTab !== 'settings')) {
        e.preventDefault();
        handleDigitPress(digit);
        return;
      }

      if (channelNumberInputRef.current) {
        if (e.key === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          confirmChannelInput();
          return;
        }
        if (e.key === 'Backspace') {
          e.preventDefault();
          if (digitTimerRef.current) {
            window.clearTimeout(digitTimerRef.current);
            digitTimerRef.current = null;
          }
          const trimmed = channelNumberInputRef.current.slice(0, -1);
          channelNumberInputRef.current = trimmed;
          setChannelNumberInput(trimmed);
          if (trimmed) {
            digitTimerRef.current = window.setTimeout(() => {
              confirmChannelInput(trimmed);
            }, 2000);
          }
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          if (digitTimerRef.current) {
            window.clearTimeout(digitTimerRef.current);
            digitTimerRef.current = null;
          }
          channelNumberInputRef.current = '';
          setChannelNumberInput('');
          return;
        }
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        if (isFullscreenActive) {
          const doc = document as Document & {
            webkitExitFullscreen?: () => Promise<void> | void;
          };
          if (doc.exitFullscreen) {
            doc.exitFullscreen().catch(() => {});
          } else {
            doc.webkitExitFullscreen?.();
          }
        }
        setActiveTab('settings');
        mainScrollRef.current?.scrollTo({ top: 0 });
        return;
      }

      if (!canUsePlaybackKeys) return;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleChannelStep(1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleChannelStep(-1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleVolumeStep(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleVolumeStep(1);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    activeTab,
    handleChannelStep,
    handleVolumeStep,
    handleDigitPress,
    confirmChannelInput,
  ]);

  const handleToggleFavorite = useCallback((channelId: string) => {
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId ? { ...ch, isFavorite: !ch.isFavorite } : ch
      )
    );
  }, []);

  const handleImportChannels = useCallback(
    (
      source: PlaylistSource,
      newChannels: Channel[],
      xtreamPortal?: XtreamPortalConnection
    ) => {
      setSources((prev) => [...prev, source]);
      if (xtreamPortal) {
        setXtreamPortals((prev) => {
          const existsIdx = prev.findIndex(
            (p) =>
              p.baseUrl === xtreamPortal.baseUrl &&
              p.username === xtreamPortal.username
          );
          if (existsIdx >= 0) {
            const updated = [...prev];
            updated[existsIdx] = xtreamPortal;
            return updated;
          }
          return [...prev, xtreamPortal];
        });
      }
      setChannels((prev) => [...prev, ...newChannels]);
      setSelectedPlaylistId((prev) => (prev === 'all' ? 'all' : source.id));
      if (newChannels.length > 0) {
        setPreviousChannelId(activeChannel.id);
        setActiveChannelId(newChannels[0].id);
      }
    },
    [activeChannel.id]
  );

  const handleUpdateSource = useCallback(
    (
      updatedSource: PlaylistSource,
      newChannels?: Channel[],
      xtreamPortal?: XtreamPortalConnection
    ) => {
      setSources((prev) =>
        prev.map((s) => (s.id === updatedSource.id ? updatedSource : s))
      );
      if (xtreamPortal) {
        setXtreamPortals((prev) => {
          const existsIdx = prev.findIndex((p) => p.sourceId === updatedSource.id);
          if (existsIdx >= 0) {
            const next = [...prev];
            next[existsIdx] = xtreamPortal;
            return next;
          }
          return [...prev, xtreamPortal];
        });
      }
      if (newChannels) {
        setChannels((prev) => [
          ...prev.filter((c) => c.sourceId !== updatedSource.id),
          ...newChannels,
        ]);
      }
    },
    []
  );

  const handleRemoveSource = useCallback((sourceId: string) => {
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    setXtreamPortals((prev) => prev.filter((p) => p.sourceId !== sourceId));
    setSelectedPlaylistId((prev) => (prev === sourceId ? 'all' : prev));
    setChannels((prev) => {
      const remaining = prev.filter((c) => c.sourceId !== sourceId);
      return remaining.length > 0 ? remaining : DEFAULT_CHANNELS;
    });
  }, []);

  const handleImportEpg = useCallback(
    (
      programs: EpgProgram[],
      channelNames: Record<string, string>,
      epgSource?: EpgSource
    ) => {
      let resolvedSourceId = epgSource?.id;
      if (epgSource) {
        const existing = epgSourcesRef.current.find(
          (s) =>
            s.id === epgSource.id ||
            (epgSource.url && s.url && s.url === epgSource.url)
        );
        resolvedSourceId = existing?.id ?? epgSource.id;
        const normalizedSource: EpgSource = {
          ...epgSource,
          id: resolvedSourceId,
        };
        const nextSources = existing
          ? epgSourcesRef.current.map((s) =>
              s.id === existing.id ? normalizedSource : s
            )
          : [...epgSourcesRef.current, normalizedSource];
        epgSourcesRef.current = nextSources;
        setEpgSources(nextSources);
      }

      const taggedPrograms = resolvedSourceId
        ? programs.map((p) => ({ ...p, epgSourceId: resolvedSourceId }))
        : programs;

      setEpgPrograms((prev) => {
        const filteredPrev = resolvedSourceId
          ? prev.filter((p) => p.epgSourceId !== resolvedSourceId)
          : prev;
        const seen = new Set<string>();
        const merged: EpgProgram[] = [];
        for (const p of [...taggedPrograms, ...filteredPrev]) {
          const key = `${p.channelId}|${p.start}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(p);
          }
        }
        return merged;
      });
      setXmltvChannelNames((prev) => ({ ...prev, ...channelNames }));
    },
    []
  );

  const handleUpdateEpgSourceMeta = useCallback((updatedEpg: EpgSource) => {
    const next = epgSourcesRef.current.map((s) =>
      s.id === updatedEpg.id ? updatedEpg : s
    );
    epgSourcesRef.current = next;
    setEpgSources(next);
  }, []);

  const handleRemoveEpgSource = useCallback((epgSourceId: string) => {
    setEpgSources((prev) => prev.filter((s) => s.id !== epgSourceId));
    setEpgPrograms((prev) => {
      const remaining = prev.filter((p) => p.epgSourceId !== epgSourceId);
      return remaining.length > 0 ? remaining : generateDefaultEpg(Date.now());
    });
  }, []);

  const handleRemoveRecentlyWatched = useCallback((channelId: string) => {
    setRecentChannelIds((prev) => prev.filter((id) => id !== channelId));
    setChannelViewCounts((prev) => {
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
  }, []);

  const handleUpdateAllPlaylists = useCallback(async () => {
    let updated = 0;
    let failed = 0;
    const targets = sources.filter(
      (s) => s.type !== 'builtin' && s.enabled !== false && Boolean(s.url) && !s.isFileAttached
    );
    for (const src of targets) {
      try {
        const now = Date.now();
        if (src.type === 'm3u' && src.url) {
          const { text } = await fetchTextWithCorsFallback(src.url);
          const parsed = parseM3uOrStreamInput(text, src.id, 200).map((ch) => ({
            ...ch,
            addedAt: now,
            mediaKind: 'live' as const,
          }));
          if (parsed.length > 0) {
            handleUpdateSource({
              ...src,
              channelCount: parsed.length,
              updatedAt: now,
            }, parsed);
            updated += 1;
          } else {
            failed += 1;
          }
        } else if (src.type === 'xtream' && src.url && src.xtreamUsername && src.xtreamPassword) {
          const baseUrl = src.url.replace(/\/+$/, '');
          const qs = `username=${encodeURIComponent(src.xtreamUsername)}&password=${encodeURIComponent(src.xtreamPassword)}`;
          const { text: streamsText } = await fetchTextWithCorsFallback(
            `${baseUrl}/player_api.php?${qs}&action=get_live_streams`
          );
          const streams = JSON.parse(streamsText) as Array<{
            stream_id?: number | string;
            name?: string;
            num?: number;
            stream_icon?: string;
            epg_channel_id?: string;
          }>;
          if (Array.isArray(streams) && streams.length > 0) {
            const parsed: Channel[] = streams
              .filter((item) => item.stream_id !== undefined)
              .map((item, idx) => {
                const sid = String(item.stream_id);
                const cname = (item.name || `Channel ${idx + 1}`).trim();
                const isM3u8 = (src.xtreamStreamType ?? 'm3u8') === 'm3u8';
                return {
                  id: `${src.id}-live-${sid}-${idx}`,
                  number: item.num && item.num > 0 ? item.num + 500 : 500 + idx,
                  name: cname,
                  callsign: buildCallsign(cname, idx),
                  url: isM3u8
                    ? `${baseUrl}/live/${encodeURIComponent(src.xtreamUsername!)}/${encodeURIComponent(src.xtreamPassword!)}/${encodeURIComponent(sid)}.m3u8`
                    : `${baseUrl}/${encodeURIComponent(src.xtreamUsername!)}/${encodeURIComponent(src.xtreamPassword!)}/${encodeURIComponent(sid)}.ts`,
                  format: isM3u8 ? 'hls' : 'auto',
                  group: 'Xtream Live',
                  logo:
                    item.stream_icon && isValidStreamUrl(item.stream_icon)
                      ? item.stream_icon.trim()
                      : undefined,
                  tvgId: item.epg_channel_id?.trim() || undefined,
                  sourceId: src.id,
                  addedAt: now,
                  mediaKind: 'live',
                };
              });
            handleUpdateSource({
              ...src,
              channelCount: parsed.length,
              updatedAt: now,
            }, parsed);
            updated += 1;
          } else {
            failed += 1;
          }
        }
      } catch {
        failed += 1;
      }
    }
    return { updated, failed };
  }, [sources, handleUpdateSource]);

  const handleUpdateAllEpg = useCallback(async () => {
    let updated = 0;
    let failed = 0;
    let programsTotal = 0;
    const preferredKeys = new Set<string>();
    for (const ch of channels) {
      const t = (ch.tvgId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const n = (ch.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (t) preferredKeys.add(t);
      if (n) preferredKeys.add(n);
    }

    const targets = epgSourcesRef.current.filter(
      (s) => s.enabled !== false && Boolean(s.url) && !s.isFileAttached
    );
    for (const src of targets) {
      if (!src.url) continue;
      try {
        const { text } = await fetchTextWithCorsFallback(src.url);
        const { programs, channelNames } = parseXmltv(
          text,
          preferredKeys.size > 0 ? preferredKeys : undefined
        );
        if (programs.length > 0) {
          handleImportEpg(programs, channelNames, {
            ...src,
            programCount: programs.length,
            status: 'loaded',
            errorMessage: undefined,
            updatedAt: Date.now(),
          });
          updated += 1;
          programsTotal += programs.length;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    }
    return { updated, failed, programs: programsTotal };
  }, [channels, handleImportEpg]);

  const handleClearEpgData = useCallback(() => {
    epgSourcesRef.current = [];
    setEpgSources([]);
    setEpgPrograms(generateDefaultEpg(Date.now()));
    setXmltvChannelNames({});
  }, []);

  const handleClearMostViewedHistory = useCallback(() => {
    setChannelViewCounts({});
  }, []);

  const handleClearRecentlyWatchedHistory = useCallback(() => {
    setRecentChannelIds([]);
    setChannelViewCounts({});
  }, []);

  const handleClearVideoScalingHistory = useCallback(() => {
    setEffects((prev) => ({
      ...prev,
      aspectRatio: DEFAULT_VHS_EFFECTS.aspectRatio,
      fullscreenAspectRatio: DEFAULT_VHS_EFFECTS.fullscreenAspectRatio,
      windowAspectRatio: DEFAULT_VHS_EFFECTS.windowAspectRatio,
      decoderMode: DEFAULT_VHS_EFFECTS.decoderMode,
      textSize: DEFAULT_VHS_EFFECTS.textSize,
      screenScale: DEFAULT_VHS_EFFECTS.screenScale,
    }));
  }, []);

  const handleResetLineup = useCallback(() => {
    setChannels(DEFAULT_CHANNELS);
    setSources([BUILTIN_SOURCE]);
    setShowBuiltinDemo(true);
    setSelectedPlaylistId('all');
    setChannelGroup('All');
    setEpgSources([]);
    setXtreamPortals([]);
    setEpgPrograms(generateDefaultEpg(Date.now()));
    setXmltvChannelNames({});
    setActiveChannelId(DEFAULT_CHANNELS.find((c) => c.id === 'ch-100')?.id ?? DEFAULT_CHANNELS[0].id);
  }, []);

  const handleSelectSkin = useCallback((nextId: SkinId) => {
    setSkinId(nextId);
  }, []);

  const handleUpdateBuiltInThemeOverride = useCallback(
    (targetId: BuiltInSkinId, nextOverride: ThemeOverridePayload) => {
      setThemeOverrides((prev) => ({
        ...prev,
        [targetId]: nextOverride,
      }));
    },
    []
  );

  const handleResetBuiltInTheme = useCallback((targetId: BuiltInSkinId) => {
    setThemeOverrides((prev) => {
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
  }, []);

  const handleCreateCustomTheme = useCallback((custom: CustomThemeDefinition) => {
    setCustomThemes((prev) => [...prev, custom]);
    setSkinId(custom.id);
  }, []);

  const handleUpdateCustomTheme = useCallback((custom: CustomThemeDefinition) => {
    setCustomThemes((prev) =>
      prev.map((item) => (item.id === custom.id ? custom : item))
    );
  }, []);

  const handleDeleteCustomTheme = useCallback((customId: string) => {
    setCustomThemes((prev) => prev.filter((item) => item.id !== customId));
    setSkinId((prev) => (prev === customId ? 'retro' : prev));
  }, []);

  useEffect(() => {
    const videoEl = document.getElementById('retrosat-main-video') as
      | (HTMLVideoElement & {
          remote?: {
            state: 'connecting' | 'connected' | 'disconnected';
            addEventListener: (type: string, listener: () => void) => void;
            removeEventListener: (type: string, listener: () => void) => void;
          };
        })
      | null;
    const remote = videoEl?.remote;
    if (!remote) return;

    const syncRemoteState = () => {
      setCastState(remote.state);
    };
    syncRemoteState();
    remote.addEventListener('connecting', syncRemoteState);
    remote.addEventListener('connect', syncRemoteState);
    remote.addEventListener('disconnect', syncRemoteState);
    return () => {
      remote.removeEventListener('connecting', syncRemoteState);
      remote.removeEventListener('connect', syncRemoteState);
      remote.removeEventListener('disconnect', syncRemoteState);
    };
  }, [activeChannelId]);

  const handleTriggerChromecast = useCallback(
    async (streamUrl: string) => {
      setCastNotice(null);
      if (streamUrl.startsWith('virtual://')) {
        setCastNotice(t(lang, 'cast.errVirtual'));
        return;
      }

      const videoEl = document.getElementById('retrosat-main-video') as
        | (HTMLVideoElement & {
            remote?: {
              state: 'connecting' | 'connected' | 'disconnected';
              prompt: () => Promise<void>;
            };
            webkitShowPlaybackTargetPicker?: () => void;
          })
        | null;

      if (videoEl?.remote && typeof videoEl.remote.prompt === 'function') {
        try {
          await videoEl.remote.prompt();
          setCastState(videoEl.remote.state);
          return;
        } catch (err) {
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'AbortError') {
            return;
          }
          if (errName === 'NotFoundError') {
            setCastNotice(t(lang, 'cast.errNotFound'));
            return;
          }
          if (errName === 'NotAllowedError' || errName === 'SecurityError') {
            setCastNotice(t(lang, 'cast.errRestricted'));
            return;
          }
        }
      }

      if (videoEl && typeof videoEl.webkitShowPlaybackTargetPicker === 'function') {
        try {
          videoEl.webkitShowPlaybackTargetPicker();
          return;
        } catch {
          // Fall through to Presentation API / notice
        }
      }

      const PresentationCtor = (
        window as unknown as {
          PresentationRequest?: new (urls: string[]) => { start: () => Promise<unknown> };
        }
      ).PresentationRequest;
      if (typeof PresentationCtor === 'function') {
        try {
          const request = new PresentationCtor([streamUrl]);
          await request.start();
          return;
        } catch (err) {
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'AbortError') return;
        }
      }

      setCastNotice(t(lang, 'cast.errUnavailable'));
    },
    [lang]
  );

  const handleCopyCastUrl = useCallback(async (streamUrl: string) => {
    try {
      await navigator.clipboard?.writeText(streamUrl);
      setCastUrlCopied(true);
      window.setTimeout(() => setCastUrlCopied(false), 2000);
    } catch {
      setCastNotice(t(lang, 'cast.errClipboard'));
    }
  }, [lang]);

  const handleUpdateEffects = useCallback((patch: Partial<VhsEffectsConfig>) => {
    setEffects((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleRemotePlay = useCallback(() => {
    setRemotePlayToggleTick((t) => t + 1);
  }, []);

  const handleClearChannelInput = useCallback(() => {
    if (digitTimerRef.current) {
      window.clearTimeout(digitTimerRef.current);
      digitTimerRef.current = null;
    }
    setChannelNumberInput('');
  }, []);

  const handleCycleAspectRatio = useCallback(() => {
    const current = normalizeAspectRatio(
      effects.windowAspectRatio ?? effects.aspectRatio
    );
    const currentIdx = ASPECT_RATIO_MODES.findIndex((m) => m.id === current);
    const nextMode =
      ASPECT_RATIO_MODES[(currentIdx + 1) % ASPECT_RATIO_MODES.length].id;
    handleUpdateEffects({
      aspectRatio: nextMode,
      windowAspectRatio: nextMode,
      fullscreenAspectRatio: nextMode,
    });
    setRemoteAspectTick((t) => t + 1);
  }, [effects.windowAspectRatio, effects.aspectRatio, handleUpdateEffects]);

  const handleImportFromGuide = useCallback((mode: 'm3u' | 'xtream') => {
    externalPlaylistTickRef.current += 1;
    setExternalPlaylistAction({ mode, tick: externalPlaylistTickRef.current });
    setActiveTab('settings');
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, []);

  const handleConsumeExternalPlaylistAction = useCallback(() => {
    setExternalPlaylistAction(null);
  }, []);

  const handleEnableDemoFromGuide = useCallback(() => {
    setShowBuiltinDemo(true);
    setSelectedPlaylistId('all');
    setActiveChannelId(
      DEFAULT_CHANNELS.find((c) => c.id === 'ch-100')?.id ?? DEFAULT_CHANNELS[0].id
    );
  }, []);

  const handleUpdateChannelDrm = useCallback((channelId: string, licenseKey: string) => {
    const trimmed = licenseKey.trim();
    const inferredType = /^https?:\/\//i.test(trimmed)
      ? 'com.widevine.alpha'
      : 'org.w3.clearkey';
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId
          ? { ...ch, drmLicenseType: inferredType, drmLicenseKey: trimmed }
          : ch
      )
    );
  }, []);

  const desktopTab = activeTab === 'remote' ? 'guide' : activeTab;
  const showMobilePlayer = activeTab === 'guide';

  const screenScaleFactor =
    SCALE_TIER_OPTIONS.find((s) => s.id === effects.screenScale)?.screenFactor ?? 1;

  const depthBevelShadow = buildDepthBevelShadow(skin.theme?.depthEffect ?? 60);
  const staticOverlayOpacity = skin.theme?.staticOverlayOpacity ?? 0;
  const appScanlinesOpacity = skin.theme?.appScanlinesOpacity ?? 0;

  return (
    <>
    <AppOpener />
    <div
      className={`h-dvh flex flex-col overflow-hidden transition-colors duration-200 relative ${
        skin.terminalGlow ? 'skin-terminal-glow' : ''
      }`}
      style={
        {
          backgroundColor: skin.appBg,
          backgroundImage: skin.appBackdrop,
          color: skin.textPrimary,
          zoom: screenScaleFactor,
          '--stb-bevel-shadow': depthBevelShadow,
          '--font-pixel': FONT_STACKS.sans_serif,
          '--font-osd': FONT_STACKS.sans_serif,
          '--font-data': FONT_STACKS.sans_serif,
        } as React.CSSProperties
      }
    >
      <AppStaticOverlayCanvas opacityPct={staticOverlayOpacity} />
      {appScanlinesOpacity > 0 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-[91]"
          style={{
            backgroundImage: `repeating-linear-gradient(to bottom, rgba(255,255,255,0) 0px, rgba(255,255,255,0) 2px, rgba(0,0,0,${(
              0.68 *
              (appScanlinesOpacity / 100)
            ).toFixed(3)}) 3px, rgba(0,0,0,${(
              0.68 *
              (appScanlinesOpacity / 100)
            ).toFixed(3)}) 4px)`,
          }}
        />
      )}

      {/* Fixed Top Set-Top Box Header */}
      <header
        className={`shrink-0 z-50 border-b-2 ${skin.glassEffect ? 'skin-glass' : ''}`}
        style={{
          background: skin.headerGradient,
          borderColor: skin.border,
        }}
      >
        <div className="px-2.5 sm:px-6 h-14 max-lg:landscape:h-12 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Logo or Section Header Info */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1 lg:flex-initial"
          >
            <div className="min-w-0 flex items-center">
              <img
                src="/assets/aistudio/New_Project__5__c52708a9.png"
                alt="RetroSat"
                className={`h-5 sm:h-6 max-lg:landscape:h-4 w-auto max-w-[150px] sm:max-w-[190px] object-contain shrink-0 ${
                  resolvedMode === 'light' ? 'brightness-0' : ''
                }`}
              />
            </div>
          </a>

          {/* Zone 2: Desktop Single-line Nav Links */}
          <nav
            aria-label={tr('nav.primaryAria')}
            className="hidden lg:flex items-center gap-6 xl:gap-8 text-xs font-pixel"
          >
            {(
              [
                { id: 'guide', label: tr('nav.guide') },
                { id: 'channels', label: tr('nav.channels') },
                { id: 'settings', label: tr('nav.settings') },
              ] as const
            ).map((navItem) => {
              const active = desktopTab === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(navItem.id);
                    mainScrollRef.current?.scrollTo({ top: 0 });
                  }}
                  className="min-h-[44px] px-1 whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors"
                  style={{
                    color: active ? skin.accent : skin.textPrimary,
                    borderColor: active ? skin.accent : 'transparent',
                  }}
                >
                  {navItem.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Chromecast Button + Section-Specific Right Controls */}
          <div className="relative flex items-center gap-1 sm:gap-2 shrink-0" ref={castMenuRef}>
            <button
              type="button"
              onClick={() => {
                setPlaylistMenuOpen(false);
                setContentMoreMenuOpen(false);
                setGuideMoreMenuOpen(false);
                setCastNotice(null);
                setCastMenuOpen((prev) => !prev);
              }}
              aria-haspopup="dialog"
              aria-expanded={castMenuOpen}
              title={
                castState === 'connected'
                  ? tr('cast.connectedTitle')
                  : tr('cast.castTitle')
              }
              aria-label={tr('cast.title')}
              className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-1.5 sm:px-2 border stb-bevel font-data text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center"
              style={{
                backgroundColor:
                  castState === 'connected' || castMenuOpen ? skin.accent : skin.panelBg,
                borderColor:
                  castState === 'connected' || castMenuOpen ? skin.accent : skin.border,
                color:
                  castState === 'connected' || castMenuOpen ? skin.accentText : skin.textPrimary,
              }}
            >
              <Cast
                className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                style={{
                  color:
                    castState === 'connected' || castMenuOpen ? skin.accentText : skin.accent,
                }}
              />
            </button>

            {castMenuOpen && (
              <div
                role="dialog"
                aria-label={tr('cast.controlsAria')}
                className="absolute right-0 top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-20px)] border-2 stb-bevel shadow-xl overflow-hidden"
                style={{
                  backgroundColor: skin.panelBg,
                  borderColor: skin.accent,
                }}
              >
                <div
                  className="px-3 py-1.5 border-b flex items-center justify-between gap-2 font-pixel text-[10px]"
                  style={{
                    backgroundColor: skin.headerBg,
                    borderColor: skin.border,
                    color: skin.accent,
                  }}
                >
                  <span className="flex items-center gap-1.5">
                    <Cast className="w-3.5 h-3.5" />
                    <span>{tr('cast.title')}</span>
                  </span>
                  <span className="font-data text-[10px]" style={{ color: skin.textMuted }}>
                    {castState === 'connected'
                      ? tr('cast.connected')
                      : castState === 'connecting'
                        ? tr('cast.connecting')
                        : tr('cast.ready')}
                  </span>
                </div>

                <div className="p-3 space-y-2.5">
                  <div
                    className="p-2 border"
                    style={{
                      backgroundColor: skin.cellAltBg,
                      borderColor: skin.border,
                    }}
                  >
                    <div className="font-pixel text-[10px] truncate" style={{ color: skin.accent }}>
                      {tr('common.ch')} {effectivePlayerChannel.number} · {effectivePlayerChannel.name}
                    </div>
                    <div
                      className="font-data text-[10px] truncate mt-0.5"
                      style={{ color: skin.textMuted }}
                    >
                      {effectivePlayerChannel.url.startsWith('virtual://')
                        ? tr('cast.internalDesc')
                        : effectivePlayerChannel.url}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTriggerChromecast(effectivePlayerChannel.url)}
                    className="w-full min-h-[38px] px-3 border stb-bevel font-pixel text-[10px] flex items-center justify-center gap-2 cursor-pointer"
                    style={{
                      backgroundColor: skin.accent,
                      borderColor: skin.accent,
                      color: skin.accentText,
                    }}
                  >
                    <Cast className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {castState === 'connected' ? tr('cast.manageBtn') : tr('cast.castBtn')}
                    </span>
                  </button>

                  {!effectivePlayerChannel.url.startsWith('virtual://') && (
                    <button
                      type="button"
                      onClick={() => handleCopyCastUrl(effectivePlayerChannel.url)}
                      className="w-full min-h-[34px] px-3 border stb-bevel font-data text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: skin.headerBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      {castUrlCopied ? (
                        <Check className="w-3.5 h-3.5 shrink-0" style={{ color: skin.accent }} />
                      ) : (
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{castUrlCopied ? tr('cast.copiedUrl') : tr('cast.copyUrl')}</span>
                    </button>
                  )}

                  {castNotice && (
                    <div
                      className="p-2 border font-data text-[10px] leading-snug"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textMuted,
                      }}
                    >
                      {castNotice}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'channels' && (
              <>
                {/* Search Icon Button */}
                <button
                  type="button"
                  onClick={() => {
                    setCastMenuOpen(false);
                    setPlaylistMenuOpen(false);
                    setContentMoreMenuOpen(false);
                    setChannelSearchOpen((prev) => !prev);
                  }}
                  aria-pressed={channelSearchOpen}
                  aria-label={tr('toolbar.searchAria')}
                  title={tr('toolbar.searchAria')}
                  className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-1.5 sm:px-2 border stb-bevel font-data text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center"
                  style={{
                    backgroundColor:
                      channelSearchOpen || channelQuery.trim() ? skin.accent : skin.panelBg,
                    borderColor:
                      channelSearchOpen || channelQuery.trim() ? skin.accent : skin.border,
                    color:
                      channelSearchOpen || channelQuery.trim()
                        ? skin.accentText
                        : skin.textPrimary,
                  }}
                >
                  <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>

                {/* Content Three-Dotted Menu Button (View + Sort) */}
                <div className="relative" ref={contentMoreMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setCastMenuOpen(false);
                      setPlaylistMenuOpen(false);
                      setContentMoreMenuOpen((prev) => !prev);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={contentMoreMenuOpen}
                    aria-label={tr('toolbar.moreOptions')}
                    title={tr('toolbar.moreOptions')}
                    className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-1.5 sm:px-2 border stb-bevel font-data text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center"
                    style={{
                      backgroundColor: contentMoreMenuOpen ? skin.accent : skin.panelBg,
                      borderColor: contentMoreMenuOpen ? skin.accent : skin.border,
                      color: contentMoreMenuOpen ? skin.accentText : skin.textPrimary,
                    }}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {contentMoreMenuOpen && (
                    <div
                      role="menu"
                      aria-label={tr('toolbar.moreOptions')}
                      className="absolute right-0 top-full mt-1.5 z-50 w-56 max-w-[85vw] max-h-[75dvh] overflow-y-auto retro-scroll border-2 stb-bevel shadow-xl"
                      style={{
                        backgroundColor: skin.panelBg,
                        borderColor: skin.accent,
                      }}
                    >
                      {/* View Section */}
                      <div
                        className="px-3 py-1.5 border-b font-pixel text-[10px] uppercase"
                        style={{
                          backgroundColor: skin.headerBg,
                          borderColor: skin.border,
                          color: skin.accent,
                        }}
                      >
                        {tr('toolbar.viewHeading')}
                      </div>
                      <div className="py-1 border-b" style={{ borderColor: skin.border }}>
                        {selectedContentCategory === null
                          ? CATEGORY_VIEW_OPTIONS.map((opt) => {
                              const Icon = opt.icon;
                              const isSelected = categoryViewMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={isSelected}
                                  onClick={() => {
                                    setCategoryViewMode(opt.id);
                                    setContentMoreMenuOpen(false);
                                  }}
                                  className="w-full px-3 py-2 text-left cursor-pointer border-b last:border-b-0 transition-colors flex items-center justify-between gap-2"
                                  style={{
                                    backgroundColor: isSelected ? skin.headerBg : 'transparent',
                                    borderColor: skin.border,
                                    color: isSelected ? skin.accent : skin.textPrimary,
                                  }}
                                >
                                  <span className="flex items-center gap-2 font-data text-xs font-semibold">
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      {translateChannelViewLabel(opt.id, lang)}
                                      {opt.id === 'grid' ? ' (2×2)' : ''}
                                    </span>
                                  </span>
                                  {isSelected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: skin.accent }}
                                    />
                                  )}
                                </button>
                              );
                            })
                          : CHANNEL_VIEW_OPTIONS.map((opt) => {
                              const Icon = opt.icon;
                              const isSelected = channelViewMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={isSelected}
                                  onClick={() => {
                                    setChannelViewMode(opt.id);
                                    setContentMoreMenuOpen(false);
                                  }}
                                  className="w-full px-3 py-2 text-left cursor-pointer border-b last:border-b-0 transition-colors flex items-center justify-between gap-2"
                                  style={{
                                    backgroundColor: isSelected ? skin.headerBg : 'transparent',
                                    borderColor: skin.border,
                                    color: isSelected ? skin.accent : skin.textPrimary,
                                  }}
                                >
                                  <span className="flex items-center gap-2 font-data text-xs font-semibold">
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      {translateChannelViewLabel(opt.id, lang)}
                                      {opt.id === 'grid' ? ' (2×2)' : ''}
                                    </span>
                                  </span>
                                  {isSelected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: skin.accent }}
                                    />
                                  )}
                                </button>
                              );
                            })}
                      </div>

                      {/* Sort Section */}
                      <div
                        className="px-3 py-1.5 border-b font-pixel text-[10px] uppercase"
                        style={{
                          backgroundColor: skin.headerBg,
                          borderColor: skin.border,
                          color: skin.accent,
                        }}
                      >
                        {tr('toolbar.sortHeading')}
                      </div>
                      <div className="py-1">
                        {selectedContentCategory === null
                          ? CATEGORY_SORT_OPTIONS.map((opt) => {
                              const isSelected = categorySortMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={isSelected}
                                  onClick={() => {
                                    setCategorySortMode(opt.id);
                                    setContentMoreMenuOpen(false);
                                  }}
                                  className="w-full px-3 py-2 text-left cursor-pointer border-b last:border-b-0 transition-colors flex items-center justify-between gap-2"
                                  style={{
                                    backgroundColor: isSelected ? skin.headerBg : 'transparent',
                                    borderColor: skin.border,
                                    color: isSelected ? skin.accent : skin.textPrimary,
                                  }}
                                >
                                  <span className="font-data text-xs font-semibold">
                                    {translateChannelSortOption(opt.id, 'label', lang)}
                                  </span>
                                  {isSelected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: skin.accent }}
                                    />
                                  )}
                                </button>
                              );
                            })
                          : CHANNEL_SORT_OPTIONS.map((opt) => {
                              const isSelected = channelSortMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={isSelected}
                                  onClick={() => {
                                    setChannelSortMode(opt.id);
                                    setContentMoreMenuOpen(false);
                                  }}
                                  className="w-full px-3 py-2 text-left cursor-pointer border-b last:border-b-0 transition-colors flex items-center justify-between gap-2"
                                  style={{
                                    backgroundColor: isSelected ? skin.headerBg : 'transparent',
                                    borderColor: skin.border,
                                    color: isSelected ? skin.accent : skin.textPrimary,
                                  }}
                                >
                                  <span className="font-data text-xs font-semibold">
                                    {translateChannelSortOption(opt.id, 'label', lang)}
                                  </span>
                                  {isSelected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: skin.accent }}
                                    />
                                  )}
                                </button>
                              );
                            })}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {(activeTab === 'guide' || activeTab === 'remote') && (
              <div
                className={`${
                  activeTab === 'guide' ? 'flex' : 'hidden lg:flex'
                } items-center gap-1 sm:gap-2`}
              >
                {/* Guide Three-Dotted Menu Button (EPG view, Detailed EPG, Video and audio processing) */}
                <div className="relative" ref={guideMoreMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setCastMenuOpen(false);
                      setGuideMoreMenuOpen((prev) => !prev);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={guideMoreMenuOpen}
                    aria-label={tr('toolbar.moreOptions')}
                    title={tr('toolbar.moreOptions')}
                    className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-1.5 sm:px-2 border stb-bevel font-data text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center"
                    style={{
                      backgroundColor: guideMoreMenuOpen ? skin.accent : skin.panelBg,
                      borderColor: guideMoreMenuOpen ? skin.accent : skin.border,
                      color: guideMoreMenuOpen ? skin.accentText : skin.textPrimary,
                    }}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {guideMoreMenuOpen && (
                    <div
                      role="menu"
                      aria-label={tr('toolbar.moreOptions')}
                      className="absolute right-0 top-full mt-1.5 z-50 w-64 max-w-[85vw] max-h-[75dvh] overflow-y-auto retro-scroll border-2 stb-bevel shadow-xl"
                      style={{
                        backgroundColor: skin.panelBg,
                        borderColor: skin.accent,
                      }}
                    >
                      {/* EPG View Section */}
                      <div
                        className="px-3 py-1.5 border-b font-pixel text-[10px] uppercase"
                        style={{
                          backgroundColor: skin.headerBg,
                          borderColor: skin.border,
                          color: skin.accent,
                        }}
                      >
                        {tr('toolbar.epgViewHeading')}
                      </div>
                      <div className="py-1 border-b" style={{ borderColor: skin.border }}>
                        {EPG_CHANNEL_MODES.map((modeOpt) => {
                          const isSelected = effects.epgChannelMode === modeOpt.id;
                          return (
                            <button
                              key={modeOpt.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={isSelected}
                              onClick={() => {
                                handleUpdateEffects({ epgChannelMode: modeOpt.id });
                                setGuideMoreMenuOpen(false);
                              }}
                              className="w-full px-3 py-2 text-left cursor-pointer border-b last:border-b-0 transition-colors flex items-start justify-between gap-2"
                              style={{
                                backgroundColor: isSelected ? skin.headerBg : 'transparent',
                                borderColor: skin.border,
                                color: skin.textPrimary,
                              }}
                            >
                              <div className="min-w-0">
                                <div
                                  className="font-data text-xs font-semibold"
                                  style={{
                                    color: isSelected ? skin.accent : skin.textPrimary,
                                  }}
                                >
                                  {translateEpgChannelMode(modeOpt.id, 'label', lang)}
                                </div>
                                <div
                                  className="font-data text-[10px] leading-snug mt-0.5"
                                  style={{ color: skin.textMuted }}
                                >
                                  {translateEpgChannelMode(modeOpt.id, 'desc', lang)}
                                </div>
                              </div>
                              {isSelected && (
                                <Check
                                  className="w-4 h-4 shrink-0 mt-0.5"
                                  style={{ color: skin.accent }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Detailed EPG Toggle */}
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={effects.epgDetailed}
                        onClick={() =>
                          handleUpdateEffects({ epgDetailed: !effects.epgDetailed })
                        }
                        className="w-full px-3 py-2.5 border-b text-left cursor-pointer flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: effects.epgDetailed ? skin.headerBg : 'transparent',
                          borderColor: skin.border,
                          color: skin.textPrimary,
                        }}
                      >
                        <span className="flex items-center gap-2 font-data text-xs font-semibold">
                          <LayoutList className="w-3.5 h-3.5 shrink-0" style={{ color: skin.accent }} />
                          <span>{tr('toolbar.detailedFull')}</span>
                        </span>
                        <span
                          className="px-1.5 py-0.5 font-pixel text-[9px] border shrink-0"
                          style={{
                            backgroundColor: effects.epgDetailed ? skin.accent : skin.appBg,
                            borderColor: effects.epgDetailed ? skin.accent : skin.border,
                            color: effects.epgDetailed ? skin.accentText : skin.textMuted,
                          }}
                        >
                          {effects.epgDetailed ? tr('common.on') : tr('common.off')}
                        </span>
                      </button>

                      {/* Video and audio processing */}
                      <div
                        className="px-3 py-1.5 border-b font-pixel text-[10px] uppercase"
                        style={{
                          backgroundColor: skin.headerBg,
                          borderColor: skin.border,
                          color: skin.accent,
                        }}
                      >
                        {tr('toolbar.videoAudioProcessing')}
                      </div>
                      <div className="py-1">
                        {(
                          [
                            'prefer_hardware',
                            'only_hardware',
                            'prefer_software',
                            'only_software',
                          ] as const
                        ).map((decoderId) => {
                          const opt = DECODER_OPTIONS.find((d) => d.id === decoderId);
                          if (!opt) return null;
                          const isSelected = effects.decoderMode === decoderId;
                          return (
                            <button
                              key={decoderId}
                              type="button"
                              role="menuitemradio"
                              aria-checked={isSelected}
                              onClick={() => {
                                handleUpdateEffects({ decoderMode: decoderId });
                                setGuideMoreMenuOpen(false);
                              }}
                              className="w-full px-3 py-2 text-left cursor-pointer border-b last:border-b-0 transition-colors flex items-center justify-between gap-2"
                              style={{
                                backgroundColor: isSelected ? skin.headerBg : 'transparent',
                                borderColor: skin.border,
                                color: isSelected ? skin.accent : skin.textPrimary,
                              }}
                            >
                              <span className="font-data text-xs font-semibold">
                                {translateDecoderOption(decoderId, lang)}
                              </span>
                              {isSelected && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: skin.accent }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Expandable Channel Search Bar (opened via Search icon button on Channels) */}
        {activeTab === 'channels' && channelSearchOpen && (
          <div
            className="px-2.5 sm:px-6 pb-2.5 pt-1 border-t flex items-center gap-2"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.border,
            }}
          >
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: skin.textMuted }}
              />
              <input
                ref={channelSearchInputRef}
                type="search"
                value={channelQuery}
                onChange={(e) => setChannelQuery(e.target.value)}
                placeholder={tr('toolbar.searchPlaceholder')}
                aria-label={tr('toolbar.searchAria')}
                className="w-full min-h-[38px] pl-9 pr-3 font-data text-xs border focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              />
            </div>
            {channelQuery && (
              <button
                type="button"
                onClick={() => {
                  setChannelQuery('');
                  channelSearchInputRef.current?.focus();
                }}
                aria-label={tr('toolbar.clearSearchAria')}
                className="min-h-[38px] px-2.5 border stb-bevel font-data text-xs cursor-pointer shrink-0"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                {tr('toolbar.clearSearch')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setChannelSearchOpen(false)}
              aria-label={tr('toolbar.closeSearchAria')}
              className="min-h-[38px] min-w-[38px] border stb-bevel flex items-center justify-center cursor-pointer shrink-0"
              style={{
                backgroundColor: skin.appBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Playlist Selection Breakdown Bar (moved below the top bar on Content section, without All Playlists) */}
        {activeTab === 'channels' && (
          <div
            className="px-2.5 sm:px-6 py-2 border-t flex items-center"
            style={{
              backgroundColor: skin.appBg,
              borderColor: skin.border,
            }}
          >
            <div className="relative w-full max-w-[1440px] mx-auto" ref={playlistMenuRef}>
              {(() => {
                const selectedPlaylist = activePlaylistId
                  ? playlistOptions.find((src) => src.id === activePlaylistId) ?? null
                  : null;
                const activeLabel = selectedPlaylist
                  ? selectedPlaylist.name
                  : tr('playlist.noPlaylists');
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setCastMenuOpen(false);
                        setContentMoreMenuOpen(false);
                        setPlaylistMenuOpen((prev) => !prev);
                      }}
                      aria-haspopup="listbox"
                      aria-expanded={playlistMenuOpen}
                      title={tr('playlist.tooltip', { label: activeLabel })}
                      aria-label={tr('playlist.selectAria', { label: activeLabel })}
                      className="w-full sm:w-auto sm:min-w-[260px] min-h-[38px] px-3 border stb-bevel font-data text-xs font-semibold whitespace-nowrap cursor-pointer flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: playlistMenuOpen ? skin.headerBg : skin.panelBg,
                        borderColor: playlistMenuOpen ? skin.accent : skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: skin.accent }} />
                        <span className="truncate">{activeLabel}</span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          playlistMenuOpen ? 'rotate-180' : ''
                        }`}
                        style={{ color: skin.accent }}
                      />
                    </button>

                    {playlistMenuOpen && (
                      <div
                        role="listbox"
                        aria-label={tr('playlist.selectorAria')}
                        className="absolute left-0 top-full mt-1.5 z-50 w-full sm:w-72 max-w-[calc(100vw-24px)] border-2 stb-bevel shadow-xl overflow-hidden"
                        style={{
                          backgroundColor: skin.panelBg,
                          borderColor: skin.accent,
                        }}
                      >
                        <div
                          className="px-3 py-1.5 border-b flex items-center justify-between gap-2 font-pixel text-[10px]"
                          style={{
                            backgroundColor: skin.headerBg,
                            borderColor: skin.border,
                            color: skin.accent,
                          }}
                        >
                          <span>{tr('playlist.header')}</span>
                          <span className="font-data text-[10px]" style={{ color: skin.textMuted }}>
                            {tr('playlist.activeCount', { count: playlistOptions.length })}
                          </span>
                        </div>

                        <div className="max-h-64 overflow-y-auto retro-scroll py-1">
                          {playlistOptions.length === 0 ? (
                            <div
                              className="px-3 py-3 font-data text-xs text-center"
                              style={{ color: skin.textMuted }}
                            >
                              {tr('playlist.noPlaylists')}
                            </div>
                          ) : (
                            playlistOptions.map((src) => {
                              const isSelected = activePlaylistId === src.id;
                              const typeLabel =
                                src.type === 'builtin'
                                  ? tr('playlist.demoTag')
                                  : src.type === 'xtream'
                                    ? 'XTREAM'
                                    : src.type === 'mpd'
                                      ? 'DASH'
                                      : 'M3U';
                              return (
                                <button
                                  key={src.id}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  onClick={() => {
                                    setSelectedPlaylistId(src.id);
                                    setChannelGroup('All');
                                    setSelectedContentCategory(null);
                                    setChannelQuery('');
                                    setPlaylistMenuOpen(false);
                                  }}
                                  className="w-full px-3 py-2 text-left cursor-pointer border-b last:border-b-0 transition-colors flex items-center justify-between gap-2"
                                  style={{
                                    backgroundColor: isSelected ? skin.headerBg : 'transparent',
                                    borderColor: skin.border,
                                    color: isSelected ? skin.accent : skin.textPrimary,
                                  }}
                                >
                                  <div className="min-w-0">
                                    <div className="font-data text-xs font-semibold truncate">
                                      {src.name}
                                    </div>
                                    <div
                                      className="font-data text-[10px]"
                                      style={{ color: skin.textMuted }}
                                    >
                                      {typeLabel} •{' '}
                                      {tr('playlist.channelsCount', {
                                        count: src.visibleCount,
                                      })}
                                    </div>
                                  </div>
                                  {isSelected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: skin.accent }}
                                    />
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setPlaylistMenuOpen(false);
                            setActiveTab('settings');
                            mainScrollRef.current?.scrollTo({ top: 0 });
                          }}
                          className="w-full px-3 py-2 border-t text-left font-pixel text-[10px] cursor-pointer flex items-center justify-between"
                          style={{
                            backgroundColor: skin.appBg,
                            borderColor: skin.border,
                            color: skin.accent,
                          }}
                        >
                          <span>{tr('playlist.addManage')}</span>
                          <span>→</span>
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        )}

        <SkinStripeBar colors={skin.stripeColors} className="h-1" />
      </header>

      <div
        className={`flex-1 min-h-0 flex flex-col overflow-hidden ${
          showMobilePlayer ? 'max-lg:landscape:flex-row' : ''
        }`}
      >
      {/* Pinned Top Stage: CRT IPTV Screen + Desktop Satellite Remote (hidden on Channels & Settings) */}
      <section
        aria-label={tr('app.pinnedMonitorAria')}
        className={`${
          showMobilePlayer
            ? 'block max-lg:landscape:w-[clamp(352px,45vw,470px)] max-lg:landscape:shrink-0 max-lg:landscape:h-full max-lg:landscape:overflow-y-auto retro-scroll max-lg:landscape:border-b-0 max-lg:landscape:border-r-2'
            : activeTab === 'remote'
              ? 'hidden lg:block'
              : 'hidden'
        } shrink-0 z-30 border-b-2`}
        style={{
          backgroundColor: skin.appBg,
          borderColor: skin.border,
        }}
      >
        <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-2 sm:py-3 max-lg:landscape:px-2.5 max-lg:landscape:py-2">
          <div className="flex flex-col lg:flex-row gap-3 sm:gap-4 items-start lg:justify-center">
            <div className="w-full max-w-[calc(56dvh*16/9)] max-lg:landscape:max-w-none mx-auto lg:mx-0 lg:w-[min(66%,calc(45dvh*16/9))] lg:max-w-none lg:shrink-0">
              <CrtVideoPlayer
                channel={effectivePlayerChannel}
                channels={directoryPlaylistChannels}
                guideChannels={guideChannels}
                epgPrograms={effectiveEpgPrograms}
                xmltvChannelNames={xmltvChannelNames}
                playlistName={activePlaylistName}
                guidePlaylistName={guidePlaylistName}
                currentProgram={currentProgram}
                nextProgram={nextProgram}
                skin={skin}
                effects={effects}
                nowMs={nowMs}
                channelNumberInput={channelNumberInput}
                volume={volume}
                isMuted={isMuted}
                isSuspended={activeTab !== 'guide'}
                volumeOsdTick={volumeOsdTick}
                remotePlayToggleTick={remotePlayToggleTick}
                remoteAspectTick={remoteAspectTick}
                onSetVolume={handleSetVolume}
                onChannelStep={handleChannelStep}
                onSelectChannel={handleSelectChannel}
                onToggleFavorite={handleToggleFavorite}
                onUpdateChannelDrm={handleUpdateChannelDrm}
                onUpdateEffects={handleUpdateEffects}
                onOpenMenu={() => {
                  const doc = document as Document & {
                    webkitFullscreenElement?: Element | null;
                    webkitExitFullscreen?: () => Promise<void> | void;
                  };
                  if (doc.fullscreenElement || doc.webkitFullscreenElement) {
                    if (doc.exitFullscreen) {
                      doc.exitFullscreen().catch(() => {});
                    } else {
                      doc.webkitExitFullscreen?.();
                    }
                  }
                  setActiveTab('settings');
                  mainScrollRef.current?.scrollTo({ top: 0 });
                }}
                onUpdateWeatherConfig={(patch) =>
                  handleUpdateEffects({
                    weather3: { ...effects.weather3, ...patch },
                  })
                }
              />
            </div>

            <div className="hidden lg:block lg:flex-1 lg:min-w-[280px] lg:max-w-[480px] lg:max-h-[calc(45dvh+106px)] lg:overflow-y-auto retro-scroll">
              <RetroRemoteControl
                channelNumberInput={channelNumberInput}
                isMuted={isMuted}
                isFavorite={Boolean(effectivePlayerChannel.isFavorite)}
                language={lang}
                onDigitPress={handleDigitPress}
                onConfirmChannelNumber={() => confirmChannelInput()}
                onClearInput={handleClearChannelInput}
                onOpenSettings={() => {
                  setActiveTab('settings');
                  mainScrollRef.current?.scrollTo({ top: 0 });
                }}
                onChannelStep={handleChannelStep}
                onVolumeStep={handleVolumeStep}
                onToggleMute={handleToggleMute}
                onTogglePlay={handleToggleRemotePlay}
                onCycleAspect={handleCycleAspectRatio}
                onToggleFavorite={() =>
                  handleToggleFavorite(effectivePlayerChannel.id)
                }
                onPreviousChannel={handlePreviousChannel}
                onOpenGuide={() => setActiveTab('guide')}
                onToggleOsd={() =>
                  handleUpdateEffects({ osdPinned: !effects.osdPinned })
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Independently Scrollable Lower Broadcast Workspace (Right side in Mobile/Tablet Landscape Guide) */}
      <main
        id="top"
        ref={mainScrollRef}
        className={`flex-1 min-w-0 min-h-0 retro-scroll ${
          activeTab === 'guide'
            ? 'overflow-hidden flex flex-col pb-2 sm:pb-4'
            : activeTab === 'remote'
              ? 'max-lg:overflow-y-auto max-lg:pb-4 lg:overflow-hidden lg:flex lg:flex-col lg:pb-4'
              : 'overflow-y-auto pb-4 lg:pb-8'
        }`}
      >
        <div
          className={`max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3 sm:pt-4 max-lg:landscape:pt-2 ${
            activeTab === 'guide'
              ? 'flex-1 min-h-0 flex flex-col'
              : activeTab === 'remote'
                ? 'space-y-4 sm:space-y-6 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col'
                : 'space-y-4 sm:space-y-6'
          }`}
        >
          {/* Mobile Tab Content OR Desktop Active Section */}
          <div
            className={`lg:hidden ${
              activeTab === 'guide' ? 'flex-1 min-h-0 flex flex-col' : ''
            }`}
          >
          {activeTab === 'guide' && (
              <EpgGuideGrid
                channels={directoryPlaylistChannels}
                programs={effectiveEpgPrograms}
                xmltvChannelNames={xmltvChannelNames}
                activeChannelId={activeChannel.id}
                skin={skin}
                nowMs={nowMs}
                epgChannelMode={effects.epgChannelMode}
                epgDetailed={effects.epgDetailed}
                language={lang}
                onSelectChannel={handleSelectChannel}
                onImportPlaylistRequest={handleImportFromGuide}
                onEnableDemoPlaylist={handleEnableDemoFromGuide}
              />
            )}

          {activeTab === 'channels' && (
            <ChannelDirectory
              channels={filteredDirectoryChannels}
              allChannels={directoryPlaylistChannels}
              groups={channelGroups}
              activeGroup={activeChannelGroup}
              isCategoryOpen={selectedContentCategory !== null}
              programs={effectiveEpgPrograms}
              xmltvChannelNames={xmltvChannelNames}
              activeChannelId={activeChannel.id}
              skin={skin}
              nowMs={nowMs}
              sortMode={channelSortMode}
              viewMode={channelViewMode}
              categorySortMode={categorySortMode}
              categoryViewMode={categoryViewMode}
              categoryQuery={channelQuery}
              channelViewCounts={channelViewCounts}
              recentChannelIds={recentChannelIds}
              groupsVideos={effects.groupsVideos}
              language={lang}
              onSelectGroup={(grp) => {
                setChannelGroup(grp);
                setSelectedContentCategory(grp);
                setChannelQuery('');
              }}
              onBackToCategories={() => {
                setSelectedContentCategory(null);
                setChannelQuery('');
              }}
              onSelectChannel={(ch) => {
                handleSelectChannel(ch);
                setActiveTab('guide');
                mainScrollRef.current?.scrollTo({ top: 0 });
              }}
              onToggleFavorite={handleToggleFavorite}
              onRemoveRecentlyWatched={handleRemoveRecentlyWatched}
            />
          )}

          {activeTab === 'remote' && (
            <RetroRemoteControl
              channelNumberInput={channelNumberInput}
              isMuted={isMuted}
              isFavorite={Boolean(effectivePlayerChannel.isFavorite)}
              language={lang}
              onDigitPress={handleDigitPress}
              onConfirmChannelNumber={() => {
                if (confirmChannelInput()) {
                  setActiveTab('guide');
                  mainScrollRef.current?.scrollTo({ top: 0 });
                }
              }}
              onClearInput={handleClearChannelInput}
              onOpenSettings={() => {
                setActiveTab('settings');
                mainScrollRef.current?.scrollTo({ top: 0 });
              }}
              onChannelStep={handleChannelStep}
              onVolumeStep={handleVolumeStep}
              onToggleMute={handleToggleMute}
              onTogglePlay={handleToggleRemotePlay}
              onCycleAspect={handleCycleAspectRatio}
              onToggleFavorite={() =>
                handleToggleFavorite(effectivePlayerChannel.id)
              }
              onPreviousChannel={handlePreviousChannel}
              onOpenGuide={() => {
                setActiveTab('guide');
                mainScrollRef.current?.scrollTo({ top: 0 });
              }}
              onToggleOsd={() =>
                handleUpdateEffects({ osdPinned: !effects.osdPinned })
              }
            />
          )}

          {activeTab === 'settings' && (
            <SettingsStudio
              channels={channels}
              sources={sources}
              epgSources={epgSources}
              epgCount={effectiveEpgPrograms.length}
              activeSkinId={skinId}
              themeMode={themeMode}
              resolvedMode={resolvedMode}
              effects={effects}
              skin={skin}
              showBuiltinDemo={showBuiltinDemo}
              customThemes={customThemes}
              themeOverrides={themeOverrides}
              externalPlaylistAction={externalPlaylistAction}
              onConsumeExternalPlaylistAction={handleConsumeExternalPlaylistAction}
              onSelectSkin={handleSelectSkin}
              onSelectThemeMode={setThemeMode}
              onUpdateBuiltInThemeOverride={handleUpdateBuiltInThemeOverride}
              onResetBuiltInTheme={handleResetBuiltInTheme}
              onCreateCustomTheme={handleCreateCustomTheme}
              onUpdateCustomTheme={handleUpdateCustomTheme}
              onDeleteCustomTheme={handleDeleteCustomTheme}
              onUpdateEffects={handleUpdateEffects}
              onToggleBuiltinDemo={() => setShowBuiltinDemo((prev) => !prev)}
              onImportChannels={handleImportChannels}
              onUpdateSource={handleUpdateSource}
              onRemoveSource={handleRemoveSource}
              onImportEpg={handleImportEpg}
              onUpdateEpgSourceMeta={handleUpdateEpgSourceMeta}
              onRemoveEpgSource={handleRemoveEpgSource}
              onUpdateAllPlaylists={handleUpdateAllPlaylists}
              onUpdateAllEpg={handleUpdateAllEpg}
              onClearEpgData={handleClearEpgData}
              onClearMostViewedHistory={handleClearMostViewedHistory}
              onClearRecentlyWatchedHistory={handleClearRecentlyWatchedHistory}
              onClearVideoScalingHistory={handleClearVideoScalingHistory}
              onResetLineup={handleResetLineup}
            />
          )}
        </div>

        <div
          className={`hidden ${
            desktopTab === 'guide' ? 'lg:flex lg:flex-1 lg:min-h-0 lg:flex-col' : 'lg:block'
          }`}
        >
          {desktopTab === 'guide' && (
              <EpgGuideGrid
                channels={directoryPlaylistChannels}
                programs={effectiveEpgPrograms}
                xmltvChannelNames={xmltvChannelNames}
                activeChannelId={activeChannel.id}
                skin={skin}
                nowMs={nowMs}
                epgChannelMode={effects.epgChannelMode}
                epgDetailed={effects.epgDetailed}
                language={lang}
                onSelectChannel={handleSelectChannel}
                onImportPlaylistRequest={handleImportFromGuide}
                onEnableDemoPlaylist={handleEnableDemoFromGuide}
              />
            )}

          {desktopTab === 'channels' && (
            <ChannelDirectory
              channels={filteredDirectoryChannels}
              allChannels={directoryPlaylistChannels}
              groups={channelGroups}
              activeGroup={activeChannelGroup}
              isCategoryOpen={selectedContentCategory !== null}
              programs={effectiveEpgPrograms}
              xmltvChannelNames={xmltvChannelNames}
              activeChannelId={activeChannel.id}
              skin={skin}
              nowMs={nowMs}
              sortMode={channelSortMode}
              viewMode={channelViewMode}
              categorySortMode={categorySortMode}
              categoryViewMode={categoryViewMode}
              categoryQuery={channelQuery}
              channelViewCounts={channelViewCounts}
              recentChannelIds={recentChannelIds}
              groupsVideos={effects.groupsVideos}
              language={lang}
              onSelectGroup={(grp) => {
                setChannelGroup(grp);
                setSelectedContentCategory(grp);
                setChannelQuery('');
              }}
              onBackToCategories={() => {
                setSelectedContentCategory(null);
                setChannelQuery('');
              }}
              onSelectChannel={handleSelectChannel}
              onToggleFavorite={handleToggleFavorite}
              onRemoveRecentlyWatched={handleRemoveRecentlyWatched}
            />
          )}

          {desktopTab === 'settings' && (
            <SettingsStudio
              channels={channels}
              sources={sources}
              epgSources={epgSources}
              epgCount={effectiveEpgPrograms.length}
              activeSkinId={skinId}
              themeMode={themeMode}
              resolvedMode={resolvedMode}
              effects={effects}
              skin={skin}
              showBuiltinDemo={showBuiltinDemo}
              customThemes={customThemes}
              themeOverrides={themeOverrides}
              externalPlaylistAction={externalPlaylistAction}
              onConsumeExternalPlaylistAction={handleConsumeExternalPlaylistAction}
              onSelectSkin={handleSelectSkin}
              onSelectThemeMode={setThemeMode}
              onUpdateBuiltInThemeOverride={handleUpdateBuiltInThemeOverride}
              onResetBuiltInTheme={handleResetBuiltInTheme}
              onCreateCustomTheme={handleCreateCustomTheme}
              onUpdateCustomTheme={handleUpdateCustomTheme}
              onDeleteCustomTheme={handleDeleteCustomTheme}
              onUpdateEffects={handleUpdateEffects}
              onToggleBuiltinDemo={() => setShowBuiltinDemo((prev) => !prev)}
              onImportChannels={handleImportChannels}
              onUpdateSource={handleUpdateSource}
              onRemoveSource={handleRemoveSource}
              onImportEpg={handleImportEpg}
              onUpdateEpgSourceMeta={handleUpdateEpgSourceMeta}
              onRemoveEpgSource={handleRemoveEpgSource}
              onUpdateAllPlaylists={handleUpdateAllPlaylists}
              onUpdateAllEpg={handleUpdateAllEpg}
              onClearEpgData={handleClearEpgData}
              onClearMostViewedHistory={handleClearMostViewedHistory}
              onClearRecentlyWatchedHistory={handleClearRecentlyWatchedHistory}
              onClearVideoScalingHistory={handleClearVideoScalingHistory}
              onResetLineup={handleResetLineup}
            />
          )}
        </div>
        </div>
      </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Navigation Bar */}
      <nav
        aria-label={tr('nav.mobileAria')}
        className={`lg:hidden shrink-0 z-40 border-t-2 grid grid-cols-4 h-16 max-lg:landscape:h-12 ${
          skin.glassEffect ? 'skin-glass' : ''
        }`}
        style={{
          backgroundColor: skin.headerBg,
          borderColor: skin.border,
        }}
      >
        {(
          [
            { id: 'guide', label: tr('nav.guide'), icon: Tv },
            { id: 'channels', label: tr('nav.channels'), icon: ListVideo },
            { id: 'remote', label: tr('nav.remote'), icon: Gamepad2 },
            { id: 'settings', label: tr('nav.settings'), icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                mainScrollRef.current?.scrollTo({ top: 0 });
              }}
              className="min-h-[44px] flex flex-col max-lg:landscape:flex-row items-center justify-center gap-0.5 max-lg:landscape:gap-1.5 cursor-pointer"
              style={{
                backgroundColor: isActive ? skin.accent : 'transparent',
                color: isActive ? skin.accentText : skin.textPrimary,
              }}
            >
              <Icon className="w-5 h-5 max-lg:landscape:w-4 max-lg:landscape:h-4" />
              <span className="font-pixel text-[9px] tracking-tight whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
    </>
  );
}
