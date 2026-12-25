import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileUp,
  Globe,
  Laptop,
  ListMusic,
  Minus,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Tv,
} from 'lucide-react';
import type {
  AppLanguage,
  ArchiveDuration,
  ArchiveType,
  AspectRatioMode,
  BuiltInSkinId,
  Channel,
  CustomThemeDefinition,
  EpgProgram,
  EpgSource,
  EpgUpdateFrequency,
  GuideScrollSpeed,
  PlaylistSource,
  PlaylistUpdateFrequency,
  ReceiverSkin,
  ScreenBezelType,
  ShadowMaskType,
  SkinId,
  ThemeMode,
  ThemeOverridePayload,
  VhsEffectsConfig,
  XtreamPortalConnection,
} from '../types/iptv';
import {
  ARCHIVE_DURATION_OPTIONS,
  ARCHIVE_TYPE_OPTIONS,
  ASPECT_RATIO_MODES,
  BUILT_IN_SKIN_IDS,
  CLOCK_POSITION_OPTIONS,
  DECODER_OPTIONS,
  EPG_CHANNEL_MODES,
  EPG_UPDATE_FREQUENCY_OPTIONS,
  GUIDE_SCROLL_SPEED_OPTIONS,
  LANGUAGE_OPTIONS,
  MAX_ACTIVE_EPG_LIMIT,
  OSD_STYLES,
  PLAYLIST_UPDATE_FREQUENCY_OPTIONS,
  SCALE_TIER_OPTIONS,
  SCREEN_BEZEL_TYPE_OPTIONS,
  SHADOW_MASK_TYPE_OPTIONS,
  TRANSPONDER_DESIGN_VARIANTS,
  VIDEO_BINDING_OPTIONS,
  resolveThemeSkin,
} from '../constants/themes';
import {
  createTranslator,
  formatLocalizedTimestamp,
  resolveAppLanguage,
  t,
  translateArchiveDuration,
  translateArchiveType,
  translateAspectOption,
  translateClockPosition,
  translateDecoderOption,
  translateEpgChannelMode,
  translateEpgUpdateFreq,
  translateLanguageOptionLabel,
  translateLanguageOptionSublabel,
  translateManualWeatherSearchError,
  translateOsdStyleOption,
  translatePlaylistUpdateFreq,
  translateScaleTier,
  translateScrollSpeed,
  translateSkinEra,
  translateTransponderVariantLabel,
  translateVideoBinding,
} from '../i18n/translations';
import {
  buildCallsign,
  extractEpgUrlsFromM3u,
  isValidStreamUrl,
  isXmlOrGzipEpgPath,
  parseM3uOrStreamInput,
} from '../utils/m3uParser';
import { parseXmltv } from '../utils/xmltvParser';
import {
  decodeBufferWithGzipSupport,
  fetchTextWithCorsFallback,
} from '../utils/epgFetcher';
import {
  WEATHER_LOC_EVENT,
  detectGpsWeatherLocation,
  loadSavedWeatherLocation,
  saveWeatherLocation,
  searchWeatherLocationByQuery,
  type WeatherLocation,
} from '../utils/weatherAstronomy';
import { ReceiverEmblem, SkinStripeBar } from './ReceiverSkinGraphics';
import { ThemeEditorPanel } from './ThemeEditorPanel';

export type SettingsSubSection =
  | 'menu'
  | 'playlists'
  | 'epg'
  | 'demo'
  | 'additional'
  | 'deletion'
  | 'theme'
  | 'language';

interface SettingsStudioProps {
  channels: Channel[];
  sources: PlaylistSource[];
  epgSources: EpgSource[];
  epgCount: number;
  activeSkinId: SkinId;
  themeMode: ThemeMode;
  resolvedMode: 'dark' | 'light';
  effects: VhsEffectsConfig;
  skin: ReceiverSkin;
  showBuiltinDemo: boolean;
  customThemes: CustomThemeDefinition[];
  themeOverrides: Record<string, ThemeOverridePayload>;
  externalPlaylistAction?: { mode: 'm3u' | 'xtream'; tick: number } | null;
  onConsumeExternalPlaylistAction?: () => void;
  onSelectSkin: (skinId: SkinId) => void;
  onSelectThemeMode: (mode: ThemeMode) => void;
  onUpdateBuiltInThemeOverride: (skinId: BuiltInSkinId, next: ThemeOverridePayload) => void;
  onResetBuiltInTheme: (skinId: BuiltInSkinId) => void;
  onCreateCustomTheme: (custom: CustomThemeDefinition) => void;
  onUpdateCustomTheme: (custom: CustomThemeDefinition) => void;
  onDeleteCustomTheme: (customId: string) => void;
  onUpdateEffects: (patch: Partial<VhsEffectsConfig>) => void;
  onToggleBuiltinDemo: () => void;
  onImportChannels: (
    source: PlaylistSource,
    newChannels: Channel[],
    xtreamPortal?: XtreamPortalConnection
  ) => void;
  onUpdateSource: (
    source: PlaylistSource,
    newChannels?: Channel[],
    xtreamPortal?: XtreamPortalConnection
  ) => void;
  onRemoveSource: (sourceId: string) => void;
  onImportEpg: (
    programs: EpgProgram[],
    channelNames: Record<string, string>,
    epgSource?: EpgSource
  ) => void;
  onUpdateEpgSourceMeta: (epgSource: EpgSource) => void;
  onRemoveEpgSource: (epgSourceId: string) => void;
  onUpdateAllPlaylists: () => Promise<{ updated: number; failed: number }>;
  onUpdateAllEpg: () => Promise<{ updated: number; failed: number; programs: number }>;
  onClearEpgData: () => void;
  onClearMostViewedHistory: () => void;
  onClearRecentlyWatchedHistory: () => void;
  onClearVideoScalingHistory: () => void;
  onResetLineup: () => void;
}

type ConfirmActionKind =
  | null
  | { type: 'update_playlists' }
  | { type: 'update_epg' }
  | { type: 'delete_epg_data' }
  | { type: 'delete_most_viewed' }
  | { type: 'delete_recently_watched' }
  | { type: 'delete_scaling_history' }
  | { type: 'remove_playlist'; source: PlaylistSource }
  | { type: 'remove_epg'; epgSource: EpgSource }
  | { type: 'reset_demo' }
  | { type: 'reset_theme'; skinId: BuiltInSkinId; name: string }
  | { type: 'delete_theme'; customId: string; name: string };

type BreakdownModalState =
  | null
  | {
      title: string;
      options: { value: string; label: string }[];
      currentValue: string;
      onSelect: (val: string) => void;
    };

function isValidPlaylistOrEpgUrl(raw: string): boolean {
  const trimmed = raw.trim();
  return /^(http|https|ftp):\/\/\S+/i.test(trimmed);
}

function normalizeMatchKey(value?: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildPreferredChannelKeys(
  baseChannels: Channel[],
  extraChannels: Channel[] = []
): Set<string> | undefined {
  const keys = new Set<string>();
  for (const ch of [...extraChannels, ...baseChannels]) {
    const tvg = normalizeMatchKey(ch.tvgId);
    const name = normalizeMatchKey(ch.name);
    const call = normalizeMatchKey(ch.callsign);
    if (tvg) keys.add(tvg);
    if (name) keys.add(name);
    if (call) keys.add(call);
  }
  return keys.size > 0 ? keys : undefined;
}

function deriveEpgSourceName(url: string): string {
  try {
    const parsed = new URL(url);
    const tail = parsed.pathname.split('/').filter(Boolean).pop();
    if (tail && tail.length > 0) return tail;
    return `${parsed.hostname} XMLTV`;
  } catch {
    return 'XMLTV Feed';
  }
}

interface XtreamApiCategory {
  category_id?: string | number;
  category_name?: string;
}

interface XtreamApiLiveStream {
  num?: number;
  name?: string;
  stream_id?: number | string;
  stream_icon?: string;
  epg_channel_id?: string | null;
  category_id?: string | number;
}

interface XtreamApiVodStream {
  name?: string;
  stream_id?: number | string;
  stream_icon?: string;
  container_extension?: string;
  category_id?: string | number;
  added?: string;
}

interface XtreamApiSeriesItem {
  name?: string;
  series_id?: number | string;
  cover?: string;
  plot?: string;
  genre?: string;
  category_id?: string | number;
  last_modified?: string;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  skin,
  language = 'en',
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  skin: ReceiverSkin;
  language?: AppLanguage;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className="w-full min-h-[52px] px-3.5 py-2.5 border stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
      style={{
        backgroundColor: checked ? skin.headerBg : skin.cellBg,
        borderColor: checked ? skin.accent : skin.border,
      }}
    >
      <div className="min-w-0">
        <div
          className="font-data text-xs font-semibold"
          style={{ color: checked ? skin.accent : skin.textPrimary }}
        >
          {label}
        </div>
        {description && (
          <div
            className="font-data text-[11px] mt-0.5 leading-snug"
            style={{ color: skin.textMuted }}
          >
            {description}
          </div>
        )}
      </div>
      <span
        className="font-pixel text-[10px] px-2.5 py-1 shrink-0"
        style={{
          backgroundColor: checked ? skin.accent : skin.appBg,
          color: checked ? skin.accentText : skin.textMuted,
        }}
      >
        {t(language, checked ? 'common.on' : 'common.off')}
      </span>
    </button>
  );
}

function BreakdownButton({
  label,
  valueLabel,
  onClick,
  skin,
}: {
  label: string;
  valueLabel: string;
  onClick: () => void;
  skin: ReceiverSkin;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[48px] px-3.5 py-2 border stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
      style={{
        backgroundColor: skin.cellBg,
        borderColor: skin.border,
      }}
    >
      <span className="font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
        {label}
      </span>
      <span className="flex items-center gap-1.5 font-data text-xs shrink-0" style={{ color: skin.accent }}>
        <span>{valueLabel}</span>
        <ChevronRight className="w-4 h-4" />
      </span>
    </button>
  );
}

export const SettingsStudio: React.FC<SettingsStudioProps> = ({
  channels,
  sources,
  epgSources,
  epgCount,
  activeSkinId,
  themeMode,
  resolvedMode,
  effects,
  skin,
  showBuiltinDemo,
  customThemes,
  themeOverrides,
  externalPlaylistAction,
  onConsumeExternalPlaylistAction,
  onSelectSkin,
  onSelectThemeMode,
  onUpdateBuiltInThemeOverride,
  onResetBuiltInTheme,
  onCreateCustomTheme,
  onUpdateCustomTheme,
  onDeleteCustomTheme,
  onUpdateEffects,
  onToggleBuiltinDemo,
  onImportChannels,
  onUpdateSource,
  onRemoveSource,
  onImportEpg,
  onUpdateEpgSourceMeta,
  onRemoveEpgSource,
  onUpdateAllPlaylists,
  onUpdateAllEpg,
  onClearEpgData,
  onClearMostViewedHistory,
  onClearRecentlyWatchedHistory,
  onClearVideoScalingHistory,
  onResetLineup,
}) => {
  const lang = effects.language;
  const tr = createTranslator(lang);
  const [section, setSection] = useState<SettingsSubSection>('menu');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );
  const [confirmAction, setConfirmAction] = useState<ConfirmActionKind>(null);
  const [breakdownModal, setBreakdownModal] = useState<BreakdownModalState>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Playlists sub-state
  const [addPlaylistMenuOpen, setAddPlaylistMenuOpen] = useState(false);
  const prevExternalPlaylistTickRef = useRef(0);
  const [playlistEditor, setPlaylistEditor] = useState<{
    mode: 'm3u' | 'xtream';
    editingSourceId?: string;
    isFileAttached?: boolean;
    fileName?: string;
    attachedFileContent?: string;
    name: string;
    url: string;
    useDefaultUserAgent: boolean;
    enabled: boolean;
    updateFrequency: PlaylistUpdateFrequency;
    archiveType: ArchiveType;
    archiveDuration: ArchiveDuration;
    loadEpgFromPlaylist: boolean;
    useAllProgramGuides: boolean;
    xtreamUsername: string;
    xtreamPassword: string;
    xtreamIncludeChannels: boolean;
    xtreamIncludeMovies: boolean;
    xtreamIncludeSeries: boolean;
    xtreamStreamType: 'ts' | 'm3u8';
  } | null>(null);
  const [showXtreamPass, setShowXtreamPass] = useState(false);

  // EPG sub-state
  const [epgEditor, setEpgEditor] = useState<{
    editingEpgId?: string;
    isFileAttached?: boolean;
    fileName?: string;
    attachedXmlText?: string;
    name: string;
    url: string;
    enabled: boolean;
    updateFrequency: EpgUpdateFrequency;
    timeOffsetHours: number;
  } | null>(null);

  // Additional settings & Demo sub-views
  const [additionalSubView, setAdditionalSubView] = useState<
    'main' | 'groups_videos' | 'fs_info_panel'
  >('main');
  const [demoSubView, setDemoSubView] = useState<'main' | 'weather3' | 'guide_channels'>('main');
  const [themeSubView, setThemeSubView] = useState<'main' | 'create' | 'edit'>('main');
  const [savedWeatherLoc, setSavedWeatherLoc] = useState<WeatherLocation>(() =>
    loadSavedWeatherLocation()
  );
  const [weatherLocInput, setWeatherLocInput] = useState('');
  const [isSavingWeatherLoc, setIsSavingWeatherLoc] = useState(false);
  const [weatherLocStatus, setWeatherLocStatus] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    const onLocEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<WeatherLocation>).detail;
      if (detail) setSavedWeatherLoc(detail);
    };
    window.addEventListener(WEATHER_LOC_EVENT, onLocEvent);
    return () => window.removeEventListener(WEATHER_LOC_EVENT, onLocEvent);
  }, []);

  useEffect(() => {
    if (
      !externalPlaylistAction ||
      externalPlaylistAction.tick <= prevExternalPlaylistTickRef.current
    ) {
      return;
    }
    prevExternalPlaylistTickRef.current = externalPlaylistAction.tick;
    setSection('playlists');
    setAddPlaylistMenuOpen(false);
    setShowXtreamPass(false);
    setFeedback(null);
    setPlaylistEditor({
      mode: externalPlaylistAction.mode,
      name: '',
      url: '',
      useDefaultUserAgent: true,
      enabled: true,
      updateFrequency: '1d',
      archiveType: externalPlaylistAction.mode === 'xtream' ? 'xtream' : 'auto',
      archiveDuration: 'auto',
      loadEpgFromPlaylist: true,
      useAllProgramGuides: true,
      xtreamUsername: '',
      xtreamPassword: '',
      xtreamIncludeChannels: true,
      xtreamIncludeMovies: true,
      xtreamIncludeSeries: true,
      xtreamStreamType: 'm3u8',
    });
    if (onConsumeExternalPlaylistAction) {
      window.setTimeout(() => onConsumeExternalPlaylistAction(), 0);
    }
  }, [externalPlaylistAction, onConsumeExternalPlaylistAction]);

  const handleSaveManualWeatherLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = weatherLocInput.trim();
    if (!q) {
      setWeatherLocStatus({
        type: 'err',
        msg: tr('settings.w44.errEmptyInput'),
      });
      return;
    }
    setIsSavingWeatherLoc(true);
    setWeatherLocStatus(null);
    try {
      const resolved = await searchWeatherLocationByQuery(
        q,
        effects.weather3.useWeatherStar4000Plus
      );
      saveWeatherLocation(resolved);
      setSavedWeatherLoc(resolved);
      const displayLabel = `${resolved.name}${resolved.region ? `, ${resolved.region}` : ''}`;
      setWeatherLocStatus({
        type: 'ok',
        msg: tr('settings.w44.msgLocationSaved', { location: displayLabel }),
      });
      setFeedback({
        type: 'ok',
        msg: tr('settings.w44.msgWeatherSaved', { location: displayLabel }),
      });
    } catch (err) {
      setWeatherLocStatus({
        type: 'err',
        msg:
          err instanceof Error
            ? translateManualWeatherSearchError(err.message, lang)
            : tr('settings.w44.errLookupFallback'),
      });
    } finally {
      setIsSavingWeatherLoc(false);
    }
  };

  const importedPlaylists = sources.filter((s) => s.type !== 'builtin');

  const openNewM3uEditor = () => {
    setAddPlaylistMenuOpen(false);
    setFeedback(null);
    setPlaylistEditor({
      mode: 'm3u',
      name: '',
      url: '',
      useDefaultUserAgent: true,
      enabled: true,
      updateFrequency: '1d',
      archiveType: 'auto',
      archiveDuration: 'auto',
      loadEpgFromPlaylist: true,
      useAllProgramGuides: true,
      xtreamUsername: '',
      xtreamPassword: '',
      xtreamIncludeChannels: true,
      xtreamIncludeMovies: true,
      xtreamIncludeSeries: true,
      xtreamStreamType: 'm3u8',
    });
  };

  const openNewXtreamEditor = () => {
    setAddPlaylistMenuOpen(false);
    setShowXtreamPass(false);
    setFeedback(null);
    setPlaylistEditor({
      mode: 'xtream',
      name: '',
      url: '',
      useDefaultUserAgent: true,
      enabled: true,
      updateFrequency: '1d',
      archiveType: 'xtream',
      archiveDuration: 'auto',
      loadEpgFromPlaylist: true,
      useAllProgramGuides: true,
      xtreamUsername: '',
      xtreamPassword: '',
      xtreamIncludeChannels: true,
      xtreamIncludeMovies: true,
      xtreamIncludeSeries: true,
      xtreamStreamType: 'm3u8',
    });
  };

  const openEditPlaylistEditor = (src: PlaylistSource) => {
    setFeedback(null);
    setShowXtreamPass(false);
    setPlaylistEditor({
      mode: src.type === 'xtream' ? 'xtream' : 'm3u',
      editingSourceId: src.id,
      isFileAttached: Boolean(src.isFileAttached || src.fileName),
      fileName: src.fileName,
      name: src.name,
      url: src.url || '',
      useDefaultUserAgent: src.useDefaultUserAgent ?? true,
      enabled: src.enabled ?? true,
      updateFrequency: src.updateFrequency ?? '1d',
      archiveType: src.archiveType ?? 'auto',
      archiveDuration: src.archiveDuration ?? 'auto',
      loadEpgFromPlaylist: src.loadEpgFromPlaylist ?? true,
      useAllProgramGuides: src.useAllProgramGuides ?? true,
      xtreamUsername: src.xtreamUsername ?? '',
      xtreamPassword: src.xtreamPassword ?? '',
      xtreamIncludeChannels: src.xtreamIncludeChannels ?? true,
      xtreamIncludeMovies: src.xtreamIncludeMovies ?? true,
      xtreamIncludeSeries: src.xtreamIncludeSeries ?? true,
      xtreamStreamType: src.xtreamStreamType ?? 'm3u8',
    });
  };

  const openNewEpgEditor = () => {
    setFeedback(null);
    setEpgEditor({
      name: '',
      url: '',
      enabled: true,
      updateFrequency: 'auto',
      timeOffsetHours: 0,
    });
  };

  const openEditEpgEditor = (epg: EpgSource) => {
    setFeedback(null);
    setEpgEditor({
      editingEpgId: epg.id,
      isFileAttached: Boolean(epg.isFileAttached || epg.origin === 'file' || epg.fileName),
      fileName: epg.fileName || (epg.origin === 'file' ? epg.name : undefined),
      name: epg.name,
      url: epg.url || '',
      enabled: epg.enabled ?? true,
      updateFrequency: epg.updateFrequency ?? 'auto',
      timeOffsetHours: epg.timeOffsetHours ?? 0,
    });
  };

  const syncEpgUrlsFromPlaylist = async (
    epgUrls: string[],
    playlistSourceId: string,
    playlistSourceName: string,
    importedChannels: Channel[] = []
  ): Promise<number> => {
    let importedCount = 0;
    const preferredKeys = buildPreferredChannelKeys(channels, importedChannels);
    for (let i = 0; i < epgUrls.length; i += 1) {
      const targetUrl = epgUrls[i];
      const name = deriveEpgSourceName(targetUrl);
      const epgId = `epg-auto-${Date.now()}-${i}`;
      try {
        const { text: xmlText } = await fetchTextWithCorsFallback(targetUrl);
        const { programs, channelNames } = parseXmltv(xmlText, preferredKeys);
        if (programs.length > 0) {
          onImportEpg(programs, channelNames, {
            id: epgId,
            name,
            url: targetUrl,
            origin: 'm3u_auto',
            playlistSourceId,
            playlistSourceName,
            programCount: programs.length,
            status: 'loaded',
            updatedAt: Date.now(),
            enabled: true,
            updateFrequency: 'auto',
            timeOffsetHours: 0,
          });
          importedCount += programs.length;
        }
      } catch {
        onImportEpg([], {}, {
          id: epgId,
          name,
          url: targetUrl,
          origin: 'm3u_auto',
          playlistSourceId,
          playlistSourceName,
          programCount: 0,
          status: 'error',
          errorMessage: 'Unable to fetch embedded XMLTV URL.',
          updatedAt: Date.now(),
          enabled: true,
          updateFrequency: 'auto',
          timeOffsetHours: 0,
        });
      }
    }
    return importedCount;
  };

  const handleAttachPlaylistFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !playlistEditor) return;
    try {
      const buffer = await file.arrayBuffer();
      const content = await decodeBufferWithGzipSupport(buffer);
      setPlaylistEditor((prev) =>
        prev
          ? {
              ...prev,
              isFileAttached: true,
              fileName: file.name,
              attachedFileContent: content,
              name: prev.name.trim() ? prev.name : file.name.replace(/\.m3u8?$/i, ''),
            }
          : prev
      );
      setFeedback({ type: 'ok', msg: tr('settings.fb.attached', { name: file.name }) });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : tr('settings.fb.errReadM3u'),
      });
    }
    e.target.value = '';
  };

  const handleAttachEpgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !epgEditor) return;
    try {
      const buffer = await file.arrayBuffer();
      const content = await decodeBufferWithGzipSupport(buffer);
      setEpgEditor((prev) =>
        prev
          ? {
              ...prev,
              isFileAttached: true,
              fileName: file.name,
              attachedXmlText: content,
              name: prev.name.trim() ? prev.name : file.name,
            }
          : prev
      );
      setFeedback({ type: 'ok', msg: tr('settings.fb.attached', { name: file.name }) });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : tr('settings.fb.errReadXml'),
      });
    }
    e.target.value = '';
  };

  const handleSavePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistEditor) return;

    const trimmedName = playlistEditor.name.trim();
    if (!trimmedName) {
      setFeedback({ type: 'err', msg: tr('settings.fb.errPlNameRequired') });
      return;
    }

    const existingSource = playlistEditor.editingSourceId
      ? sources.find((s) => s.id === playlistEditor.editingSourceId)
      : undefined;

    setIsBusy(true);
    setFeedback(null);

    try {
      if (playlistEditor.mode === 'm3u') {
        const hasNewFile = Boolean(playlistEditor.attachedFileContent);
        const isExistingFile = Boolean(existingSource?.isFileAttached);
        const trimmedUrl = playlistEditor.url.trim();

        if (!hasNewFile && !isExistingFile) {
          if (!trimmedUrl || !isValidPlaylistOrEpgUrl(trimmedUrl)) {
            throw new Error(tr('settings.fb.errPlLinkOrFile'));
          }
        }

        const sourceId = existingSource?.id || `src-${Date.now()}`;
        const urlChanged = existingSource ? (existingSource.url || '') !== trimmedUrl : true;

        let parsedChannels: Channel[] | undefined;
        let detectedType: 'm3u' | 'mpd' = existingSource?.type === 'mpd' ? 'mpd' : 'm3u';
        let extractedEpgUrls: string[] = [];

        if (hasNewFile && playlistEditor.attachedFileContent) {
          parsedChannels = parseM3uOrStreamInput(playlistEditor.attachedFileContent, sourceId, 400);
          extractedEpgUrls = extractEpgUrlsFromM3u(playlistEditor.attachedFileContent);
        } else if (!isExistingFile && urlChanged && trimmedUrl) {
          if (trimmedUrl.toLowerCase().startsWith('ftp://')) {
            // Browsers cannot natively fetch FTP URLs; save link metadata or warn clearly
            throw new Error(tr('settings.fb.errPlFtp'));
          }
          if (trimmedUrl.toLowerCase().includes('.mpd')) {
            detectedType = 'mpd';
            parsedChannels = parseM3uOrStreamInput(trimmedUrl, sourceId, 200);
          } else {
            const { text, finalUrl, tvgUrlHeader } = await fetchTextWithCorsFallback(trimmedUrl);
            extractedEpgUrls = extractEpgUrlsFromM3u(text, finalUrl, tvgUrlHeader);
            parsedChannels = parseM3uOrStreamInput(text, sourceId, 200);
            if (
              parsedChannels.length === 0 &&
              (trimmedUrl.toLowerCase().includes('.m3u8') ||
                text.includes('#EXT-X-STREAM-INF'))
            ) {
              parsedChannels = parseM3uOrStreamInput(trimmedUrl, sourceId, 200);
            }
          }
        }

        const now = Date.now();
        if (parsedChannels) {
          parsedChannels = parsedChannels.map((ch) => ({
            ...ch,
            addedAt: ch.addedAt ?? now,
            mediaKind: ch.mediaKind ?? 'live',
          }));
        }

        const savedSource: PlaylistSource = {
          id: sourceId,
          name: trimmedName,
          type: detectedType,
          url: isExistingFile ? undefined : trimmedUrl || undefined,
          fileName: playlistEditor.fileName || existingSource?.fileName,
          isFileAttached: Boolean(playlistEditor.isFileAttached),
          channelCount: parsedChannels
            ? parsedChannels.length
            : existingSource?.channelCount ?? 0,
          updatedAt: now,
          enabled: playlistEditor.enabled,
          useDefaultUserAgent: playlistEditor.useDefaultUserAgent,
          updateFrequency: playlistEditor.updateFrequency,
          archiveType: playlistEditor.archiveType,
          archiveDuration: playlistEditor.archiveDuration,
          loadEpgFromPlaylist: playlistEditor.loadEpgFromPlaylist,
          useAllProgramGuides: playlistEditor.useAllProgramGuides,
        };

        if (existingSource) {
          onUpdateSource(savedSource, parsedChannels);
        } else {
          if (!parsedChannels || parsedChannels.length === 0) {
            throw new Error(tr('settings.fb.errPlEmpty'));
          }
          onImportChannels(savedSource, parsedChannels);
        }

        if (playlistEditor.loadEpgFromPlaylist && extractedEpgUrls.length > 0) {
          await syncEpgUrlsFromPlaylist(
            extractedEpgUrls,
            sourceId,
            trimmedName,
            parsedChannels ?? []
          );
        }

        setPlaylistEditor(null);
        setFeedback({
          type: 'ok',
          msg: existingSource
            ? tr('settings.fb.plUpdated', { name: trimmedName })
            : tr('settings.fb.plAdded', {
                name: trimmedName,
                count: savedSource.channelCount,
              }),
        });
        return;
      }

      // Xtream Codes Mode
      const rawServer = playlistEditor.url.trim();
      const user = playlistEditor.xtreamUsername.trim();
      const pass = playlistEditor.xtreamPassword.trim();

      if (!isValidPlaylistOrEpgUrl(rawServer)) {
        throw new Error(tr('settings.fb.errXtreamUrl'));
      }
      if (!user || !pass) {
        throw new Error(tr('settings.fb.errXtreamAuthFields'));
      }

      const parsedBase = new URL(rawServer);
      if (parsedBase.protocol === 'ftp:') {
        throw new Error(tr('settings.fb.errXtreamFtp'));
      }
      const baseUrl = `${parsedBase.origin}${parsedBase.pathname.replace(/\/+$/, '')}`;
      const qsAuth = `username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}`;
      const sourceId = existingSource?.id || `xtream-${Date.now()}`;

      const needsRefetch =
        !existingSource ||
        existingSource.url !== baseUrl ||
        existingSource.xtreamUsername !== user ||
        existingSource.xtreamPassword !== pass ||
        existingSource.xtreamIncludeChannels !== playlistEditor.xtreamIncludeChannels ||
        existingSource.xtreamIncludeMovies !== playlistEditor.xtreamIncludeMovies ||
        existingSource.xtreamIncludeSeries !== playlistEditor.xtreamIncludeSeries ||
        existingSource.xtreamStreamType !== playlistEditor.xtreamStreamType;

      let parsedChannels: Channel[] | undefined;
      const now = Date.now();

      if (needsRefetch) {
        parsedChannels = [];
        const { text: authText } = await fetchTextWithCorsFallback(
          `${baseUrl}/player_api.php?${qsAuth}`
        );
        const authJson = JSON.parse(authText) as {
          user_info?: { auth?: number };
        };
        if (authJson.user_info && Number(authJson.user_info.auth) === 0) {
          throw new Error(tr('settings.fb.errXtreamBadAuth'));
        }

        let seqNum = 500;

        // Live Channels
        if (playlistEditor.xtreamIncludeChannels) {
          const [{ text: catText }, { text: streamsText }] = await Promise.all([
            fetchTextWithCorsFallback(
              `${baseUrl}/player_api.php?${qsAuth}&action=get_live_categories`
            ).catch(() => ({ text: '[]' })),
            fetchTextWithCorsFallback(
              `${baseUrl}/player_api.php?${qsAuth}&action=get_live_streams`
            ).catch(() => ({ text: '[]' })),
          ]);

          const catMap = new Map<string, string>();
          const cats = JSON.parse(catText) as XtreamApiCategory[];
          if (Array.isArray(cats)) {
            cats.forEach((c) => {
              if (c.category_id !== undefined && c.category_name) {
                catMap.set(String(c.category_id), String(c.category_name));
              }
            });
          }

          const streams = JSON.parse(streamsText) as XtreamApiLiveStream[];
          if (Array.isArray(streams)) {
            streams
              .filter((item) => item.stream_id !== undefined && item.stream_id !== null)
              .forEach((item, idx) => {
                const streamId = String(item.stream_id);
                const chName = (item.name || `Channel ${idx + 1}`).trim();
                const chNum =
                  typeof item.num === 'number' && Number.isFinite(item.num) && item.num > 0
                    ? item.num + 500
                    : seqNum++;
                const group =
                  (item.category_id !== undefined && catMap.get(String(item.category_id))) ||
                  'Xtream Live';
                const streamUrl =
                  playlistEditor.xtreamStreamType === 'm3u8'
                    ? `${baseUrl}/live/${encodeURIComponent(user)}/${encodeURIComponent(pass)}/${encodeURIComponent(streamId)}.m3u8`
                    : `${baseUrl}/${encodeURIComponent(user)}/${encodeURIComponent(pass)}/${encodeURIComponent(streamId)}.ts`;

                parsedChannels!.push({
                  id: `${sourceId}-live-${streamId}-${idx}`,
                  number: chNum,
                  name: chName,
                  callsign: buildCallsign(chName, idx),
                  url: streamUrl,
                  format: playlistEditor.xtreamStreamType === 'm3u8' ? 'hls' : 'auto',
                  group,
                  logo:
                    item.stream_icon && isValidStreamUrl(item.stream_icon)
                      ? item.stream_icon.trim()
                      : undefined,
                  tvgId: item.epg_channel_id?.trim() || undefined,
                  sourceId,
                  addedAt: now,
                  mediaKind: 'live',
                });
              });
          }
        }

        // Movies (VOD)
        if (playlistEditor.xtreamIncludeMovies) {
          const [{ text: vodCatText }, { text: vodText }] = await Promise.all([
            fetchTextWithCorsFallback(
              `${baseUrl}/player_api.php?${qsAuth}&action=get_vod_categories`
            ).catch(() => ({ text: '[]' })),
            fetchTextWithCorsFallback(
              `${baseUrl}/player_api.php?${qsAuth}&action=get_vod_streams`
            ).catch(() => ({ text: '[]' })),
          ]);

          const vodCatMap = new Map<string, string>();
          const vodCats = JSON.parse(vodCatText) as XtreamApiCategory[];
          if (Array.isArray(vodCats)) {
            vodCats.forEach((c) => {
              if (c.category_id !== undefined && c.category_name) {
                vodCatMap.set(String(c.category_id), String(c.category_name));
              }
            });
          }

          const vodList = JSON.parse(vodText) as XtreamApiVodStream[];
          if (Array.isArray(vodList)) {
            vodList
              .filter((v) => v.stream_id !== undefined && v.stream_id !== null)
              .slice(0, 250)
              .forEach((v, idx) => {
                const streamId = String(v.stream_id);
                const title = (v.name || `Movie ${idx + 1}`).trim();
                const ext = (v.container_extension || 'mp4').replace(/^\./, '');
                const addedTs = v.added ? Number(v.added) * 1000 : now;
                const grp =
                  (v.category_id !== undefined && vodCatMap.get(String(v.category_id))) ||
                  'All movies';
                parsedChannels!.push({
                  id: `${sourceId}-vod-${streamId}-${idx}`,
                  number: 2000 + idx,
                  name: title,
                  callsign: buildCallsign(title, idx),
                  url: `${baseUrl}/movie/${encodeURIComponent(user)}/${encodeURIComponent(pass)}/${encodeURIComponent(streamId)}.${ext}`,
                  format: ext === 'm3u8' ? 'hls' : 'mp4',
                  group: grp,
                  logo:
                    v.stream_icon && isValidStreamUrl(v.stream_icon)
                      ? v.stream_icon.trim()
                      : undefined,
                  sourceId,
                  isOnDemand: true,
                  addedAt: Number.isFinite(addedTs) && addedTs > 0 ? addedTs : now,
                  mediaKind: 'movie',
                });
              });
          }
        }

        // Series
        if (playlistEditor.xtreamIncludeSeries) {
          const [{ text: serCatText }, { text: serText }] = await Promise.all([
            fetchTextWithCorsFallback(
              `${baseUrl}/player_api.php?${qsAuth}&action=get_series_categories`
            ).catch(() => ({ text: '[]' })),
            fetchTextWithCorsFallback(
              `${baseUrl}/player_api.php?${qsAuth}&action=get_series`
            ).catch(() => ({ text: '[]' })),
          ]);

          const serCatMap = new Map<string, string>();
          const serCats = JSON.parse(serCatText) as XtreamApiCategory[];
          if (Array.isArray(serCats)) {
            serCats.forEach((c) => {
              if (c.category_id !== undefined && c.category_name) {
                serCatMap.set(String(c.category_id), String(c.category_name));
              }
            });
          }

          const serList = JSON.parse(serText) as XtreamApiSeriesItem[];
          if (Array.isArray(serList)) {
            serList
              .filter((s) => s.series_id !== undefined && s.series_id !== null)
              .slice(0, 200)
              .forEach((s, idx) => {
                const sid = String(s.series_id);
                const title = (s.name || `Series ${idx + 1}`).trim();
                const modTs = s.last_modified ? Number(s.last_modified) * 1000 : now;
                const grp =
                  (s.category_id !== undefined && serCatMap.get(String(s.category_id))) ||
                  'All series';
                parsedChannels!.push({
                  id: `${sourceId}-series-${sid}-${idx}`,
                  number: 3000 + idx,
                  name: title,
                  callsign: buildCallsign(title, idx),
                  url: `${baseUrl}/series/${encodeURIComponent(user)}/${encodeURIComponent(pass)}/${encodeURIComponent(sid)}.${playlistEditor.xtreamStreamType === 'm3u8' ? 'm3u8' : 'mp4'}`,
                  format: playlistEditor.xtreamStreamType === 'm3u8' ? 'hls' : 'auto',
                  group: grp,
                  logo:
                    s.cover && isValidStreamUrl(s.cover) ? s.cover.trim() : undefined,
                  subtitle: s.plot || s.genre,
                  sourceId,
                  isOnDemand: true,
                  addedAt: Number.isFinite(modTs) && modTs > 0 ? modTs : now,
                  mediaKind: 'series',
                });
              });
          }
        }

        if (parsedChannels.length === 0) {
          throw new Error(tr('settings.fb.errXtreamZero'));
        }

        if (playlistEditor.loadEpgFromPlaylist) {
          const xmltvUrl = `${baseUrl}/xmltv.php?${qsAuth}`;
          try {
            const { text: xmlText } = await fetchTextWithCorsFallback(xmltvUrl);
            const { programs, channelNames } = parseXmltv(
              xmlText,
              buildPreferredChannelKeys(channels, parsedChannels)
            );
            if (programs.length > 0) {
              onImportEpg(programs, channelNames, {
                id: `epg-xtream-${Date.now()}`,
                name: `${trimmedName} XMLTV`,
                url: xmltvUrl,
                origin: 'xtream',
                playlistSourceId: sourceId,
                playlistSourceName: trimmedName,
                programCount: programs.length,
                status: 'loaded',
                updatedAt: now,
                enabled: true,
                updateFrequency: 'auto',
                timeOffsetHours: 0,
              });
            }
          } catch {
            // Optional server XMLTV endpoint
          }
        }
      }

      const savedSource: PlaylistSource = {
        id: sourceId,
        name: trimmedName,
        type: 'xtream',
        url: baseUrl,
        channelCount: parsedChannels
          ? parsedChannels.length
          : existingSource?.channelCount ?? 0,
        updatedAt: now,
        enabled: playlistEditor.enabled,
        useDefaultUserAgent: playlistEditor.useDefaultUserAgent,
        updateFrequency: playlistEditor.updateFrequency,
        archiveType: 'xtream',
        archiveDuration: playlistEditor.archiveDuration,
        loadEpgFromPlaylist: playlistEditor.loadEpgFromPlaylist,
        useAllProgramGuides: playlistEditor.useAllProgramGuides,
        xtreamUsername: user,
        xtreamPassword: pass,
        xtreamIncludeChannels: playlistEditor.xtreamIncludeChannels,
        xtreamIncludeMovies: playlistEditor.xtreamIncludeMovies,
        xtreamIncludeSeries: playlistEditor.xtreamIncludeSeries,
        xtreamStreamType: playlistEditor.xtreamStreamType,
      };

      const portalConn: XtreamPortalConnection = {
        id: `xtream-portal-${sourceId}`,
        sourceId,
        name: trimmedName,
        baseUrl,
        username: user,
        password: pass,
        updatedAt: now,
      };

      if (existingSource) {
        onUpdateSource(savedSource, parsedChannels, portalConn);
      } else {
        onImportChannels(savedSource, parsedChannels || [], portalConn);
      }

      setPlaylistEditor(null);
      setFeedback({
        type: 'ok',
        msg: existingSource
          ? tr('settings.fb.xtreamUpdated', { name: trimmedName })
          : tr('settings.fb.xtreamAdded', {
              name: trimmedName,
              count: savedSource.channelCount,
            }),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : tr('settings.fb.errPlSave'),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveEpg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epgEditor) return;

    const trimmedName = epgEditor.name.trim();
    if (!trimmedName) {
      setFeedback({ type: 'err', msg: tr('settings.fb.errEpgNameRequired') });
      return;
    }

    const existingEpg = epgEditor.editingEpgId
      ? epgSources.find((s) => s.id === epgEditor.editingEpgId)
      : undefined;

    const trimmedUrl = epgEditor.url.trim();
    const hasNewFile = Boolean(epgEditor.attachedXmlText);
    const isExistingFile = Boolean(existingEpg && (existingEpg.isFileAttached || existingEpg.origin === 'file'));

    if (!hasNewFile && !isExistingFile) {
      if (!isValidPlaylistOrEpgUrl(trimmedUrl)) {
        setFeedback({
          type: 'err',
          msg: tr('settings.fb.errEpgLinkOrFile'),
        });
        return;
      }
      if (trimmedUrl.toLowerCase().startsWith('ftp://')) {
        setFeedback({
          type: 'err',
          msg: tr('settings.fb.errEpgFtp'),
        });
        return;
      }
    }

    setIsBusy(true);
    setFeedback(null);

    try {
      const epgId = existingEpg?.id || `epg-${Date.now()}`;
      const urlChanged = existingEpg ? (existingEpg.url || '') !== trimmedUrl : true;
      const preferredKeys = buildPreferredChannelKeys(channels);

      if (hasNewFile && epgEditor.attachedXmlText) {
        const { programs, channelNames } = parseXmltv(epgEditor.attachedXmlText, preferredKeys);
        if (programs.length === 0) {
          throw new Error(tr('settings.fb.errEpgFileZero'));
        }
        onImportEpg(programs, channelNames, {
          id: epgId,
          name: trimmedName,
          fileName: epgEditor.fileName,
          isFileAttached: true,
          origin: 'file',
          programCount: programs.length,
          status: 'loaded',
          updatedAt: Date.now(),
          enabled: epgEditor.enabled,
          updateFrequency: epgEditor.updateFrequency,
          timeOffsetHours: epgEditor.timeOffsetHours,
        });
      } else if (!isExistingFile && urlChanged && trimmedUrl) {
        if (!isXmlOrGzipEpgPath(trimmedUrl) && trimmedUrl.toLowerCase().endsWith('.m3u')) {
          throw new Error(tr('settings.fb.errEpgUrlBad'));
        }
        const { text } = await fetchTextWithCorsFallback(trimmedUrl);
        const { programs, channelNames } = parseXmltv(text, preferredKeys);
        if (programs.length === 0) {
          throw new Error(tr('settings.fb.errEpgFeedZero'));
        }
        onImportEpg(programs, channelNames, {
          id: epgId,
          name: trimmedName,
          url: trimmedUrl,
          origin: existingEpg?.origin || 'manual_url',
          playlistSourceId: existingEpg?.playlistSourceId,
          playlistSourceName: existingEpg?.playlistSourceName,
          programCount: programs.length,
          status: 'loaded',
          updatedAt: Date.now(),
          enabled: epgEditor.enabled,
          updateFrequency: epgEditor.updateFrequency,
          timeOffsetHours: epgEditor.timeOffsetHours,
        });
      } else if (existingEpg) {
        onUpdateEpgSourceMeta({
          ...existingEpg,
          name: trimmedName,
          enabled: epgEditor.enabled,
          updateFrequency: epgEditor.updateFrequency,
          timeOffsetHours: epgEditor.timeOffsetHours,
          updatedAt: Date.now(),
        });
      }

      setEpgEditor(null);
      setFeedback({
        type: 'ok',
        msg: existingEpg
          ? tr('settings.fb.epgUpdated', { name: trimmedName })
          : tr('settings.fb.epgAdded', { name: trimmedName }),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : tr('settings.fb.errEpgSave'),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmExecute = async () => {
    const action = confirmAction;
    if (!action) return;
    setConfirmAction(null);

    if (action.type === 'update_playlists') {
      setIsBusy(true);
      try {
        const res = await onUpdateAllPlaylists();
        setFeedback({
          type: res.failed > 0 && res.updated === 0 ? 'err' : 'ok',
          msg: tr('settings.fb.updatedPlaylists', {
            updated: res.updated,
            failedPart:
              res.failed > 0
                ? tr('settings.fb.updatedPlaylistsFailed', { failed: res.failed })
                : '',
          }),
        });
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (action.type === 'update_epg') {
      setIsBusy(true);
      try {
        const res = await onUpdateAllEpg();
        setFeedback({
          type: res.failed > 0 && res.updated === 0 ? 'err' : 'ok',
          msg: tr('settings.fb.updatedEpg', {
            updated: res.updated,
            programs: res.programs,
            failedPart:
              res.failed > 0
                ? tr('settings.fb.updatedEpgFailed', { failed: res.failed })
                : '',
          }),
        });
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (action.type === 'remove_playlist') {
      onRemoveSource(action.source.id);
      setPlaylistEditor(null);
      setFeedback({
        type: 'ok',
        msg: tr('settings.fb.removedPlaylist', { name: action.source.name }),
      });
      return;
    }

    if (action.type === 'remove_epg') {
      onRemoveEpgSource(action.epgSource.id);
      setEpgEditor(null);
      setFeedback({
        type: 'ok',
        msg: tr('settings.fb.removedEpg', { name: action.epgSource.name }),
      });
      return;
    }

    if (action.type === 'delete_epg_data') {
      onClearEpgData();
      setFeedback({ type: 'ok', msg: tr('settings.fb.clearedEpgData') });
      return;
    }

    if (action.type === 'delete_most_viewed') {
      onClearMostViewedHistory();
      setFeedback({ type: 'ok', msg: tr('settings.fb.clearedMostViewed') });
      return;
    }

    if (action.type === 'delete_recently_watched') {
      onClearRecentlyWatchedHistory();
      setFeedback({ type: 'ok', msg: tr('settings.fb.clearedRecent') });
      return;
    }

    if (action.type === 'delete_scaling_history') {
      onClearVideoScalingHistory();
      setFeedback({ type: 'ok', msg: tr('settings.fb.clearedScaling') });
      return;
    }

    if (action.type === 'reset_demo') {
      onResetLineup();
      setFeedback({ type: 'ok', msg: tr('settings.fb.restoredDemo') });
      return;
    }

    if (action.type === 'reset_theme') {
      onResetBuiltInTheme(action.skinId);
      setFeedback({
        type: 'ok',
        msg: tr('settings.fb.themeReset', { name: action.name }),
      });
      return;
    }

    if (action.type === 'delete_theme') {
      onDeleteCustomTheme(action.customId);
      setThemeSubView('main');
      setFeedback({
        type: 'ok',
        msg: tr('settings.fb.themeDeleted', { name: action.name }),
      });
    }
  };

  const handleHeaderBack = () => {
    setFeedback(null);
    if (section === 'playlists' && playlistEditor) {
      setPlaylistEditor(null);
      return;
    }
    if (section === 'epg' && epgEditor) {
      setEpgEditor(null);
      return;
    }
    if (section === 'demo' && demoSubView !== 'main') {
      setDemoSubView('main');
      return;
    }
    if (section === 'additional' && additionalSubView !== 'main') {
      setAdditionalSubView('main');
      return;
    }
    if (section === 'theme' && themeSubView !== 'main') {
      setThemeSubView('main');
      return;
    }
    setSection('menu');
  };

  const sectionTitle = (() => {
    if (section === 'menu') return tr('settings.title.menu');
    if (section === 'playlists') {
      if (playlistEditor) {
        return playlistEditor.editingSourceId
          ? tr('settings.title.editPlaylist')
          : playlistEditor.mode === 'xtream'
            ? tr('settings.title.newXtream')
            : tr('settings.title.newM3u');
      }
      return tr('settings.title.playlists');
    }
    if (section === 'epg') {
      if (epgEditor) {
        return epgEditor.editingEpgId
          ? tr('settings.title.editEpg')
          : tr('settings.title.newEpg');
      }
      return tr('settings.title.epg');
    }
    if (section === 'demo') {
      if (demoSubView === 'weather3') return tr('settings.title.weather44');
      if (demoSubView === 'guide_channels') return tr('settings.title.guideChannels');
      return tr('settings.title.demo');
    }
    if (section === 'additional') {
      if (additionalSubView === 'groups_videos') return tr('settings.title.groupsVideos');
      if (additionalSubView === 'fs_info_panel') return tr('settings.add.osdDesign');
      return tr('settings.title.additional');
    }
    if (section === 'deletion') return tr('settings.title.deletion');
    if (section === 'theme') {
      if (themeSubView === 'create') return tr('settings.title.createTheme');
      if (themeSubView === 'edit') return tr('settings.title.editTheme');
      return tr('settings.title.theme');
    }
    return tr('settings.title.language');
  })();

  const activeTransponderVariantId = `${effects.transponderMode}:${effects.transponderTopLogo ? '1' : '0'}`;

  return (
    <section
      aria-label={tr('settings.aria')}
      className={`stb-bevel border-2 overflow-x-clip relative ${
        skin.roundedCards ? 'rounded-2xl' : ''
      } ${skin.glassEffect ? 'skin-glass' : ''} ${
        skin.uiScanlines ? 'skin-ui-scanlines' : ''
      }`}
      style={{
        backgroundColor: skin.panelBg,
        borderColor: skin.border,
      }}
    >
      {/* Settings Header with Left Arrow Back & Section Action (Sticky while scrolling) */}
      <div
        className={`sticky top-0 z-20 px-3 sm:px-4 py-2.5 border-b-2 flex items-center justify-between gap-3 ${
          skin.roundedCards ? 'rounded-t-2xl' : ''
        }`}
        style={{
          backgroundColor: skin.headerBg,
          borderColor: skin.border,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {section !== 'menu' ? (
            <button
              type="button"
              onClick={handleHeaderBack}
              aria-label={tr('common.back')}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <Settings2 className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
          )}

          <div className="min-w-0">
            <h2
              className="font-pixel text-xs sm:text-sm truncate"
              style={{ color: skin.accent }}
            >
              {sectionTitle}
            </h2>
            {section === 'menu' && (
              <p className="font-data text-[11px] truncate" style={{ color: skin.textMuted }}>
                {tr('settings.menuSummary', {
                  playlists: importedPlaylists.length,
                  epgs: epgSources.length,
                  entries: epgCount,
                })}
              </p>
            )}
          </div>
        </div>

        {/* Right + button on Playlists or Program Guide */}
        {section === 'playlists' && !playlistEditor && (
          <button
            type="button"
            onClick={() => setAddPlaylistMenuOpen(true)}
            aria-label={tr('settings.addPlaylistAria')}
            title={tr('settings.addPlaylistAria')}
            className="min-h-[38px] min-w-[38px] px-2.5 border stb-bevel flex items-center justify-center gap-1 font-pixel text-xs cursor-pointer shrink-0"
            style={{
              backgroundColor: skin.accent,
              borderColor: skin.accent,
              color: skin.accentText,
            }}
          >
            <Plus className="w-4 h-4" />
          </button>
        )}

        {section === 'epg' && !epgEditor && (
          <button
            type="button"
            onClick={openNewEpgEditor}
            aria-label={tr('settings.addEpgAria')}
            title={tr('settings.addEpgAria')}
            className="min-h-[38px] min-w-[38px] px-2.5 border stb-bevel flex items-center justify-center gap-1 font-pixel text-xs cursor-pointer shrink-0"
            style={{
              backgroundColor: skin.accent,
              borderColor: skin.accent,
              color: skin.accentText,
            }}
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className="mx-4 mt-4 p-3 border-2 font-data text-xs"
          style={{
            backgroundColor: skin.appBg,
            borderColor: feedback.type === 'ok' ? skin.accent : '#F43F5E',
            color: feedback.type === 'ok' ? skin.accent : '#FDA4AF',
          }}
        >
          {feedback.msg}
        </div>
      )}

      {/* 1. MAIN SETTINGS MENU */}
      {section === 'menu' && (
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {[
            {
              id: 'playlists',
              label: tr('settings.menu.playlists'),
              desc: tr('settings.menu.playlistsDesc', { count: importedPlaylists.length }),
              icon: ListMusic,
              onClick: () => setSection('playlists'),
            },
            {
              id: 'epg',
              label: tr('settings.menu.epg'),
              desc: tr('settings.menu.epgDesc', {
                count: epgSources.length,
                limit: effects.activeEpgLimit,
              }),
              icon: Tv,
              onClick: () => setSection('epg'),
            },
            {
              id: 'update_playlist',
              label: tr('settings.menu.updatePlaylist'),
              desc: isBusy
                ? tr('settings.menu.updatingPlaylists')
                : tr('settings.menu.refreshPlaylists'),
              icon: RefreshCw,
              onClick: () => setConfirmAction({ type: 'update_playlists' }),
            },
            {
              id: 'update_epg',
              label: tr('settings.menu.updateEpg'),
              desc: isBusy
                ? tr('settings.menu.updatingEpg')
                : tr('settings.menu.refreshEpg'),
              icon: Clock,
              onClick: () => setConfirmAction({ type: 'update_epg' }),
            },
            {
              id: 'demo',
              label: tr('settings.menu.demo'),
              desc: showBuiltinDemo
                ? tr('settings.menu.demoDescVisible')
                : tr('settings.menu.demoDescHidden'),
              icon: Sparkles,
              onClick: () => {
                setDemoSubView('main');
                setSection('demo');
              },
            },
            {
              id: 'additional',
              label: tr('settings.menu.additional'),
              desc: tr('settings.menu.additionalDesc'),
              icon: Sliders,
              onClick: () => {
                setAdditionalSubView('main');
                setSection('additional');
              },
            },
            {
              id: 'deletion',
              label: tr('settings.menu.deletion'),
              desc: tr('settings.menu.deletionDesc'),
              icon: Trash2,
              onClick: () => setSection('deletion'),
            },
            {
              id: 'theme',
              label: tr('settings.menu.theme'),
              desc: tr('settings.menu.themeDesc', {
                skin: skin.name,
                mode:
                  themeMode === 'light'
                    ? tr('settings.theme.light')
                    : themeMode === 'dark'
                      ? tr('settings.theme.dark')
                      : tr('settings.theme.system'),
              }),
              icon: Palette,
              onClick: () => {
                setThemeSubView('main');
                setSection('theme');
              },
            },
            {
              id: 'language',
              label: tr('settings.menu.language'),
              desc: translateLanguageOptionLabel(effects.language, lang),
              icon: Globe,
              onClick: () => setSection('language'),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="min-h-[68px] p-3.5 border-2 stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                style={{
                  backgroundColor: skin.cellBg,
                  borderColor: skin.border,
                }}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="w-9 h-9 border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: skin.headerBg,
                      borderColor: skin.border,
                      color: skin.accent,
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="font-pixel text-xs truncate"
                      style={{ color: skin.textPrimary }}
                    >
                      {item.label}
                    </div>
                    <div
                      className="font-data text-[11px] mt-1 line-clamp-1"
                      style={{ color: skin.textMuted }}
                    >
                      {item.desc}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
              </button>
            );
          })}
        </div>
      )}

      {/* 2. PLAYLISTS SECTION */}
      {section === 'playlists' && !playlistEditor && (
        <div className="p-4 space-y-3">
          {importedPlaylists.length === 0 ? (
            <div
              className="p-8 border text-center space-y-3"
              style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
            >
              <p className="font-osd text-2xl" style={{ color: skin.textMuted }}>
                {tr('settings.pl.empty')}
              </p>
              <button
                type="button"
                onClick={() => setAddPlaylistMenuOpen(true)}
                className="min-h-[44px] px-4 font-pixel text-xs stb-bevel inline-flex items-center gap-2 cursor-pointer"
                style={{ backgroundColor: skin.accent, color: skin.accentText }}
              >
                <Plus className="w-4 h-4" />
                <span>{tr('settings.pl.addBtn')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {importedPlaylists.map((src) => {
                const subLocation =
                  src.url ||
                  src.fileName ||
                  tr('playlist.channelsCount', { count: src.channelCount });
                const enabled = src.enabled ?? true;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => openEditPlaylistEditor(src)}
                    className="w-full p-3.5 border-2 stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
                    style={{
                      backgroundColor: skin.cellBg,
                      borderColor: skin.border,
                      opacity: enabled ? 1 : 0.65,
                    }}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-pixel text-xs truncate"
                          style={{ color: skin.accent }}
                        >
                          {src.name}
                        </span>
                        <span
                          className="font-data text-[10px] px-1.5 py-0.5 border shrink-0"
                          style={{
                            borderColor: skin.border,
                            backgroundColor: skin.appBg,
                            color: enabled ? skin.textPrimary : skin.textMuted,
                          }}
                        >
                          {src.type === 'xtream' ? 'XTREAM' : 'M3U'} ·{' '}
                          {enabled ? tr('common.enabled') : tr('common.disabled')}
                        </span>
                      </div>
                      <div
                        className="font-data text-xs truncate"
                        style={{ color: skin.textPrimary }}
                      >
                        {subLocation}
                      </div>
                      <div
                        className="font-data text-[11px]"
                        style={{ color: skin.textMuted }}
                      >
                        {tr('common.updatedPrefix', {
                          ts: formatLocalizedTimestamp(src.updatedAt, lang),
                        })}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2B. PLAYLIST EDITOR (M3U / XTREAM CODES) */}
      {section === 'playlists' && playlistEditor && (
        <form onSubmit={handleSavePlaylist} className="p-4 space-y-3.5 max-w-2xl">
          <div>
            <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
              {tr('settings.pl.nameLabel')}
            </label>
            <input
              type="text"
              value={playlistEditor.name}
              onChange={(e) =>
                setPlaylistEditor({ ...playlistEditor, name: e.target.value })
              }
              placeholder={tr('settings.pl.namePlaceholder')}
              className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
              style={{
                backgroundColor: skin.appBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            />
          </div>

          {playlistEditor.mode === 'm3u' ? (
            <>
              {playlistEditor.isFileAttached ? (
                <div
                  className="p-3 border space-y-1"
                  style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
                >
                  <div className="font-data text-[11px]" style={{ color: skin.textMuted }}>
                    {tr('settings.pl.attachedLabel')}
                  </div>
                  <div className="font-data text-xs font-semibold" style={{ color: skin.accent }}>
                    {playlistEditor.fileName || tr('settings.pl.attachedDefault')}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div>
                    <label
                      className="block font-data text-xs mb-1"
                      style={{ color: skin.textMuted }}
                    >
                      {tr('settings.pl.linkLabel')}
                    </label>
                    <input
                      type="text"
                      value={playlistEditor.url}
                      onChange={(e) =>
                        setPlaylistEditor({ ...playlistEditor, url: e.target.value })
                      }
                      placeholder="https://example.com/playlist.m3u"
                      className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    />
                  </div>

                  {!playlistEditor.editingSourceId && (
                    <label
                      className="min-h-[44px] px-3.5 border stb-bevel inline-flex items-center gap-2 font-data text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: skin.headerBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <FileUp className="w-4 h-4" style={{ color: skin.accent }} />
                      <span>{tr('settings.pl.attachM3uBtn')}</span>
                      <input
                        type="file"
                        accept=".m3u,.m3u8,.txt"
                        onChange={handleAttachPlaylistFile}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                  {tr('settings.pl.serverLabel')}
                </label>
                <input
                  type="text"
                  value={playlistEditor.url}
                  onChange={(e) =>
                    setPlaylistEditor({ ...playlistEditor, url: e.target.value })
                  }
                  placeholder="http://portal.example.com:8080"
                  className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
                  style={{
                    backgroundColor: skin.appBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                    {tr('settings.pl.username')}
                  </label>
                  <input
                    type="text"
                    value={playlistEditor.xtreamUsername}
                    onChange={(e) =>
                      setPlaylistEditor({
                        ...playlistEditor,
                        xtreamUsername: e.target.value,
                      })
                    }
                    placeholder={tr('settings.pl.username')}
                    className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  />
                </div>

                <div>
                  <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                    {tr('settings.pl.password')}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showXtreamPass ? 'text' : 'password'}
                      value={playlistEditor.xtreamPassword}
                      onChange={(e) =>
                        setPlaylistEditor({
                          ...playlistEditor,
                          xtreamPassword: e.target.value,
                        })
                      }
                      placeholder={tr('settings.pl.password')}
                      className="w-full min-h-[44px] pl-3 pr-11 font-data text-xs border focus:outline-none"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowXtreamPass((v) => !v)}
                      aria-label={
                        showXtreamPass
                          ? tr('settings.pl.hidePassword')
                          : tr('settings.pl.showPassword')
                      }
                      className="absolute right-0 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                      style={{ color: skin.textMuted }}
                    >
                      {showXtreamPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Common Checkboxes & Toggles */}
          <label
            className="min-h-[44px] px-3.5 py-2 border flex items-center gap-2.5 font-data text-xs cursor-pointer"
            style={{
              backgroundColor: skin.cellBg,
              borderColor: skin.border,
              color: skin.textPrimary,
            }}
          >
            <input
              type="checkbox"
              checked={playlistEditor.useDefaultUserAgent}
              onChange={(e) =>
                setPlaylistEditor({
                  ...playlistEditor,
                  useDefaultUserAgent: e.target.checked,
                })
              }
              className="w-4 h-4 accent-amber-400 cursor-pointer"
            />
            <span>{tr('settings.pl.useDefaultUa')}</span>
          </label>

          <ToggleRow
            label={tr('settings.pl.enablePlaylist')}
            checked={playlistEditor.enabled}
            onChange={(next) => setPlaylistEditor({ ...playlistEditor, enabled: next })}
            skin={skin}
            language={lang}
          />

          <BreakdownButton
            label={tr('settings.pl.updateFreq')}
            valueLabel={translatePlaylistUpdateFreq(playlistEditor.updateFrequency, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.pl.updateFreq'),
                currentValue: playlistEditor.updateFrequency,
                options: PLAYLIST_UPDATE_FREQUENCY_OPTIONS.map((o) => ({
                  value: o.id,
                  label: translatePlaylistUpdateFreq(o.id, lang),
                })),
                onSelect: (val) =>
                  setPlaylistEditor((prev) =>
                    prev ? { ...prev, updateFrequency: val as PlaylistUpdateFrequency } : prev
                  ),
              })
            }
            skin={skin}
          />

          {playlistEditor.mode === 'xtream' ? (
            <>
              <ToggleRow
                label={tr('settings.pl.includeChannels')}
                checked={playlistEditor.xtreamIncludeChannels}
                onChange={(next) =>
                  setPlaylistEditor({ ...playlistEditor, xtreamIncludeChannels: next })
                }
                skin={skin}
                language={lang}
              />
              <ToggleRow
                label={tr('settings.pl.includeMovies')}
                checked={playlistEditor.xtreamIncludeMovies}
                onChange={(next) =>
                  setPlaylistEditor({ ...playlistEditor, xtreamIncludeMovies: next })
                }
                skin={skin}
                language={lang}
              />
              <ToggleRow
                label={tr('settings.pl.includeSeries')}
                checked={playlistEditor.xtreamIncludeSeries}
                onChange={(next) =>
                  setPlaylistEditor({ ...playlistEditor, xtreamIncludeSeries: next })
                }
                skin={skin}
                language={lang}
              />
              <BreakdownButton
                label={tr('settings.pl.streamType')}
                valueLabel={
                  playlistEditor.xtreamStreamType === 'ts'
                    ? 'MPEG-TS (.ts)'
                    : 'HLS (.m3u8)'
                }
                onClick={() =>
                  setBreakdownModal({
                    title: tr('settings.pl.streamType'),
                    currentValue: playlistEditor.xtreamStreamType,
                    options: [
                      { value: 'ts', label: 'MPEG-TS (.ts)' },
                      { value: 'm3u8', label: 'HLS (.m3u8)' },
                    ],
                    onSelect: (val) =>
                      setPlaylistEditor((prev) =>
                        prev ? { ...prev, xtreamStreamType: val as 'ts' | 'm3u8' } : prev
                      ),
                  })
                }
                skin={skin}
              />
            </>
          ) : (
            <BreakdownButton
              label={tr('settings.pl.archiveType')}
              valueLabel={translateArchiveType(playlistEditor.archiveType, lang)}
              onClick={() =>
                setBreakdownModal({
                  title: tr('settings.pl.archiveType'),
                  currentValue: playlistEditor.archiveType,
                  options: ARCHIVE_TYPE_OPTIONS.map((o) => ({
                    value: o.id,
                    label: translateArchiveType(o.id, lang),
                  })),
                  onSelect: (val) =>
                    setPlaylistEditor((prev) =>
                      prev ? { ...prev, archiveType: val as ArchiveType } : prev
                    ),
                })
              }
              skin={skin}
            />
          )}

          <BreakdownButton
            label={tr('settings.pl.archiveDuration')}
            valueLabel={translateArchiveDuration(playlistEditor.archiveDuration, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.pl.archiveDuration'),
                currentValue: playlistEditor.archiveDuration,
                options: ARCHIVE_DURATION_OPTIONS.map((o) => ({
                  value: o.id,
                  label: translateArchiveDuration(o.id, lang),
                })),
                onSelect: (val) =>
                  setPlaylistEditor((prev) =>
                    prev ? { ...prev, archiveDuration: val as ArchiveDuration } : prev
                  ),
              })
            }
            skin={skin}
          />

          <ToggleRow
            label={tr('settings.pl.loadEpgFromPlaylist')}
            checked={playlistEditor.loadEpgFromPlaylist}
            onChange={(next) =>
              setPlaylistEditor({ ...playlistEditor, loadEpgFromPlaylist: next })
            }
            skin={skin}
            language={lang}
          />

          <ToggleRow
            label={tr('settings.pl.useAllGuides')}
            checked={playlistEditor.useAllProgramGuides}
            onChange={(next) =>
              setPlaylistEditor({ ...playlistEditor, useAllProgramGuides: next })
            }
            skin={skin}
            language={lang}
          />

          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isBusy}
              className="min-h-[44px] px-5 font-pixel text-xs stb-bevel cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: skin.accent, color: skin.accentText }}
            >
              {isBusy
                ? tr('settings.pl.saving')
                : playlistEditor.editingSourceId
                  ? tr('settings.pl.saveBtn')
                  : tr('settings.pl.addSubmitBtn')}
            </button>

            {playlistEditor.editingSourceId && (
              <button
                type="button"
                onClick={() => {
                  const target = sources.find(
                    (s) => s.id === playlistEditor.editingSourceId
                  );
                  if (target) {
                    setConfirmAction({ type: 'remove_playlist', source: target });
                  }
                }}
                className="min-h-[44px] px-4 border stb-bevel font-data text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: '#F43F5E',
                  color: '#FDA4AF',
                }}
              >
                <Trash2 className="w-4 h-4" />
                <span>{tr('settings.pl.removeBtn')}</span>
              </button>
            )}
          </div>
        </form>
      )}

      {/* 3. PROGRAM GUIDE (EPG) SECTION */}
      {section === 'epg' && !epgEditor && (
        <div className="p-4 space-y-4">
          {/* Active EPG Limit (0 to 20, default 2) */}
          <div
            className="p-3.5 border space-y-2.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.epg.activeLimit')}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={effects.activeEpgLimit <= 0}
                  onClick={() =>
                    onUpdateEffects({
                      activeEpgLimit: Math.max(0, effects.activeEpgLimit - 1),
                    })
                  }
                  aria-label="Decrease active EPG limit"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center border stb-bevel cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: skin.panelBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span
                  className="min-h-[36px] min-w-[44px] px-2.5 flex items-center justify-center border font-pixel text-xs tabular-nums"
                  style={{
                    backgroundColor: skin.accent,
                    borderColor: skin.accent,
                    color: skin.accentText,
                  }}
                >
                  {effects.activeEpgLimit}
                </span>
                <button
                  type="button"
                  disabled={effects.activeEpgLimit >= MAX_ACTIVE_EPG_LIMIT}
                  onClick={() =>
                    onUpdateEffects({
                      activeEpgLimit: Math.min(
                        MAX_ACTIVE_EPG_LIMIT,
                        effects.activeEpgLimit + 1
                      ),
                    })
                  }
                  aria-label="Increase active EPG limit"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center border stb-bevel cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: skin.panelBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span
                className="font-data text-[10px] tabular-nums shrink-0"
                style={{ color: skin.textMuted }}
              >
                0
              </span>
              <input
                type="range"
                min={0}
                max={MAX_ACTIVE_EPG_LIMIT}
                step={1}
                value={effects.activeEpgLimit}
                onChange={(e) =>
                  onUpdateEffects({ activeEpgLimit: Number(e.target.value) })
                }
                aria-label={tr('settings.epg.activeLimit')}
                className="w-full h-2 cursor-pointer"
                style={{ accentColor: skin.accent }}
              />
              <span
                className="font-data text-[10px] tabular-nums shrink-0"
                style={{ color: skin.textMuted }}
              >
                {MAX_ACTIVE_EPG_LIMIT}
              </span>
            </div>
            <p className="font-data text-[11px] leading-snug" style={{ color: skin.textMuted }}>
              {tr('settings.epg.limitHint')}
            </p>
          </div>

          {epgSources.length === 0 ? (
            <div
              className="p-8 border text-center space-y-3"
              style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
            >
              <p className="font-osd text-2xl" style={{ color: skin.textMuted }}>
                {tr('settings.epg.empty')}
              </p>
              <button
                type="button"
                onClick={openNewEpgEditor}
                className="min-h-[44px] px-4 font-pixel text-xs stb-bevel inline-flex items-center gap-2 cursor-pointer"
                style={{ backgroundColor: skin.accent, color: skin.accentText }}
              >
                <Plus className="w-4 h-4" />
                <span>{tr('settings.epg.addBtn')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {epgSources.map((epg) => {
                const subLocation = epg.url || epg.fileName || epg.name;
                const enabled = epg.enabled ?? true;
                return (
                  <button
                    key={epg.id}
                    type="button"
                    onClick={() => openEditEpgEditor(epg)}
                    className="w-full p-3.5 border-2 stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
                    style={{
                      backgroundColor: skin.cellBg,
                      borderColor: skin.border,
                      opacity: enabled ? 1 : 0.65,
                    }}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-pixel text-xs truncate"
                          style={{ color: skin.accent }}
                        >
                          {epg.name}
                        </span>
                        <span
                          className="font-data text-[10px] px-1.5 py-0.5 border shrink-0"
                          style={{
                            borderColor: epg.status === 'error' ? '#F43F5E' : skin.border,
                            backgroundColor: skin.appBg,
                            color: epg.status === 'error' ? '#FDA4AF' : skin.textMuted,
                          }}
                        >
                          {enabled
                            ? tr('common.entriesCount', { count: epg.programCount })
                            : tr('common.disabled')}
                        </span>
                      </div>
                      <div
                        className="font-data text-xs truncate"
                        style={{ color: skin.textPrimary }}
                      >
                        {subLocation}
                      </div>
                      <div
                        className="font-data text-[11px]"
                        style={{ color: skin.textMuted }}
                      >
                        {tr('common.updatedPrefix', {
                          ts: formatLocalizedTimestamp(epg.updatedAt, lang),
                        })}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3B. EPG EDITOR */}
      {section === 'epg' && epgEditor && (
        <form onSubmit={handleSaveEpg} className="p-4 space-y-3.5 max-w-2xl">
          <div>
            <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
              {tr('settings.epg.nameLabel')}
            </label>
            <input
              type="text"
              value={epgEditor.name}
              onChange={(e) => setEpgEditor({ ...epgEditor, name: e.target.value })}
              placeholder={tr('settings.epg.namePlaceholder')}
              className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
              style={{
                backgroundColor: skin.appBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            />
          </div>

          {epgEditor.isFileAttached ? (
            <div
              className="p-3 border space-y-1"
              style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
            >
              <div className="font-data text-[11px]" style={{ color: skin.textMuted }}>
                {tr('settings.epg.attachedLabel')}
              </div>
              <div className="font-data text-xs font-semibold" style={{ color: skin.accent }}>
                {epgEditor.fileName || epgEditor.name}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div>
                <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                  {tr('settings.epg.linkLabel')}
                </label>
                <input
                  type="text"
                  value={epgEditor.url}
                  onChange={(e) => setEpgEditor({ ...epgEditor, url: e.target.value })}
                  placeholder="https://example.com/guide.xml.gz"
                  className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
                  style={{
                    backgroundColor: skin.appBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                />
              </div>

              {!epgEditor.editingEpgId && (
                <label
                  className="min-h-[44px] px-3.5 border stb-bevel inline-flex items-center gap-2 font-data text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: skin.headerBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <FileUp className="w-4 h-4" style={{ color: skin.accent }} />
                  <span>{tr('settings.epg.attachXmlBtn')}</span>
                  <input
                    type="file"
                    accept=".xml,.xml.gz,.gz"
                    onChange={handleAttachEpgFile}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          )}

          <ToggleRow
            label={tr('settings.epg.enableEpg')}
            checked={epgEditor.enabled}
            onChange={(next) => setEpgEditor({ ...epgEditor, enabled: next })}
            skin={skin}
            language={lang}
          />

          <BreakdownButton
            label={tr('settings.pl.updateFreq')}
            valueLabel={translateEpgUpdateFreq(epgEditor.updateFrequency, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.pl.updateFreq'),
                currentValue: epgEditor.updateFrequency,
                options: EPG_UPDATE_FREQUENCY_OPTIONS.map((o) => ({
                  value: o.id,
                  label: translateEpgUpdateFreq(o.id, lang),
                })),
                onSelect: (val) =>
                  setEpgEditor((prev) =>
                    prev ? { ...prev, updateFrequency: val as EpgUpdateFrequency } : prev
                  ),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.epg.timeOffset')}
            valueLabel={
              epgEditor.timeOffsetHours === 0
                ? tr('settings.epg.offsetZero')
                : tr(
                    Math.abs(epgEditor.timeOffsetHours) === 1
                      ? 'settings.epg.offsetSingular'
                      : 'settings.epg.offsetPlural',
                    {
                      sign: epgEditor.timeOffsetHours > 0 ? '+' : '',
                      hours: epgEditor.timeOffsetHours,
                    }
                  )
            }
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.epg.timeOffset'),
                currentValue: String(epgEditor.timeOffsetHours),
                options: Array.from({ length: 25 }, (_, i) => i - 12).map((h) => ({
                  value: String(h),
                  label:
                    h === 0
                      ? tr('settings.epg.offsetZero')
                      : tr(
                          Math.abs(h) === 1
                            ? 'settings.epg.offsetSingular'
                            : 'settings.epg.offsetPlural',
                          {
                            sign: h > 0 ? '+' : '',
                            hours: h,
                          }
                        ),
                })),
                onSelect: (val) =>
                  setEpgEditor((prev) =>
                    prev ? { ...prev, timeOffsetHours: Number(val) } : prev
                  ),
              })
            }
            skin={skin}
          />

          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isBusy}
              className="min-h-[44px] px-5 font-pixel text-xs stb-bevel cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: skin.accent, color: skin.accentText }}
            >
              {isBusy
                ? tr('settings.pl.saving')
                : epgEditor.editingEpgId
                  ? tr('settings.epg.saveBtn')
                  : tr('settings.epg.addSubmitBtn')}
            </button>

            {epgEditor.editingEpgId && (
              <button
                type="button"
                onClick={() => {
                  const target = epgSources.find(
                    (s) => s.id === epgEditor.editingEpgId
                  );
                  if (target) {
                    setConfirmAction({ type: 'remove_epg', epgSource: target });
                  }
                }}
                className="min-h-[44px] px-4 border stb-bevel font-data text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: '#F43F5E',
                  color: '#FDA4AF',
                }}
              >
                <Trash2 className="w-4 h-4" />
                <span>{tr('settings.epg.removeBtn')}</span>
              </button>
            )}
          </div>
        </form>
      )}

      {/* 4. DEMO PLAYLIST SETTINGS */}
      {section === 'demo' && demoSubView === 'main' && (
        <div className="p-4 space-y-4 max-w-2xl">
          <div
            className="p-3.5 border space-y-1"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div className="font-pixel text-xs" style={{ color: skin.accent }}>
              {tr('settings.demo.cardTitle')}
            </div>
            <p className="font-data text-xs" style={{ color: skin.textMuted }}>
              {tr('settings.demo.cardDesc')}
            </p>
          </div>

          <BreakdownButton
            label={tr('settings.demo.weather44Label')}
            valueLabel={`${
              effects.weather3.useWeatherStar4000Plus
                ? 'WeatherStar 4000+'
                : tr('settings.demo.builtIn')
            } · °${effects.weather3.temperatureUnit} · ${
              effects.weather3.timeFormat === '24h'
                ? tr('settings.w44.time24h')
                : tr('settings.w44.time12h')
            }`}
            onClick={() => setDemoSubView('weather3')}
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.demo.guideChannelsLabel')}
            valueLabel={translateScrollSpeed(effects.guideScrollSpeed, lang)}
            onClick={() => setDemoSubView('guide_channels')}
            skin={skin}
          />

          <ToggleRow
            label={tr('settings.demo.hideLabel')}
            description={tr('settings.demo.hideDesc')}
            checked={!showBuiltinDemo}
            onChange={() => onToggleBuiltinDemo()}
            skin={skin}
            language={lang}
          />

          <button
            type="button"
            onClick={() => setConfirmAction({ type: 'reset_demo' })}
            className="min-h-[44px] px-4 border stb-bevel font-data text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.border,
              color: skin.textPrimary,
            }}
          >
            <RotateCcw className="w-4 h-4" style={{ color: skin.accent }} />
            <span>{tr('settings.demo.restoreBtn')}</span>
          </button>
        </div>
      )}

      {section === 'demo' && demoSubView === 'weather3' && (
        <div className="p-4 space-y-3 max-w-2xl">
          <ToggleRow
            label={tr('settings.w44.ws4000Label')}
            description={tr('settings.w44.ws4000Desc')}
            checked={effects.weather3.useWeatherStar4000Plus}
            onChange={(val) =>
              onUpdateEffects({
                weather3: { ...effects.weather3, useWeatherStar4000Plus: val },
              })
            }
            skin={skin}
            language={lang}
          />

          <ToggleRow
            label={tr('settings.w44.gpsLabel')}
            description={tr('settings.w44.gpsDesc')}
            checked={effects.weather3.useMyLocation}
            onChange={(val) => {
              setWeatherLocStatus(null);
              onUpdateEffects({
                weather3: { ...effects.weather3, useMyLocation: val },
              });
              if (val) {
                detectGpsWeatherLocation({ forceFresh: true })
                  .then((loc) => {
                    saveWeatherLocation(loc);
                    setSavedWeatherLoc(loc);
                    const locationLabel = `${loc.name}${loc.region ? ` (${loc.region})` : ''}`;
                    setFeedback({
                      type: 'ok',
                      msg: tr('settings.w44.msgDetected', { location: locationLabel }),
                    });
                  })
                  .catch((err) => {
                    setFeedback({
                      type: 'err',
                      msg:
                        err instanceof Error && resolveAppLanguage(lang) === 'en'
                          ? err.message
                          : tr('settings.w44.errGpsFallback'),
                    });
                  });
              }
            }}
            skin={skin}
            language={lang}
          />

          {!effects.weather3.useMyLocation && (
            <form
              onSubmit={handleSaveManualWeatherLocation}
              className="p-3.5 border space-y-2.5"
              style={{
                backgroundColor: skin.cellAltBg,
                borderColor: skin.border,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="weather3-manual-location"
                  className="font-data text-sm font-semibold"
                  style={{ color: skin.textPrimary }}
                >
                  {tr('settings.w44.cityZipLabel')}
                </label>
                <span
                  className="font-data text-xs"
                  style={{ color: skin.textMuted }}
                >
                  {tr('settings.w44.savedPrefix', {
                    location: `${savedWeatherLoc.name}${
                      savedWeatherLoc.region ? ` (${savedWeatherLoc.region})` : ''
                    }`,
                  })}
                </span>
              </div>

              <input
                id="weather3-manual-location"
                type="text"
                value={weatherLocInput}
                onChange={(e) => {
                  setWeatherLocInput(e.target.value);
                  if (weatherLocStatus) setWeatherLocStatus(null);
                }}
                placeholder={tr('settings.w44.cityZipPlaceholder')}
                className="w-full min-h-[44px] px-3 border font-data text-sm focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              />

              <button
                type="submit"
                disabled={isSavingWeatherLoc}
                className="w-full min-h-[44px] px-4 border stb-bevel font-pixel text-xs flex items-center justify-center cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: skin.accent,
                  borderColor: skin.accent,
                  color: skin.accentText,
                }}
              >
                {isSavingWeatherLoc ? tr('settings.w44.savingBtn') : tr('settings.w44.saveBtn')}
              </button>

              {weatherLocStatus && (
                <div
                  role="status"
                  className="px-3 py-2 border font-data text-xs"
                  style={{
                    backgroundColor: skin.appBg,
                    borderColor:
                      weatherLocStatus.type === 'ok' ? skin.accent : '#F43F5E',
                    color:
                      weatherLocStatus.type === 'ok' ? skin.accent : '#FDA4AF',
                  }}
                >
                  {weatherLocStatus.msg}
                </div>
              )}
            </form>
          )}

          <ToggleRow
            label={tr('settings.w44.alertsLabel')}
            description={tr('settings.w44.alertsDesc')}
            checked={effects.weather3.severeWeatherAlerts}
            onChange={(val) =>
              onUpdateEffects({
                weather3: { ...effects.weather3, severeWeatherAlerts: val },
              })
            }
            skin={skin}
            language={lang}
          />

          <BreakdownButton
            label={tr('settings.w44.tempUnits')}
            valueLabel={
              effects.weather3.temperatureUnit === 'F'
                ? tr('settings.w44.fahrenheit')
                : tr('settings.w44.celsius')
            }
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.w44.tempUnits'),
                currentValue: effects.weather3.temperatureUnit,
                options: [
                  { value: 'F', label: tr('settings.w44.fahrenheit') },
                  { value: 'C', label: tr('settings.w44.celsius') },
                ],
                onSelect: (val) =>
                  onUpdateEffects({
                    weather3: {
                      ...effects.weather3,
                      temperatureUnit: val === 'F' ? 'F' : 'C',
                    },
                  }),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.w44.timeFormat')}
            valueLabel={
              effects.weather3.timeFormat === '24h'
                ? tr('settings.w44.time24h')
                : tr('settings.w44.time12h')
            }
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.w44.timeFormat'),
                currentValue: effects.weather3.timeFormat,
                options: [
                  { value: '12h', label: tr('settings.w44.time12h') },
                  { value: '24h', label: tr('settings.w44.time24h') },
                ],
                onSelect: (val) =>
                  onUpdateEffects({
                    weather3: {
                      ...effects.weather3,
                      timeFormat: val === '24h' ? '24h' : '12h',
                    },
                  }),
              })
            }
            skin={skin}
          />
        </div>
      )}

      {section === 'demo' && demoSubView === 'guide_channels' && (() => {
        const importedSources = sources.filter(
          (src) => src.type !== 'builtin' && src.enabled !== false
        );
        const guidePlaylistOptions = [
          { value: 'all', label: tr('settings.gc.allActivePlaylists') },
          { value: 'builtin-sat', label: tr('settings.gc.demoPlaylist') },
          ...importedSources.map((src) => ({
            value: src.id,
            label: src.name,
          })),
        ];
        const currentGuidePlaylistLabel =
          guidePlaylistOptions.find((opt) => opt.value === effects.guidePlaylistId)
            ?.label ?? tr('settings.gc.allActivePlaylists');

        return (
          <div className="p-4 space-y-3 max-w-2xl">
            <div
              className="p-3.5 border space-y-1"
              style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
            >
              <div className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.gc.cardTitle')}
              </div>
              <p className="font-data text-xs" style={{ color: skin.textMuted }}>
                {tr('settings.gc.cardDesc')}
              </p>
            </div>

            <BreakdownButton
              label={tr('settings.gc.playlistLabel')}
              valueLabel={currentGuidePlaylistLabel}
              onClick={() =>
                setBreakdownModal({
                  title: tr('settings.gc.playlistLabel'),
                  currentValue:
                    guidePlaylistOptions.some(
                      (opt) => opt.value === effects.guidePlaylistId
                    )
                      ? effects.guidePlaylistId
                      : 'all',
                  options: guidePlaylistOptions,
                  onSelect: (val) =>
                    onUpdateEffects({ guidePlaylistId: val || 'all' }),
                })
              }
              skin={skin}
            />

            <BreakdownButton
              label={tr('settings.gc.scrollSpeedLabel')}
              valueLabel={translateScrollSpeed(effects.guideScrollSpeed, lang)}
              onClick={() =>
                setBreakdownModal({
                  title: tr('settings.gc.scrollSpeedLabel'),
                  currentValue: String(effects.guideScrollSpeed),
                  options: GUIDE_SCROLL_SPEED_OPTIONS.map((opt) => ({
                    value: String(opt.id),
                    label: translateScrollSpeed(opt.id, lang),
                  })),
                  onSelect: (val) => {
                    const parsed = Number(val);
                    const safeSpeed: GuideScrollSpeed =
                      Number.isInteger(parsed) && parsed >= 0 && parsed <= 7
                        ? (parsed as GuideScrollSpeed)
                        : 3;
                    onUpdateEffects({ guideScrollSpeed: safeSpeed });
                  },
                })
              }
              skin={skin}
            />

            <ToggleRow
              label={tr('settings.gc.epgJrPrevueLabel')}
              description={tr('settings.gc.epgJrPrevueDesc')}
              checked={effects.epgJrPrevueStyle}
              onChange={(val) => onUpdateEffects({ epgJrPrevueStyle: val })}
              skin={skin}
              language={lang}
            />
          </div>
        );
      })()}

      {/* 5. ADDITIONAL SETTINGS */}
      {section === 'additional' && additionalSubView === 'main' && (
        <div className="p-4 space-y-3 max-w-3xl">
          <BreakdownButton
            label={tr('settings.add.transponderDesign')}
            valueLabel={translateTransponderVariantLabel(
              effects.transponderMode,
              effects.transponderTopLogo,
              lang
            )}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.transponderDesign'),
                currentValue: activeTransponderVariantId,
                options: TRANSPONDER_DESIGN_VARIANTS.map((v) => ({
                  value: v.id,
                  label: translateTransponderVariantLabel(v.mode, v.withLogo, lang),
                })),
                onSelect: (val) => {
                  const found = TRANSPONDER_DESIGN_VARIANTS.find((v) => v.id === val);
                  if (found) {
                    onUpdateEffects({
                      transponderMode: found.mode,
                      transponderTopLogo: found.withLogo,
                    });
                  }
                },
              })
            }
            skin={skin}
          />

          <ToggleRow
            label={tr('settings.add.restartStream')}
            description={tr('settings.add.restartStreamDesc')}
            checked={effects.restartVideoStream}
            onChange={(next) => onUpdateEffects({ restartVideoStream: next })}
            skin={skin}
            language={lang}
          />

          <ToggleRow
            label={tr('settings.add.landscape')}
            description={tr('settings.add.landscapeDesc')}
            checked={effects.forceLandscapeFullscreen}
            onChange={(next) => onUpdateEffects({ forceLandscapeFullscreen: next })}
            skin={skin}
            language={lang}
          />

          <BreakdownButton
            label={tr('settings.add.groupsVideos')}
            valueLabel={tr('settings.add.configureCategories')}
            onClick={() => setAdditionalSubView('groups_videos')}
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.add.videoBinding')}
            valueLabel={translateVideoBinding(effects.videoBinding, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.videoBinding'),
                currentValue: effects.videoBinding,
                options: VIDEO_BINDING_OPTIONS.map((v) => ({
                  value: v.id,
                  label: translateVideoBinding(v.id, lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({
                    videoBinding: val as VhsEffectsConfig['videoBinding'],
                  }),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.add.scalingFullscreen')}
            valueLabel={translateAspectOption(effects.fullscreenAspectRatio, 'label', lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.scalingFullscreenModal'),
                currentValue: effects.fullscreenAspectRatio,
                options: ASPECT_RATIO_MODES.map((m) => ({
                  value: m.id,
                  label: translateAspectOption(m.id, 'shortLabel', lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({
                    fullscreenAspectRatio: val as AspectRatioMode,
                  }),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.add.scalingWindow')}
            valueLabel={translateAspectOption(effects.windowAspectRatio, 'label', lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.scalingWindowModal'),
                currentValue: effects.windowAspectRatio,
                options: ASPECT_RATIO_MODES.map((m) => ({
                  value: m.id,
                  label: translateAspectOption(m.id, 'shortLabel', lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({
                    windowAspectRatio: val as AspectRatioMode,
                    aspectRatio: val as AspectRatioMode,
                  }),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.add.decoder')}
            valueLabel={translateDecoderOption(effects.decoderMode, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.decoder'),
                currentValue: effects.decoderMode,
                options: DECODER_OPTIONS.map((d) => ({
                  value: d.id,
                  label: translateDecoderOption(d.id, lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({
                    decoderMode: val as VhsEffectsConfig['decoderMode'],
                  }),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.add.osdDesign')}
            valueLabel={`${translateOsdStyleOption(effects.osdStyle, lang)} · ${effects.osdDisplayDuration ?? 5}s`}
            onClick={() => setAdditionalSubView('fs_info_panel')}
            skin={skin}
          />

          <div
            className="p-3 border space-y-2.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <ToggleRow
              label={tr('settings.add.fsClock')}
              description={tr('settings.add.fsClockDesc')}
              checked={effects.showFullscreenClock}
              onChange={(next) => onUpdateEffects({ showFullscreenClock: next })}
              skin={skin}
              language={lang}
            />
            {effects.showFullscreenClock && (
              <BreakdownButton
                label={tr('settings.add.fsClockPos')}
                valueLabel={translateClockPosition(effects.fullscreenClockPosition, lang)}
                onClick={() =>
                  setBreakdownModal({
                    title: tr('settings.add.fsClockPos'),
                    currentValue: effects.fullscreenClockPosition,
                    options: CLOCK_POSITION_OPTIONS.map((c) => ({
                      value: c.id,
                      label: translateClockPosition(c.id, lang),
                    })),
                    onSelect: (val) =>
                      onUpdateEffects({
                        fullscreenClockPosition:
                          val as VhsEffectsConfig['fullscreenClockPosition'],
                      }),
                  })
                }
                skin={skin}
              />
            )}
          </div>

          <BreakdownButton
            label={tr('settings.add.textSize')}
            valueLabel={translateScaleTier(effects.textSize, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.textSize'),
                currentValue: effects.textSize,
                options: SCALE_TIER_OPTIONS.map((s) => ({
                  value: s.id,
                  label: translateScaleTier(s.id, lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({ textSize: val as VhsEffectsConfig['textSize'] }),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.add.screenScale')}
            valueLabel={translateScaleTier(effects.screenScale, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.screenScale'),
                currentValue: effects.screenScale,
                options: SCALE_TIER_OPTIONS.map((s) => ({
                  value: s.id,
                  label: translateScaleTier(s.id, lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({ screenScale: val as VhsEffectsConfig['screenScale'] }),
              })
            }
            skin={skin}
          />

          <BreakdownButton
            label={tr('settings.add.epgDisplayAndDetail')}
            valueLabel={`${translateEpgChannelMode(
              effects.epgChannelMode,
              'label',
              lang
            )} · ${
              effects.epgDetailed
                ? tr('settings.add.detailedLabel')
                : tr('settings.add.compactLabel')
            }`}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.epgDisplayModal'),
                currentValue: effects.epgChannelMode,
                options: EPG_CHANNEL_MODES.map((m) => ({
                  value: m.id,
                  label: translateEpgChannelMode(m.id, 'label', lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({
                    epgChannelMode: val as VhsEffectsConfig['epgChannelMode'],
                  }),
              })
            }
            skin={skin}
          />

          <ToggleRow
            label={tr('settings.add.detailedEpg')}
            description={tr('settings.add.detailedEpgDesc')}
            checked={effects.epgDetailed}
            onChange={(next) => onUpdateEffects({ epgDetailed: next })}
            skin={skin}
            language={lang}
          />

          {/* Visual Effects */}
          <div
            className="p-3.5 border space-y-2.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div className="font-pixel text-xs mb-1" style={{ color: skin.accent }}>
              {tr('settings.add.vhsGroupTitle')}
            </div>
            <ToggleRow
              label={tr('settings.add.fxBlur')}
              checked={effects.fxBlur}
              onChange={(next) => onUpdateEffects({ fxBlur: next })}
              skin={skin}
              language={lang}
            />
            <ToggleRow
              label={tr('settings.add.fxNoise')}
              checked={effects.fxNoise}
              onChange={(next) => onUpdateEffects({ fxNoise: next })}
              skin={skin}
              language={lang}
            />
            <ToggleRow
              label={tr('settings.add.fxScanlines')}
              checked={effects.fxScanlines}
              onChange={(next) => onUpdateEffects({ fxScanlines: next })}
              skin={skin}
              language={lang}
            />
            <ToggleRow
              label={tr('settings.add.fxShadowMask')}
              checked={effects.fxShadowMask}
              onChange={(next) => onUpdateEffects({ fxShadowMask: next })}
              skin={skin}
              language={lang}
            />
            <BreakdownButton
              label={tr('settings.add.shadowMaskType')}
              valueLabel={
                effects.shadowMaskType === 'slot_mask'
                  ? tr('settings.add.maskSlot')
                  : effects.shadowMaskType === 'dot_mask'
                    ? tr('settings.add.maskDot')
                    : tr('settings.add.maskAperture')
              }
              onClick={() =>
                setBreakdownModal({
                  title: tr('settings.add.shadowMaskType'),
                  currentValue: effects.shadowMaskType,
                  options: SHADOW_MASK_TYPE_OPTIONS.map((opt) => ({
                    value: opt.id,
                    label:
                      opt.id === 'slot_mask'
                        ? tr('settings.add.maskSlot')
                        : opt.id === 'dot_mask'
                          ? tr('settings.add.maskDot')
                          : tr('settings.add.maskAperture'),
                  })),
                  onSelect: (val) =>
                    onUpdateEffects({
                      shadowMaskType: val as ShadowMaskType,
                    }),
                })
              }
              skin={skin}
            />
            <ToggleRow
              label={tr('settings.add.fxScreenBezel')}
              checked={effects.fxScreenBezel}
              onChange={(next) => onUpdateEffects({ fxScreenBezel: next })}
              skin={skin}
              language={lang}
            />
            <BreakdownButton
              label={tr('settings.add.screenBezelType')}
              valueLabel={
                effects.screenBezelType === 'flat'
                  ? tr('settings.add.bezelFlat')
                  : tr('settings.add.bezelCylindrical')
              }
              onClick={() =>
                setBreakdownModal({
                  title: tr('settings.add.screenBezelType'),
                  currentValue: effects.screenBezelType,
                  options: SCREEN_BEZEL_TYPE_OPTIONS.map((opt) => ({
                    value: opt.id,
                    label:
                      opt.id === 'flat'
                        ? tr('settings.add.bezelFlat')
                        : tr('settings.add.bezelCylindrical'),
                  })),
                  onSelect: (val) =>
                    onUpdateEffects({
                      screenBezelType: val as ScreenBezelType,
                    }),
                })
              }
              skin={skin}
            />

            <div className="pt-1 border-t" style={{ borderColor: skin.border }}>
              <div className="space-y-2.5 pt-2.5">
                <ToggleRow
                  label={tr('settings.add.osdOverlay')}
                  checked={effects.osdOverlay}
                  onChange={(next) => onUpdateEffects({ osdOverlay: next })}
                  skin={skin}
                  language={lang}
                />
                <ToggleRow
                  label={tr('settings.add.osdPinned')}
                  checked={effects.osdPinned}
                  onChange={(next) => onUpdateEffects({ osdPinned: next })}
                  skin={skin}
                  language={lang}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5A. FULLSCREEN INFORMATION PANEL DISPLAY SUBVIEW */}
      {section === 'additional' && additionalSubView === 'fs_info_panel' && (
        <div className="p-4 space-y-3 max-w-2xl">
          <BreakdownButton
            label={tr('settings.add.fsInfoDisplayDesign')}
            valueLabel={translateOsdStyleOption(effects.osdStyle, lang)}
            onClick={() =>
              setBreakdownModal({
                title: tr('settings.add.fsInfoDisplayDesign'),
                currentValue: effects.osdStyle,
                options: OSD_STYLES.map((m) => ({
                  value: m.id,
                  label: translateOsdStyleOption(m.id, lang),
                })),
                onSelect: (val) =>
                  onUpdateEffects({ osdStyle: val as VhsEffectsConfig['osdStyle'] }),
              })
            }
            skin={skin}
          />

          <div
            className="px-3.5 py-3 border space-y-2.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
                  {tr('settings.add.fsInfoDisplayDuration')}
                </div>
                <p className="font-data text-[11px] mt-0.5" style={{ color: skin.textMuted }}>
                  {tr('settings.add.fsInfoDisplayDurationDesc')}
                </p>
              </div>
              <span
                className="font-pixel text-xs px-2 py-1 border shrink-0 tabular-nums"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.accent,
                  color: skin.accent,
                }}
              >
                {effects.osdDisplayDuration ?? 5}s
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateEffects({
                    osdDisplayDuration: Math.max(1, (effects.osdDisplayDuration ?? 5) - 1),
                  })
                }
                disabled={(effects.osdDisplayDuration ?? 5) <= 1}
                className="h-9 w-9 border stb-bevel font-pixel text-sm cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
                aria-label="Decrease duration"
              >
                -
              </button>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={effects.osdDisplayDuration ?? 5}
                onChange={(e) =>
                  onUpdateEffects({ osdDisplayDuration: Number(e.target.value) })
                }
                className="flex-1 cursor-pointer accent-amber-400"
                aria-label={tr('settings.add.fsInfoDisplayDuration')}
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateEffects({
                    osdDisplayDuration: Math.min(10, (effects.osdDisplayDuration ?? 5) + 1),
                  })
                }
                disabled={(effects.osdDisplayDuration ?? 5) >= 10}
                className="h-9 w-9 border stb-bevel font-pixel text-sm cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
                aria-label="Increase duration"
              >
                +
              </button>
            </div>

            <div className="flex items-center justify-between font-data text-[10px]" style={{ color: skin.textMuted }}>
              <span>1s</span>
              <span>5s</span>
              <span>10s</span>
            </div>
          </div>
        </div>
      )}

      {/* 5B. GROUPS AND VIDEOS SUBVIEW */}
      {section === 'additional' && additionalSubView === 'groups_videos' && (
        <div className="p-4 space-y-2.5 max-w-2xl">
          <ToggleRow
            label={tr('settings.grp.showFavTop')}
            checked={effects.groupsVideos.showFavoritesTop}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: { ...effects.groupsVideos, showFavoritesTop: next },
              })
            }
            skin={skin}
            language={lang}
          />
          <ToggleRow
            label={tr('settings.grp.showRecentTop')}
            checked={effects.groupsVideos.showRecentlyWatchedTop}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: {
                  ...effects.groupsVideos,
                  showRecentlyWatchedTop: next,
                },
              })
            }
            skin={skin}
            language={lang}
          />
          <ToggleRow
            label={tr('settings.grp.showAllCat')}
            checked={effects.groupsVideos.showAllCategory}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: { ...effects.groupsVideos, showAllCategory: next },
              })
            }
            skin={skin}
            language={lang}
          />
          <ToggleRow
            label={tr('settings.grp.showRecentCat')}
            checked={effects.groupsVideos.showRecentlyWatchedCategory}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: {
                  ...effects.groupsVideos,
                  showRecentlyWatchedCategory: next,
                },
              })
            }
            skin={skin}
            language={lang}
          />
          <ToggleRow
            label={tr('settings.grp.showFavCat')}
            checked={effects.groupsVideos.showFavoritesCategory}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: { ...effects.groupsVideos, showFavoritesCategory: next },
              })
            }
            skin={skin}
            language={lang}
          />
          <ToggleRow
            label={tr('settings.grp.showMoviesCat')}
            checked={effects.groupsVideos.showAllMoviesCategory}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: { ...effects.groupsVideos, showAllMoviesCategory: next },
              })
            }
            skin={skin}
            language={lang}
          />
          <ToggleRow
            label={tr('settings.grp.showSeriesCat')}
            checked={effects.groupsVideos.showAllSeriesCategory}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: { ...effects.groupsVideos, showAllSeriesCategory: next },
              })
            }
            skin={skin}
            language={lang}
          />
          <ToggleRow
            label={tr('settings.grp.showAddedCat')}
            checked={effects.groupsVideos.showRecentlyAddedCategory}
            onChange={(next) =>
              onUpdateEffects({
                groupsVideos: {
                  ...effects.groupsVideos,
                  showRecentlyAddedCategory: next,
                },
              })
            }
            skin={skin}
            language={lang}
          />
        </div>
      )}

      {/* 6. DATA DELETION */}
      {section === 'deletion' && (
        <div className="p-4 space-y-2.5 max-w-2xl">
          {[
            {
              key: 'epg',
              label: tr('settings.del.epgData'),
              desc: tr('settings.del.epgDataDesc'),
              action: { type: 'delete_epg_data' } as ConfirmActionKind,
            },
            {
              key: 'viewed',
              label: tr('settings.del.mostViewed'),
              desc: tr('settings.del.mostViewedDesc'),
              action: { type: 'delete_most_viewed' } as ConfirmActionKind,
            },
            {
              key: 'recent',
              label: tr('settings.del.recent'),
              desc: tr('settings.del.recentDesc'),
              action: { type: 'delete_recently_watched' } as ConfirmActionKind,
            },
            {
              key: 'scaling',
              label: tr('settings.del.scaling'),
              desc: tr('settings.del.scalingDesc'),
              action: { type: 'delete_scaling_history' } as ConfirmActionKind,
            },
          ].map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setConfirmAction(btn.action)}
              className="w-full p-3.5 border-2 stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
              style={{
                backgroundColor: skin.cellBg,
                borderColor: skin.border,
              }}
            >
              <div>
                <div className="font-pixel text-xs" style={{ color: '#FDA4AF' }}>
                  {btn.label}
                </div>
                <div className="font-data text-[11px] mt-1" style={{ color: skin.textMuted }}>
                  {btn.desc}
                </div>
              </div>
              <Trash2 className="w-4 h-4 shrink-0" style={{ color: '#F43F5E' }} />
            </button>
          ))}
        </div>
      )}

      {/* 7. THEME SECTION */}
      {section === 'theme' && themeSubView === 'main' && (
        <div className="p-4 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-pixel text-xs flex items-center gap-2" style={{ color: skin.accent }}>
                <Sun className="w-4 h-4" />
                <span>{tr('settings.theme.appearanceMode')}</span>
              </h3>
              <span className="font-data text-xs" style={{ color: skin.textMuted }}>
                {tr('settings.theme.activePrefix')}{' '}
                {resolvedMode === 'light' ? tr('settings.theme.light') : tr('settings.theme.dark')}
                {themeMode === 'system' ? ` ${tr('settings.theme.deviceSystemSuffix')}` : ''}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:max-w-md">
              {(
                [
                  { id: 'dark', label: tr('settings.theme.dark'), icon: Moon },
                  { id: 'light', label: tr('settings.theme.light'), icon: Sun },
                  { id: 'system', label: tr('settings.theme.system'), icon: Laptop },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectThemeMode(opt.id)}
                    aria-pressed={active}
                    className="min-h-[44px] px-3 border-2 stb-bevel flex items-center justify-center gap-2 font-pixel text-xs cursor-pointer"
                    style={{
                      backgroundColor: active ? skin.accent : skin.cellAltBg,
                      borderColor: active ? skin.accent : skin.border,
                      color: active ? skin.accentText : skin.textPrimary,
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Create New Theme / Edit Theme Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t" style={{ borderColor: skin.border }}>
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setThemeSubView('create');
              }}
              className="min-h-[56px] p-3.5 border-2 stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
              style={{
                backgroundColor: skin.cellBg,
                borderColor: skin.border,
              }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="w-9 h-9 border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: skin.headerBg,
                    borderColor: skin.border,
                    color: skin.accent,
                  }}
                >
                  <Plus className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-pixel text-xs truncate" style={{ color: skin.textPrimary }}>
                    {tr('settings.theme.createNewBtn')}
                  </div>
                  <div className="font-data text-[11px] mt-1 line-clamp-1" style={{ color: skin.textMuted }}>
                    {tr('settings.theme.createNewDesc')}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setThemeSubView('edit');
              }}
              className="min-h-[56px] p-3.5 border-2 stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
              style={{
                backgroundColor: skin.cellBg,
                borderColor: skin.border,
              }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="w-9 h-9 border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: skin.headerBg,
                    borderColor: skin.border,
                    color: skin.accent,
                  }}
                >
                  <Palette className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-pixel text-xs truncate" style={{ color: skin.textPrimary }}>
                    {tr('settings.theme.editThemeBtn')}
                  </div>
                  <div className="font-data text-[11px] mt-1 line-clamp-1" style={{ color: skin.textMuted }}>
                    {tr('settings.theme.editThemeDesc', { name: skin.name })}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
            </button>
          </div>

          <div className="space-y-3 pt-3 border-t" style={{ borderColor: skin.border }}>
            <h3 className="font-pixel text-xs flex items-center gap-2" style={{ color: skin.accent }}>
              <Monitor className="w-4 h-4" />
              <span>{tr('settings.theme.uiThemeTitle')}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {[
                ...customThemes.map((ct) =>
                  resolveThemeSkin(ct.id, resolvedMode, customThemes, themeOverrides)
                ),
                ...BUILT_IN_SKIN_IDS.map((id) =>
                  resolveThemeSkin(id, resolvedMode, customThemes, themeOverrides)
                ),
              ].map((item) => {
                const selected = item.id === activeSkinId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSkin(item.id)}
                    className={`text-left border-2 stb-bevel cursor-pointer overflow-hidden flex flex-col ${
                      item.roundedCards ? 'rounded-xl' : ''
                    } ${item.glassEffect ? 'skin-glass' : ''} ${
                      item.uiScanlines ? 'skin-ui-scanlines' : ''
                    } ${item.terminalGlow ? 'skin-terminal-glow' : ''}`}
                    style={{
                      backgroundColor: item.panelBg,
                      borderColor: selected ? item.accent : item.border,
                    }}
                  >
                    <div
                      className="px-3 py-2 flex items-center justify-between gap-2 border-b"
                      style={{
                        background: item.headerGradient,
                        borderColor: item.border,
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ReceiverEmblem skin={item} className="w-7 h-6 shrink-0" />
                        <span
                          className="font-pixel text-[11px] truncate"
                          style={{ color: item.accent }}
                        >
                          {item.brandTag}
                        </span>
                      </div>
                      <span
                        className="font-data text-[10px] shrink-0"
                        style={{ color: item.textMuted }}
                      >
                        {item.isCustom
                          ? tr('settings.theme.customBadge')
                          : translateSkinEra(item.id, lang)}
                      </span>
                    </div>

                    <SkinStripeBar colors={item.stripeColors} className="h-1" />

                    <div className="p-3 flex-1 flex items-center justify-between gap-2">
                      <span className="font-pixel text-xs truncate" style={{ color: item.textPrimary }}>
                        {item.name}
                      </span>
                      {selected && (
                        <span
                          className="font-pixel text-[10px] px-1.5 py-0.5 shrink-0"
                          style={{
                            backgroundColor: item.accent,
                            color: item.accentText,
                          }}
                        >
                          {tr('common.active')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {section === 'theme' && (themeSubView === 'create' || themeSubView === 'edit') && (
        <ThemeEditorPanel
          mode={themeSubView}
          skin={skin}
          resolvedMode={resolvedMode}
          language={lang}
          customThemes={customThemes}
          themeOverrides={themeOverrides}
          onUpdateBuiltInOverride={onUpdateBuiltInThemeOverride}
          onUpdateCustomTheme={onUpdateCustomTheme}
          onCreateCustomTheme={(newCustom) => {
            onCreateCustomTheme(newCustom);
            setThemeSubView('main');
            setFeedback({
              type: 'ok',
              msg: tr('settings.fb.themeCreated', { name: newCustom.name }),
            });
          }}
          onRequestResetBuiltIn={(skinId, name) =>
            setConfirmAction({ type: 'reset_theme', skinId, name })
          }
          onRequestDeleteCustom={(customId, name) =>
            setConfirmAction({ type: 'delete_theme', customId, name })
          }
          onCancel={() => setThemeSubView('main')}
        />
      )}

      {/* 8. LANGUAGE SECTION */}
      {section === 'language' && (
        <div className="p-4 space-y-2.5 max-w-xl">
          {LANGUAGE_OPTIONS.map((langOpt) => {
            const active = effects.language === langOpt.id;
            return (
              <button
                key={langOpt.id}
                type="button"
                onClick={() => onUpdateEffects({ language: langOpt.id })}
                className="w-full min-h-[50px] px-3.5 py-2 border-2 stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer"
                style={{
                  backgroundColor: active ? skin.headerBg : skin.cellBg,
                  borderColor: active ? skin.accent : skin.border,
                }}
              >
                <div>
                  <div
                    className="font-data text-xs font-semibold"
                    style={{ color: active ? skin.accent : skin.textPrimary }}
                  >
                    {translateLanguageOptionLabel(langOpt.id, lang)}
                  </div>
                  <div className="font-data text-[11px]" style={{ color: skin.textMuted }}>
                    {translateLanguageOptionSublabel(langOpt.id, lang)}
                  </div>
                </div>
                {active && (
                  <span
                    className="font-pixel text-[10px] px-2 py-0.5"
                    style={{ backgroundColor: skin.accent, color: skin.accentText }}
                  >
                    {tr('common.active')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ADD PLAYLIST TYPE POPUP */}
      {addPlaylistMenuOpen && (
        <div
          onClick={() => setAddPlaylistMenuOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-label={tr('settings.pl.addModalAria')}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs border-2 p-4 stb-bevel shadow-2xl space-y-3"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.accent,
              color: skin.textPrimary,
            }}
          >
            <div className="font-pixel text-xs" style={{ color: skin.accent }}>
              {tr('settings.pl.addModalTitle')}
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={openNewM3uEditor}
                className="w-full min-h-[46px] px-3 border stb-bevel font-data text-xs font-semibold text-left cursor-pointer"
                style={{
                  backgroundColor: skin.cellBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                {tr('settings.pl.newM3uOption')}
              </button>
              <button
                type="button"
                onClick={openNewXtreamEditor}
                className="w-full min-h-[46px] px-3 border stb-bevel font-data text-xs font-semibold text-left cursor-pointer"
                style={{
                  backgroundColor: skin.cellBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                {tr('settings.pl.newXtreamOption')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BREAKDOWN PICKER MODAL */}
      {breakdownModal && (
        <div
          onClick={() => setBreakdownModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-label={breakdownModal.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[80dvh] flex flex-col border-2 stb-bevel shadow-2xl overflow-hidden"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.accent,
              color: skin.textPrimary,
            }}
          >
            <div
              className="px-4 py-3 border-b font-pixel text-xs shrink-0"
              style={{
                backgroundColor: skin.headerBg,
                borderColor: skin.border,
                color: skin.accent,
              }}
            >
              {breakdownModal.title}
            </div>
            <div className="overflow-y-auto retro-scroll divide-y" style={{ borderColor: skin.border }}>
              {breakdownModal.options.map((opt) => {
                const selected = breakdownModal.currentValue === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      breakdownModal.onSelect(opt.value);
                      setBreakdownModal(null);
                    }}
                    className="w-full min-h-[46px] px-4 py-2 text-left font-data text-xs flex items-center justify-between gap-2 cursor-pointer"
                    style={{
                      backgroundColor: selected ? skin.headerBg : skin.cellBg,
                      color: selected ? skin.accent : skin.textPrimary,
                      borderColor: skin.border,
                    }}
                  >
                    <span>{opt.label}</span>
                    {selected && (
                      <span
                        className="font-pixel text-[9px] px-1.5 py-0.5"
                        style={{ backgroundColor: skin.accent, color: skin.accentText }}
                      >
                        {tr('common.selected')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ARE YOU SURE CONFIRMATION MODAL */}
      {confirmAction && (
        <div
          onClick={() => setConfirmAction(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-label={tr('settings.confirm.aria')}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs border-2 p-4 stb-bevel shadow-2xl space-y-4"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.accent,
              color: skin.textPrimary,
            }}
          >
            <div className="space-y-1">
              <div className="font-pixel text-sm" style={{ color: skin.accent }}>
                {tr('settings.confirm.title')}
              </div>
              <p className="font-data text-xs leading-snug" style={{ color: skin.textMuted }}>
                {confirmAction.type === 'update_playlists' &&
                  tr('settings.confirm.updatePlaylists')}
                {confirmAction.type === 'update_epg' &&
                  tr('settings.confirm.updateEpg')}
                {confirmAction.type === 'remove_playlist' &&
                  tr('settings.confirm.removePlaylist', {
                    name: confirmAction.source.name,
                  })}
                {confirmAction.type === 'remove_epg' &&
                  tr('settings.confirm.removeEpg', {
                    name: confirmAction.epgSource.name,
                  })}
                {confirmAction.type === 'delete_epg_data' &&
                  tr('settings.confirm.deleteEpgData')}
                {confirmAction.type === 'delete_most_viewed' &&
                  tr('settings.confirm.deleteMostViewed')}
                {confirmAction.type === 'delete_recently_watched' &&
                  tr('settings.confirm.deleteRecent')}
                {confirmAction.type === 'delete_scaling_history' &&
                  tr('settings.confirm.deleteScaling')}
                {confirmAction.type === 'reset_demo' &&
                  tr('settings.confirm.resetDemo')}
                {confirmAction.type === 'reset_theme' &&
                  tr('settings.confirm.resetTheme', { name: confirmAction.name })}
                {confirmAction.type === 'delete_theme' &&
                  tr('settings.confirm.deleteTheme', { name: confirmAction.name })}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="min-h-[42px] border stb-bevel font-pixel text-xs cursor-pointer"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                {tr('common.no')}
              </button>
              <button
                type="button"
                onClick={handleConfirmExecute}
                className="min-h-[42px] font-pixel text-xs stb-bevel cursor-pointer"
                style={{
                  backgroundColor: skin.accent,
                  color: skin.accentText,
                }}
              >
                {tr('common.yes')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
