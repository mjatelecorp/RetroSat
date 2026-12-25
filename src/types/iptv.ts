export type StreamFormat =
  | 'hls'
  | 'mpd'
  | 'mp4'
  | 'audio'
  | 'weather'
  | 'prevue'
  | 'epgjr'
  | 'ondemand'
  | 'greeting'
  | 'testbars'
  | 'ebutest'
  | 'gridtest'
  | 'barker'
  | 'testcard'
  | 'auto';

export interface ScheduledQueueItem {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  format: StreamFormat;
  thumbnail?: string;
  durationSec: number;
}

export interface Channel {
  id: string;
  number: number;
  name: string;
  callsign: string;
  url: string;
  format: StreamFormat;
  group: string;
  logo?: string;
  tvgId?: string;
  isFavorite?: boolean;
  sourceId?: string;
  drmLicenseType?: string;
  drmLicenseKey?: string;
  subtitle?: string;
  isOnDemand?: boolean;
  addedAt?: number;
  mediaKind?: 'live' | 'movie' | 'series';
  playlistItems?: ScheduledQueueItem[];
}

export interface XtreamPortalConnection {
  id: string;
  sourceId: string;
  name: string;
  baseUrl: string;
  username: string;
  password: string;
  updatedAt: number;
}

export interface XtreamCategory {
  category_id: string;
  category_name: string;
}

export interface XtreamVodItem {
  stream_id: string;
  name: string;
  stream_icon?: string;
  rating?: string;
  added?: string;
  category_id?: string;
  container_extension?: string;
  direct_source?: string;
}

export interface XtreamSeriesItem {
  series_id: string;
  name: string;
  cover?: string;
  plot?: string;
  cast?: string;
  director?: string;
  genre?: string;
  releaseDate?: string;
  rating?: string;
  category_id?: string;
  last_modified?: string;
}

export interface XtreamEpisodeItem {
  id: string;
  episode_num: number;
  season: number;
  title: string;
  container_extension: string;
  duration?: string;
  plot?: string;
  thumbnail?: string;
}

export type PlaylistUpdateFrequency =
  | 'on_start'
  | '6h'
  | '12h'
  | '18h'
  | '1d'
  | '3d'
  | '7d'
  | 'never';

export type EpgUpdateFrequency =
  | 'auto'
  | '6h'
  | '12h'
  | '18h'
  | '1d'
  | '2d'
  | '3d'
  | '4d'
  | '5d'
  | '6d'
  | '7d';

export type ArchiveType = 'auto' | 'xtream' | 'flussonic' | 'append' | 'default';

export type ArchiveDuration =
  | 'off'
  | 'auto'
  | '1d'
  | '2d'
  | '3d'
  | '4d'
  | '5d'
  | '6d'
  | '7d'
  | '8d'
  | '9d'
  | '10d'
  | '11d'
  | '12d'
  | '13d'
  | '14d';

export interface EpgProgram {
  id: string;
  channelId: string;
  title: string;
  start: number; // epoch ms
  stop: number; // epoch ms
  description: string;
  category: string;
  rating?: string;
  episodeInfo?: string;
  quality?: 'SD' | 'HD' | '4K';
  isNew?: boolean;
  epgSourceId?: string;
}

export interface EpgSource {
  id: string;
  name: string;
  url?: string;
  fileName?: string;
  isFileAttached?: boolean;
  origin: 'm3u_auto' | 'manual_url' | 'file' | 'xtream';
  playlistSourceId?: string;
  playlistSourceName?: string;
  programCount: number;
  status: 'loaded' | 'error';
  errorMessage?: string;
  updatedAt: number;
  enabled?: boolean;
  updateFrequency?: EpgUpdateFrequency;
  timeOffsetHours?: number;
}

export interface PlaylistSource {
  id: string;
  name: string;
  type: 'm3u' | 'mpd' | 'xtream' | 'builtin';
  url?: string;
  fileName?: string;
  isFileAttached?: boolean;
  channelCount: number;
  updatedAt: number;
  enabled?: boolean;
  useDefaultUserAgent?: boolean;
  updateFrequency?: PlaylistUpdateFrequency;
  archiveType?: ArchiveType;
  archiveDuration?: ArchiveDuration;
  loadEpgFromPlaylist?: boolean;
  useAllProgramGuides?: boolean;
  xtreamUsername?: string;
  xtreamPassword?: string;
  xtreamIncludeChannels?: boolean;
  xtreamIncludeMovies?: boolean;
  xtreamIncludeSeries?: boolean;
  xtreamStreamType?: 'ts' | 'm3u8';
}

export type ThemeMode = 'system' | 'dark' | 'light';

export type BuiltInSkinId =
  | 'retro'
  | 'vintage'
  | 'premium'
  | 'rad_lad'
  | 'classic'
  | 'modern'
  | 'cable_box'
  | 'midnight_blue'
  | 'glass'
  | 'retrovue'
  | 'doppler';

export type SkinId = BuiltInSkinId | (string & {});

export type ConcreteFontId =
  | 'press_start_2p'
  | 'vt323'
  | 'share_tech'
  | 'share_tech_mono'
  | 'sans_serif'
  | 'serif'
  | 'monospace';

export type CustomFontId = `custom:${string}`;

export type FontPresetId = 'default' | ConcreteFontId | CustomFontId;

export interface CustomFontMeta {
  id: string;
  profileId: string;
  name: string;
  fileName: string;
  format: 'ttf' | 'otf';
  sizeBytes: number;
  familyName: string;
  createdAt: number;
}

export type EpisodeCodeFormat = 's01e01' | 's1e1' | '1x01' | 'dot' | 'hidden';

export interface ContentTypeColors {
  movie: string;
  news: string;
  sports: string;
  kids: string;
  documentary: string;
  entertainment: string;
  weather: string;
}

export interface ThemeOverlayColors {
  classicOverlayBg: string;
  classicChannelShadow: string;
  classicOsdText: string;
  classicProgressFill: string;
  satelliteOverlayBg: string;
  satelliteOverlayBorder: string;
  satelliteOverlayAccent: string;
  satelliteOverlayText: string;
  lineupOverlayBg: string;
  lineupOverlayBorder: string;
  lineupOverlayNow: string;
  lineupOverlayText: string;
  receiverOverlayBg: string;
  receiverInfoBg: string;
  receiverOverlayBorder: string;
  receiverOverlayAccent: string;
  crtOverlayColor: string;
  crtOverlayShadow: string;
  basicCableBadgeBg: string;
  basicCableBadgeText: string;
  basicCableBandBg: string;
  basicCableText: string;
}

export interface ThemeSettings {
  selectedSurface: string;
  guideChannelBg: string;
  guideProgramBg: string;
  guideActiveProgramBg: string;
  guidePlayheadColor: string;
  statusLive: string;
  statusWarning: string;
  statusError: string;
  statusInfo: string;
  contentTypeColorsEnabled: boolean;
  contentTypeColors: ContentTypeColors;
  overlayColors: ThemeOverlayColors;
  guideFont: FontPresetId;
  guideFontSize: number; // 75..140
  infoPanelFontSize: number; // 75..140
  overlayFont: FontPresetId;
  overlayBandOpacity: number; // 0..100
  overlaySize: number; // 75..140
  classicChannelNumberShadow: boolean;
  primaryColorContrast: number; // 50..150
  secondaryColorContrast: number; // 50..150
  fontColorContrast: number; // 50..150
  timeIndicatorOpacity: number; // 0..100
  guideRowsDesktop: number; // 3..8
  guideRowsMobile: number; // 7..12
  programCellGaps: boolean;
  roundedProgramCells: boolean;
  staticOverlayOpacity: number; // 0..50
  appScanlinesOpacity: number; // 0..100
  glassEffect: boolean;
  depthEffect: number; // 0..150
  episodeCodeFormat: EpisodeCodeFormat;
}

export interface ThemeEditableSkinFields {
  name: string;
  appBg: string;
  panelBg: string;
  headerBg: string;
  cellBg: string;
  cellAltBg: string;
  border: string;
  accent: string;
  accentText: string;
  secondary: string;
  textPrimary: string;
  textMuted: string;
  osdColor: string;
  infoPanelBg: string;
  infoPanelText: string;
  infoPanelMuted: string;
}

export type ThemeOverridePayload = Partial<ThemeEditableSkinFields> &
  Partial<Omit<ThemeSettings, 'contentTypeColors' | 'overlayColors'>> & {
    contentTypeColors?: Partial<ContentTypeColors>;
    overlayColors?: Partial<ThemeOverlayColors>;
  };

export interface CustomThemeDefinition extends ThemeOverridePayload {
  id: string;
  name: string;
  baseTemplateId: BuiltInSkinId;
  createdAt: number;
  updatedAt: number;
}

export interface ReceiverSkin {
  id: SkinId;
  name: string;
  brandTag: string;
  era: string;
  isCustom?: boolean;
  baseTemplateId?: BuiltInSkinId;
  appBg: string;
  appBackdrop?: string;
  panelBg: string;
  headerBg: string;
  headerGradient: string;
  cellBg: string;
  cellAltBg: string;
  border: string;
  accent: string;
  accentText: string;
  secondary: string;
  textPrimary: string;
  textMuted: string;
  osdColor: string;
  stripeColors: string[];
  infoPanelBg?: string;
  infoPanelText?: string;
  infoPanelMuted?: string;
  programBlockPalette?: string[];
  roundedCards?: boolean;
  glassEffect?: boolean;
  uiScanlines?: boolean;
  terminalGlow?: boolean;
  defaultTitleFont: ConcreteFontId;
  defaultBodyFont: ConcreteFontId;
  theme?: ThemeSettings;
}

export type AspectRatioMode =
  | 'fit'
  | 'fill'
  | 'zoom'
  | 'original'
  | '4:3'
  | '16:9'
  | '21:9'
  | 'bezel'
  | 'bezel_speakers';

export type TransponderMode =
  | 'classic_crt'
  | 'color_bars'
  | 'static_standby'
  | 'static'
  | 'standby_card'
  | 'channel_osd'
  | 'tuning_dial'
  | 'station_slate'
  | 'signal_search';

export type OsdStyle =
  | 'classic'
  | 'satellite'
  | 'lineup'
  | 'receiver'
  | 'crt'
  | 'basic_cable';

export type EpgChannelDisplayMode = 'numbers_logos' | 'logos_only' | 'numbers';

export type VideoBindingMode = 'name' | 'name_group' | 'address' | 'name_address';

export type DecoderPreference =
  | 'only_hardware'
  | 'prefer_hardware'
  | 'only_software'
  | 'prefer_software';

export type ClockPosition = 'top_left' | 'top_middle' | 'top_right';

export type ScaleTier =
  | 'very_small'
  | 'small'
  | 'normal'
  | 'medium'
  | 'large'
  | 'extra_large'
  | 'huge';

export type AppLanguage = 'auto' | 'en' | 'es' | 'fr' | 'it' | 'pt';

export interface GroupsVideosConfig {
  showFavoritesTop: boolean;
  showRecentlyWatchedTop: boolean;
  showAllCategory: boolean;
  showRecentlyWatchedCategory: boolean;
  showFavoritesCategory: boolean;
  showAllMoviesCategory: boolean;
  showAllSeriesCategory: boolean;
  showRecentlyAddedCategory: boolean;
}

export interface Weather3Config {
  useWeatherStar4000Plus: boolean;
  useMyLocation: boolean;
  severeWeatherAlerts: boolean;
  temperatureUnit: 'F' | 'C';
  timeFormat: '12h' | '24h';
}

export type GuideScrollSpeed = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type ShadowMaskType =
  | 'aperture_grille'
  | 'slot_mask'
  | 'dot_mask';

export type ScreenBezelType = 'cylindrical' | 'flat';

export interface VhsEffectsConfig {
  fxBlur: boolean;
  fxNoise: boolean;
  fxScanlines: boolean;
  fxShadowMask: boolean;
  fxScreenBezel: boolean;
  screenBezelType: ScreenBezelType;
  shadowMaskType: ShadowMaskType;
  osdOverlay: boolean;
  osdPinned: boolean;
  transponderTopLogo: boolean;
  aspectRatio: AspectRatioMode;
  transponderMode: TransponderMode;
  osdStyle: OsdStyle;
  osdDisplayDuration: number;
  epgChannelMode: EpgChannelDisplayMode;
  epgDetailed: boolean;
  titleFont: FontPresetId;
  bodyFont: FontPresetId;
  restartVideoStream: boolean;
  forceLandscapeFullscreen: boolean;
  groupsVideos: GroupsVideosConfig;
  videoBinding: VideoBindingMode;
  fullscreenAspectRatio: AspectRatioMode;
  windowAspectRatio: AspectRatioMode;
  decoderMode: DecoderPreference;
  showFullscreenClock: boolean;
  fullscreenClockPosition: ClockPosition;
  textSize: ScaleTier;
  screenScale: ScaleTier;
  activeEpgLimit: number;
  language: AppLanguage;
  weather3: Weather3Config;
  guideScrollSpeed: GuideScrollSpeed;
  guidePlaylistId: string;
  epgJrPrevueStyle: boolean;
}

export type ActiveTab = 'guide' | 'channels' | 'remote' | 'settings';

export type ChannelSortMode = 'unsorted' | 'most_viewed' | 'ascending' | 'descending';

export type ChannelViewMode = 'list' | 'grid' | 'tile' | 'poster';

export type CategorySortMode = 'unsorted' | 'ascending' | 'descending';

export type CategoryViewMode = 'list' | 'grid';
