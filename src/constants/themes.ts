import type {
  AppLanguage,
  ArchiveDuration,
  ArchiveType,
  AspectRatioMode,
  BuiltInSkinId,
  ClockPosition,
  ConcreteFontId,
  ContentTypeColors,
  CustomThemeDefinition,
  DecoderPreference,
  EpgChannelDisplayMode,
  EpgUpdateFrequency,
  EpisodeCodeFormat,
  FontPresetId,
  GroupsVideosConfig,
  GuideScrollSpeed,
  OsdStyle,
  PlaylistUpdateFrequency,
  ReceiverSkin,
  ScaleTier,
  ScreenBezelType,
  ShadowMaskType,
  SkinId,
  ThemeOverlayColors,
  ThemeOverridePayload,
  ThemeSettings,
  TransponderMode,
  VhsEffectsConfig,
  VideoBindingMode,
  Weather3Config,
} from '../types/iptv';

export const RECEIVER_SKINS: Record<BuiltInSkinId, ReceiverSkin> = {
  retro: {
    id: 'retro',
    name: 'Retro',
    brandTag: 'RETRO',
    era: 'Navy Colour Grid',
    appBg: '#091633',
    panelBg: '#0F224A',
    headerBg: '#163166',
    headerGradient: 'linear-gradient(90deg, #0E1F45 0%, #1B3B7A 55%, #0E1F45 100%)',
    cellBg: '#122854',
    cellAltBg: '#0C1D40',
    border: '#345CA3',
    accent: '#F59E0B',
    accentText: '#081124',
    secondary: '#60A5FA',
    textPrimary: '#F8FAFC',
    textMuted: '#B8CEF2',
    osdColor: '#FCD34D',
    stripeColors: ['#F59E0B', '#EF4444', '#10B981', '#3B82F6'],
    programBlockPalette: ['#1E3A8A', '#7C2D12', '#14532D', '#581C87', '#0F4C5C'],
    defaultTitleFont: 'share_tech_mono',
    defaultBodyFont: 'share_tech_mono',
  },
  vintage: {
    id: 'vintage',
    name: 'Vintage',
    brandTag: 'VINTAGE',
    era: 'Parchment & Slate',
    appBg: '#1E252D',
    panelBg: '#27303A',
    headerBg: '#323E4B',
    headerGradient: 'linear-gradient(90deg, #27303A 0%, #3A4756 55%, #27303A 100%)',
    cellBg: '#2B3540',
    cellAltBg: '#232B34',
    border: '#566575',
    accent: '#D94A38',
    accentText: '#FFF8F0',
    secondary: '#E2A856',
    textPrimary: '#F1F5F9',
    textMuted: '#B8C4D0',
    osdColor: '#F3D2B3',
    stripeColors: ['#D94A38', '#F4ECD8', '#475569'],
    infoPanelBg: '#F4ECD8',
    infoPanelText: '#2A2218',
    infoPanelMuted: '#635340',
    defaultTitleFont: 'share_tech_mono',
    defaultBodyFont: 'share_tech_mono',
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    brandTag: 'PREMIUM',
    era: 'Dark Charcoal',
    appBg: '#111215',
    panelBg: '#181A1F',
    headerBg: '#21242B',
    headerGradient: 'linear-gradient(90deg, #17191E 0%, #262A33 55%, #17191E 100%)',
    cellBg: '#1B1D24',
    cellAltBg: '#15171C',
    border: '#343945',
    accent: '#F5C451',
    accentText: '#111215',
    secondary: '#93C5FD',
    textPrimary: '#F8FAFC',
    textMuted: '#A1A8B5',
    osdColor: '#F5C451',
    stripeColors: ['#F5C451', '#343945', '#93C5FD'],
    infoPanelBg: '#22252D',
    infoPanelText: '#F8FAFC',
    infoPanelMuted: '#A1A8B5',
    roundedCards: true,
    defaultTitleFont: 'sans_serif',
    defaultBodyFont: 'sans_serif',
  },
  rad_lad: {
    id: 'rad_lad',
    name: 'Rad-Lad',
    brandTag: 'RAD-LAD',
    era: 'Green Terminal',
    appBg: '#020502',
    panelBg: '#060D06',
    headerBg: '#0B180B',
    headerGradient: 'linear-gradient(90deg, #050B05 0%, #0F230F 55%, #050B05 100%)',
    cellBg: '#081208',
    cellAltBg: '#040904',
    border: '#22C55E',
    accent: '#39FF14',
    accentText: '#020702',
    secondary: '#4ADE80',
    textPrimary: '#B8FBB0',
    textMuted: '#5EEA66',
    osdColor: '#39FF14',
    stripeColors: ['#39FF14', '#16A34A', '#052E16'],
    terminalGlow: true,
    defaultTitleFont: 'share_tech_mono',
    defaultBodyFont: 'share_tech_mono',
  },
  classic: {
    id: 'classic',
    name: 'Classic',
    brandTag: 'CLASSIC',
    era: 'Classic Cable',
    appBg: '#051442',
    panelBg: '#0A2166',
    headerBg: '#113394',
    headerGradient: 'linear-gradient(90deg, #0B246E 0%, #1743BA 55%, #0B246E 100%)',
    cellBg: '#0D2673',
    cellAltBg: '#081A52',
    border: '#3B6BE0',
    accent: '#FACC15',
    accentText: '#051442',
    secondary: '#60A5FA',
    textPrimary: '#FFFFFF',
    textMuted: '#C7DBFF',
    osdColor: '#FACC15',
    stripeColors: ['#FACC15', '#3B82F6', '#1E3A8A'],
    defaultTitleFont: 'share_tech_mono',
    defaultBodyFont: 'share_tech_mono',
  },
  modern: {
    id: 'modern',
    name: 'Modern',
    brandTag: 'MODERN',
    era: 'Sleek Dark Blue',
    appBg: '#090D16',
    panelBg: '#111827',
    headerBg: '#1A2438',
    headerGradient: 'linear-gradient(90deg, #0F172A 0%, #1E293B 55%, #0F172A 100%)',
    cellBg: '#131C2E',
    cellAltBg: '#0E1524',
    border: '#2D3E5E',
    accent: '#3B82F6',
    accentText: '#FFFFFF',
    secondary: '#60A5FA',
    textPrimary: '#F8FAFC',
    textMuted: '#94A3B8',
    osdColor: '#60A5FA',
    stripeColors: ['#3B82F6', '#60A5FA', '#1E293B'],
    defaultTitleFont: 'sans_serif',
    defaultBodyFont: 'sans_serif',
  },
  cable_box: {
    id: 'cable_box',
    name: 'Cable Box',
    brandTag: 'CABLE BOX',
    era: 'Slate & Ice Blue',
    appBg: '#1A1F26',
    panelBg: '#242B35',
    headerBg: '#303946',
    headerGradient: 'linear-gradient(90deg, #252C36 0%, #394454 55%, #252C36 100%)',
    cellBg: '#28303B',
    cellAltBg: '#202630',
    border: '#505D70',
    accent: '#7DD3FC',
    accentText: '#0A1926',
    secondary: '#BAE6FD',
    textPrimary: '#F1F5F9',
    textMuted: '#B4C0CF',
    osdColor: '#7DD3FC',
    stripeColors: ['#7DD3FC', '#94A3B8', '#334155'],
    defaultTitleFont: 'sans_serif',
    defaultBodyFont: 'sans_serif',
  },
  midnight_blue: {
    id: 'midnight_blue',
    name: 'Midnight Blue',
    brandTag: 'MIDNIGHT',
    era: 'Tinted Navy Grid',
    appBg: '#060C1D',
    panelBg: '#0B1633',
    headerBg: '#12224F',
    headerGradient: 'linear-gradient(90deg, #0A1533 0%, #18306E 55%, #0A1533 100%)',
    cellBg: '#0E1B3E',
    cellAltBg: '#09122B',
    border: '#2B4687',
    accent: '#60A5FA',
    accentText: '#040B1A',
    secondary: '#38BDF8',
    textPrimary: '#EFF6FF',
    textMuted: '#9DB9EB',
    osdColor: '#93C5FD',
    stripeColors: ['#60A5FA', '#38BDF8', '#1E3A8A'],
    programBlockPalette: ['#13285C', '#19316E', '#113563', '#1E2B6B', '#102B52'],
    defaultTitleFont: 'sans_serif',
    defaultBodyFont: 'sans_serif',
  },
  glass: {
    id: 'glass',
    name: 'Glass',
    brandTag: 'GLASS',
    era: 'Frosted Translucent',
    appBg: '#0F172A',
    appBackdrop:
      'radial-gradient(circle at 12% 18%, #1D4ED8 0%, #0F172A 46%, #312E81 100%)',
    panelBg: 'rgba(15, 23, 42, 0.54)',
    headerBg: 'rgba(30, 41, 59, 0.62)',
    headerGradient:
      'linear-gradient(90deg, rgba(30, 41, 59, 0.68) 0%, rgba(51, 65, 85, 0.5) 55%, rgba(30, 41, 59, 0.68) 100%)',
    cellBg: 'rgba(30, 41, 59, 0.42)',
    cellAltBg: 'rgba(15, 23, 42, 0.36)',
    border: 'rgba(255, 255, 255, 0.24)',
    accent: '#38BDF8',
    accentText: '#041421',
    secondary: '#A5F3FC',
    textPrimary: '#F8FAFC',
    textMuted: '#CBD5E1',
    osdColor: '#7DD3FC',
    stripeColors: ['rgba(56, 189, 248, 0.85)', 'rgba(255, 255, 255, 0.45)', 'rgba(129, 140, 248, 0.75)'],
    infoPanelBg: 'rgba(30, 41, 59, 0.64)',
    infoPanelText: '#F8FAFC',
    infoPanelMuted: '#CBD5E1',
    glassEffect: true,
    roundedCards: true,
    defaultTitleFont: 'sans_serif',
    defaultBodyFont: 'sans_serif',
  },
  retrovue: {
    id: 'retrovue',
    name: 'Retrovue',
    brandTag: 'RETROVUE',
    era: 'Tube Scan & Gold',
    appBg: '#0D0E17',
    panelBg: '#161826',
    headerBg: '#23263B',
    headerGradient: 'linear-gradient(90deg, #171929 0%, #2B2F4A 55%, #171929 100%)',
    cellBg: '#1A1C2E',
    cellAltBg: '#131524',
    border: '#504A73',
    accent: '#EAB308',
    accentText: '#141004',
    secondary: '#FDE047',
    textPrimary: '#FEFCE8',
    textMuted: '#C7C1A8',
    osdColor: '#FACC15',
    stripeColors: ['#EAB308', '#CA8A04', '#312E81'],
    uiScanlines: true,
    defaultTitleFont: 'monospace',
    defaultBodyFont: 'monospace',
  },
  doppler: {
    id: 'doppler',
    name: 'Doppler',
    brandTag: 'DOPPLER',
    era: 'Indigo Telemetry',
    appBg: '#140F38',
    panelBg: '#1E1754',
    headerBg: '#2B2278',
    headerGradient: 'linear-gradient(90deg, #1F1857 0%, #372C96 55%, #1F1857 100%)',
    cellBg: '#231B61',
    cellAltBg: '#191347',
    border: '#5B4CC4',
    accent: '#FACC15',
    accentText: '#140F38',
    secondary: '#38BDF8',
    textPrimary: '#F5F3FF',
    textMuted: '#C4B5FD',
    osdColor: '#FACC15',
    stripeColors: ['#FACC15', '#38BDF8', '#4F46E5'],
    defaultTitleFont: 'sans_serif',
    defaultBodyFont: 'vt323',
  },
};

export const FONT_STACKS: Record<ConcreteFontId, string> = {
  press_start_2p: '"Press Start 2P", monospace',
  vt323: '"VT323", monospace',
  share_tech: '"Share Tech", sans-serif',
  share_tech_mono: '"Share Tech Mono", monospace',
  sans_serif:
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  monospace:
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
};

export interface FontPresetOption {
  id: FontPresetId;
  name: string;
  stackLabel: string;
  previewClass: string;
}

export const FONT_PRESETS: FontPresetOption[] = [
  {
    id: 'default',
    name: 'Default fonts',
    stackLabel: 'Themes, Transponder & OSD',
    previewClass: 'font-sans-preset',
  },
  {
    id: 'press_start_2p',
    name: 'Press Start 2P',
    stackLabel: '8-Bit Arcade Pixel',
    previewClass: 'font-press-2p text-[11px]',
  },
  {
    id: 'vt323',
    name: 'VT323',
    stackLabel: 'Retro Terminal OSD',
    previewClass: 'font-vt323 text-lg leading-none',
  },
  {
    id: 'share_tech',
    name: 'Share Tech',
    stackLabel: 'Broadcast Tech Sans',
    previewClass: 'font-share-tech-sans',
  },
  {
    id: 'share_tech_mono',
    name: 'Share Tech Mono',
    stackLabel: 'Terminal Tech Mono',
    previewClass: 'font-share-tech',
  },
  {
    id: 'sans_serif',
    name: 'Sans Serif',
    stackLabel: 'Clean System Sans',
    previewClass: 'font-sans-preset',
  },
  {
    id: 'serif',
    name: 'Serif',
    stackLabel: 'Classic Editorial Serif',
    previewClass: 'font-serif-preset',
  },
  {
    id: 'monospace',
    name: 'Monospace',
    stackLabel: 'Fixed-Width Monospace',
    previewClass: 'font-mono-preset',
  },
];

export function normalizeFontPreset(value: unknown): FontPresetId {
  if (
    value === 'default' ||
    value === 'press_start_2p' ||
    value === 'vt323' ||
    value === 'share_tech' ||
    value === 'share_tech_mono' ||
    value === 'sans_serif' ||
    value === 'serif' ||
    value === 'monospace'
  ) {
    return value;
  }
  if (typeof value === 'string' && value.startsWith('custom:') && value.length > 7) {
    return value as FontPresetId;
  }
  return 'default';
}

export const OSD_DEFAULT_FONTS: Record<
  OsdStyle,
  { title: ConcreteFontId; body: ConcreteFontId }
> = {
  classic: { title: 'sans_serif', body: 'sans_serif' },
  satellite: { title: 'sans_serif', body: 'sans_serif' },
  lineup: { title: 'sans_serif', body: 'sans_serif' },
  receiver: { title: 'sans_serif', body: 'sans_serif' },
  crt: { title: 'press_start_2p', body: 'press_start_2p' },
  basic_cable: { title: 'sans_serif', body: 'sans_serif' },
};

export const TRANSPONDER_DEFAULT_FONTS: Record<
  TransponderMode,
  {
    title: ConcreteFontId | null;
    body: ConcreteFontId | null;
    bodySecondary?: ConcreteFontId | null;
  }
> = {
  classic_crt: { title: 'vt323', body: 'share_tech_mono' },
  color_bars: { title: 'sans_serif', body: 'sans_serif' },
  static_standby: { title: 'sans_serif', body: 'sans_serif' },
  static: { title: null, body: null },
  standby_card: { title: 'sans_serif', body: 'sans_serif' },
  channel_osd: {
    title: 'press_start_2p',
    body: 'vt323',
    bodySecondary: 'share_tech_mono',
  },
  tuning_dial: { title: 'sans_serif', body: 'share_tech_mono' },
  station_slate: { title: 'sans_serif', body: 'share_tech_mono' },
  signal_search: { title: 'vt323', body: 'share_tech_mono' },
};

export interface AspectRatioOption {
  id: AspectRatioMode;
  label: string;
  shortLabel: string;
  desc: string;
}

export const ASPECT_RATIO_MODES: AspectRatioOption[] = [
  {
    id: 'fit',
    label: 'Fit to screen',
    shortLabel: 'FIT',
    desc: 'Fits cleanly to each channel’s native aspect ratio (4:3, 16:9, or 21:9)',
  },
  {
    id: 'fill',
    label: 'Fill to screen',
    shortLabel: 'FILL',
    desc: 'Fills the full screen in portrait and landscape fullscreen',
  },
  {
    id: 'zoom',
    label: 'Zoom to screen',
    shortLabel: 'ZOOM',
    desc: 'Zooms in to fill the active screen size in portrait & landscape',
  },
  {
    id: 'original',
    label: 'Original',
    shortLabel: 'ORIGINAL',
    desc: 'Original video quality pixel size (e.g. 640x480 native resolution)',
  },
  {
    id: '4:3',
    label: '4:3',
    shortLabel: '4:3',
    desc: 'Classic 4:3 broadcast screen stretch',
  },
  {
    id: '16:9',
    label: '16:9',
    shortLabel: '16:9',
    desc: 'Standard 16:9 widescreen stretch',
  },
  {
    id: '21:9',
    label: '21:9',
    shortLabel: '21:9',
    desc: 'Cinematic 21:9 ultrawide stretch',
  },
  {
    id: 'bezel',
    label: 'Bezels',
    shortLabel: 'BEZEL',
    desc: '16:9 CRT cabinet with 4:3 stretched screen',
  },
  {
    id: 'bezel_speakers',
    label: 'Bezels + Speakers',
    shortLabel: 'BEZEL+SPK',
    desc: '16:9 CRT cabinet with side speakers & 4:3 stretched screen',
  },
];

export function normalizeAspectRatio(value: unknown): AspectRatioMode {
  if (value === 'crop') return 'fill';
  if (value === 'letterbox') return '4:3';
  if (
    value === 'fit' ||
    value === 'fill' ||
    value === 'zoom' ||
    value === 'original' ||
    value === '4:3' ||
    value === '16:9' ||
    value === '21:9' ||
    value === 'bezel' ||
    value === 'bezel_speakers'
  ) {
    return value;
  }
  return 'fit';
}

export interface TransponderModeOption {
  id: TransponderMode;
  label: string;
  desc: string;
}

export const TRANSPONDER_MODES: TransponderModeOption[] = [
  {
    id: 'classic_crt',
    label: 'Classic CRT',
    desc: 'CRT scan lines with blinking STANDBY and channel number',
  },
  {
    id: 'color_bars',
    label: 'Color Bars',
    desc: 'Broadcast SMPTE color bars with Standby message',
  },
  {
    id: 'static_standby',
    label: 'Static + Standby',
    desc: 'Analog snow static with the Standby banner',
  },
  {
    id: 'static',
    label: 'Static',
    desc: 'Pure analog snow static on its own',
  },
  {
    id: 'standby_card',
    label: 'Stand By Card',
    desc: 'Vintage station "Please Stand By" test card',
  },
  {
    id: 'channel_osd',
    label: 'Channel OSD',
    desc: 'Old TV glowing green corner channel display',
  },
  {
    id: 'tuning_dial',
    label: 'Tuning Dial',
    desc: 'Mechanical VHF/UHF rotary tuning dial',
  },
  {
    id: 'station_slate',
    label: 'Station Slate',
    desc: 'Broadcast station slate with channel and clock',
  },
  {
    id: 'signal_search',
    label: 'Signal Search',
    desc: 'Analog snow with live transponder signal meter',
  },
];

export interface OsdStyleOption {
  id: OsdStyle;
  label: string;
  desc: string;
}

export const OSD_STYLES: OsdStyleOption[] = [
  {
    id: 'classic',
    label: 'Classic',
    desc: 'Corner-anchored info with timeline along the bottom',
  },
  {
    id: 'satellite',
    label: 'Satellite',
    desc: '2000s satellite-receiver banner across the top',
  },
  {
    id: 'lineup',
    label: 'Lineup',
    desc: 'Bottom bar with channel, clock, and next programs',
  },
  {
    id: 'receiver',
    label: 'Receiver',
    desc: '2000s bottom banner with info panel above it',
  },
  {
    id: 'crt',
    label: 'CRT',
    desc: 'Just the channel number and name in the corner',
  },
  {
    id: 'basic_cable',
    label: 'Basic Cable',
    desc: 'Bottom cable band with channel, show, and what is next',
  },
];

export function normalizeTransponderMode(value: unknown): TransponderMode {
  const valid = TRANSPONDER_MODES.some((m) => m.id === value);
  return valid ? (value as TransponderMode) : 'classic_crt';
}

export function normalizeOsdStyle(value: unknown): OsdStyle {
  const valid = OSD_STYLES.some((m) => m.id === value);
  return valid ? (value as OsdStyle) : 'receiver';
}

export interface EpgChannelModeOption {
  id: EpgChannelDisplayMode;
  label: string;
  desc: string;
}

export const EPG_CHANNEL_MODES: EpgChannelModeOption[] = [
  {
    id: 'numbers_logos',
    label: 'Logos + Numbers',
    desc: 'Channel logo on the left with channel number and name stacked beside it',
  },
  {
    id: 'logos_only',
    label: 'Logos Only',
    desc: 'Just the logo; channel numbers are hidden',
  },
  {
    id: 'numbers',
    label: 'Numbers',
    desc: 'Channel number with channel name below it, without a logo',
  },
];

export function normalizeEpgChannelMode(value: unknown): EpgChannelDisplayMode {
  if (value === 'numbers_logos' || value === 'logos_only' || value === 'numbers') {
    return value;
  }
  return 'numbers_logos';
}

export const DEFAULT_GROUPS_VIDEOS: GroupsVideosConfig = {
  showFavoritesTop: true,
  showRecentlyWatchedTop: true,
  showAllCategory: true,
  showRecentlyWatchedCategory: true,
  showFavoritesCategory: true,
  showAllMoviesCategory: true,
  showAllSeriesCategory: true,
  showRecentlyAddedCategory: true,
};

export const PLAYLIST_UPDATE_FREQUENCY_OPTIONS: {
  id: PlaylistUpdateFrequency;
  label: string;
}[] = [
  { id: 'on_start', label: 'On application start' },
  { id: '6h', label: 'Every 6 hours' },
  { id: '12h', label: 'Every 12 hours' },
  { id: '18h', label: 'Every 18 hours' },
  { id: '1d', label: 'Everyday' },
  { id: '3d', label: 'Every 3 days' },
  { id: '7d', label: 'Every week' },
  { id: 'never', label: 'Never' },
];

export const EPG_UPDATE_FREQUENCY_OPTIONS: {
  id: EpgUpdateFrequency;
  label: string;
}[] = [
  { id: 'auto', label: 'Auto' },
  { id: '6h', label: 'Every 6 hours' },
  { id: '12h', label: 'Every 12 hours' },
  { id: '18h', label: 'Every 18 hours' },
  { id: '1d', label: 'Everyday' },
  { id: '2d', label: 'Every 2 days' },
  { id: '3d', label: 'Every 3 days' },
  { id: '4d', label: 'Every 4 days' },
  { id: '5d', label: 'Every 5 days' },
  { id: '6d', label: 'Every 6 days' },
  { id: '7d', label: 'Every 7 days' },
];

export const ARCHIVE_TYPE_OPTIONS: { id: ArchiveType; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'xtream', label: 'Xtream Codes' },
  { id: 'flussonic', label: 'Flussonic' },
  { id: 'append', label: 'Append' },
  { id: 'default', label: 'Default' },
];

export const ARCHIVE_DURATION_OPTIONS: { id: ArchiveDuration; label: string }[] = [
  { id: 'off', label: 'Turn off' },
  { id: 'auto', label: 'Auto' },
  { id: '1d', label: '1 day' },
  { id: '2d', label: '2 days' },
  { id: '3d', label: '3 days' },
  { id: '4d', label: '4 days' },
  { id: '5d', label: '5 days' },
  { id: '6d', label: '6 days' },
  { id: '7d', label: '7 days' },
  { id: '8d', label: '8 days' },
  { id: '9d', label: '9 days' },
  { id: '10d', label: '10 days' },
  { id: '11d', label: '11 days' },
  { id: '12d', label: '12 days' },
  { id: '13d', label: '13 days' },
  { id: '14d', label: '14 days' },
];

export const TRANSPONDER_DESIGN_VARIANTS: {
  id: string;
  mode: TransponderMode;
  withLogo: boolean;
  label: string;
}[] = [
  { id: 'classic_crt:0', mode: 'classic_crt', withLogo: false, label: 'Classic CRT' },
  { id: 'classic_crt:1', mode: 'classic_crt', withLogo: true, label: 'Classic CRT + Logo' },
  { id: 'color_bars:0', mode: 'color_bars', withLogo: false, label: 'Color Bars' },
  { id: 'color_bars:1', mode: 'color_bars', withLogo: true, label: 'Color Bars + Logo' },
  { id: 'static_standby:0', mode: 'static_standby', withLogo: false, label: 'Static + Standby' },
  { id: 'static_standby:1', mode: 'static_standby', withLogo: true, label: 'Static + Standby + Logo' },
  { id: 'static:0', mode: 'static', withLogo: false, label: 'Static' },
  { id: 'static:1', mode: 'static', withLogo: true, label: 'Static + Logo' },
  { id: 'standby_card:0', mode: 'standby_card', withLogo: false, label: 'Stand By Card' },
  { id: 'standby_card:1', mode: 'standby_card', withLogo: true, label: 'Stand By Card + Logo' },
  { id: 'channel_osd:0', mode: 'channel_osd', withLogo: false, label: 'Channel OSD' },
  { id: 'channel_osd:1', mode: 'channel_osd', withLogo: true, label: 'Channel OSD + Logo' },
  { id: 'tuning_dial:0', mode: 'tuning_dial', withLogo: false, label: 'Tuning Dial' },
  { id: 'tuning_dial:1', mode: 'tuning_dial', withLogo: true, label: 'Tuning Dial + Logo' },
  { id: 'station_slate:0', mode: 'station_slate', withLogo: false, label: 'Station Slate' },
  { id: 'station_slate:1', mode: 'station_slate', withLogo: true, label: 'Station Slate + Logo' },
  { id: 'signal_search:0', mode: 'signal_search', withLogo: false, label: 'Signal Search' },
  { id: 'signal_search:1', mode: 'signal_search', withLogo: true, label: 'Signal Search + Logo' },
];

export const VIDEO_BINDING_OPTIONS: { id: VideoBindingMode; label: string }[] = [
  { id: 'name', label: 'By name' },
  { id: 'name_group', label: 'Name and group' },
  { id: 'address', label: 'Stream address' },
  { id: 'name_address', label: 'Name and stream address' },
];

export const DECODER_OPTIONS: { id: DecoderPreference; label: string }[] = [
  { id: 'only_hardware', label: 'Only hardware' },
  { id: 'prefer_hardware', label: 'Prefer hardware' },
  { id: 'only_software', label: 'Only software' },
  { id: 'prefer_software', label: 'Prefer software' },
];

export const CLOCK_POSITION_OPTIONS: { id: ClockPosition; label: string }[] = [
  { id: 'top_left', label: 'Top left' },
  { id: 'top_middle', label: 'Top middle' },
  { id: 'top_right', label: 'Top right' },
];

export const SCALE_TIER_OPTIONS: {
  id: ScaleTier;
  label: string;
  textFactor: number;
  screenFactor: number;
}[] = [
  { id: 'very_small', label: 'Very Small', textFactor: 0.85, screenFactor: 0.88 },
  { id: 'small', label: 'Small', textFactor: 0.92, screenFactor: 0.94 },
  { id: 'normal', label: 'Normal', textFactor: 1, screenFactor: 1 },
  { id: 'medium', label: 'Medium', textFactor: 1.06, screenFactor: 1.04 },
  { id: 'large', label: 'Large', textFactor: 1.14, screenFactor: 1.08 },
  { id: 'extra_large', label: 'Extra Large', textFactor: 1.22, screenFactor: 1.12 },
  { id: 'huge', label: 'Huge', textFactor: 1.32, screenFactor: 1.16 },
];

export const LANGUAGE_OPTIONS: {
  id: AppLanguage;
  label: string;
  nativeLabel: string;
}[] = [
  { id: 'auto', label: 'Auto', nativeLabel: 'System Language' },
  { id: 'en', label: 'English', nativeLabel: 'English' },
  { id: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { id: 'fr', label: 'French', nativeLabel: 'Français' },
  { id: 'it', label: 'Italian', nativeLabel: 'Italiano' },
  { id: 'pt', label: 'Portuguese', nativeLabel: 'Português' },
];

export function normalizeAppLanguage(value: unknown): AppLanguage {
  if (
    value === 'auto' ||
    value === 'en' ||
    value === 'es' ||
    value === 'fr' ||
    value === 'it' ||
    value === 'pt'
  ) {
    return value;
  }
  return 'auto';
}

export function normalizeScaleTier(value: unknown): ScaleTier {
  if (
    value === 'very_small' ||
    value === 'small' ||
    value === 'normal' ||
    value === 'medium' ||
    value === 'large' ||
    value === 'extra_large' ||
    value === 'huge'
  ) {
    return value;
  }
  return 'normal';
}

export function formatUpdateStatusTimestamp(ms: number): string {
  const d = new Date(ms);
  const day = d.getDate();
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const month = months[d.getMonth()] ?? 'January';
  const year = d.getFullYear();
  const h24 = d.getHours();
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${day} ${month} ${year} – ${hh}:${mm}:${ss} ${ampm}`;
}

export const GUIDE_SCROLL_SPEED_OPTIONS: {
  id: GuideScrollSpeed;
  label: string;
  intervalMs: number;
}[] = [
  { id: 0, label: '0 (Fastest)', intervalMs: 15 },
  { id: 1, label: '1 (Very Fast)', intervalMs: 26 },
  { id: 2, label: '2 (Fast)', intervalMs: 38 },
  { id: 3, label: '3 (Default)', intervalMs: 55 },
  { id: 4, label: '4 (Moderate)', intervalMs: 78 },
  { id: 5, label: '5 (Slow)', intervalMs: 105 },
  { id: 6, label: '6 (Slower)', intervalMs: 140 },
  { id: 7, label: '7 (Slowest)', intervalMs: 185 },
];

export function normalizeGuideScrollSpeed(value: unknown): GuideScrollSpeed {
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 7
  ) {
    return value as GuideScrollSpeed;
  }
  return 3;
}

export function getGuideScrollIntervalMs(speed: GuideScrollSpeed): number {
  return (
    GUIDE_SCROLL_SPEED_OPTIONS.find((opt) => opt.id === speed)?.intervalMs ?? 55
  );
}

export const DEFAULT_WEATHER3_CONFIG: Weather3Config = {
  useWeatherStar4000Plus: false,
  useMyLocation: false,
  severeWeatherAlerts: false,
  temperatureUnit: 'C',
  timeFormat: '12h',
};

export const SHADOW_MASK_TYPE_OPTIONS: Array<{
  id: ShadowMaskType;
  label: string;
}> = [
  { id: 'aperture_grille', label: 'Aperture Grille' },
  { id: 'slot_mask', label: 'Slot Mask' },
  { id: 'dot_mask', label: 'Dot Mask' },
];

export function normalizeShadowMaskType(value: unknown): ShadowMaskType {
  if (
    value === 'aperture_grille' ||
    value === 'slot_mask' ||
    value === 'dot_mask'
  ) {
    return value;
  }
  return 'aperture_grille';
}

export const SCREEN_BEZEL_TYPE_OPTIONS: Array<{
  id: ScreenBezelType;
  label: string;
}> = [
  { id: 'cylindrical', label: 'Cylindrical' },
  { id: 'flat', label: 'Flat' },
];

export function normalizeScreenBezelType(value: unknown): ScreenBezelType {
  if (value === 'cylindrical' || value === 'flat') {
    return value;
  }
  return 'cylindrical';
}

export const DEFAULT_VHS_EFFECTS: VhsEffectsConfig = {
  fxBlur: false,
  fxNoise: false,
  fxScanlines: false,
  fxShadowMask: false,
  fxScreenBezel: false,
  screenBezelType: 'cylindrical',
  shadowMaskType: 'aperture_grille',
  osdOverlay: true,
  osdPinned: false,
  transponderTopLogo: true,
  aspectRatio: 'fit',
  transponderMode: 'classic_crt',
  osdStyle: 'receiver',
  osdDisplayDuration: 5,
  epgChannelMode: 'numbers_logos',
  epgDetailed: true,
  titleFont: 'default',
  bodyFont: 'default',
  restartVideoStream: false,
  forceLandscapeFullscreen: false,
  groupsVideos: DEFAULT_GROUPS_VIDEOS,
  videoBinding: 'name',
  fullscreenAspectRatio: 'fit',
  windowAspectRatio: 'fit',
  decoderMode: 'prefer_hardware',
  showFullscreenClock: true,
  fullscreenClockPosition: 'top_left',
  textSize: 'normal',
  screenScale: 'normal',
  activeEpgLimit: 2,
  language: 'auto',
  weather3: DEFAULT_WEATHER3_CONFIG,
  guideScrollSpeed: 3,
  guidePlaylistId: 'all',
  epgJrPrevueStyle: false,
};

export const MAX_ACTIVE_EPG_LIMIT = 20;

export function normalizeActiveEpgLimit(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 2;
  return Math.max(0, Math.min(MAX_ACTIVE_EPG_LIMIT, Math.round(num)));
}

export function normalizeOsdDisplayDuration(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 5;
  return Math.max(1, Math.min(10, Math.round(num)));
}

export function resolveSkinForMode(
  baseSkin: ReceiverSkin,
  resolvedMode: 'dark' | 'light'
): ReceiverSkin {
  if (resolvedMode === 'dark') {
    return baseSkin;
  }

  switch (baseSkin.id) {
    case 'retro':
      return {
        ...baseSkin,
        appBg: '#EAF0FA',
        panelBg: '#FFFFFF',
        headerBg: '#D8E4F8',
        headerGradient: 'linear-gradient(90deg, #DBEAFE 0%, #BFDBFE 55%, #DBEAFE 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#F1F5FC',
        border: '#476BB0',
        accent: '#B45309',
        accentText: '#FFFFFF',
        textPrimary: '#0F172A',
        textMuted: '#475569',
        programBlockPalette: ['#DBEAFE', '#FEE2E2', '#DCFCE7', '#F3E8FF', '#CCFBF1'],
      };

    case 'vintage':
      return {
        ...baseSkin,
        appBg: '#E6E9ED',
        panelBg: '#F1F3F5',
        headerBg: '#D6DCE3',
        headerGradient: 'linear-gradient(90deg, #DCE1E8 0%, #CBD5E1 55%, #DCE1E8 100%)',
        cellBg: '#F8FAFC',
        cellAltBg: '#EDF0F4',
        border: '#64748B',
        accent: '#C0392B',
        accentText: '#FFFFFF',
        textPrimary: '#1E293B',
        textMuted: '#475569',
        infoPanelBg: '#F4ECD8',
        infoPanelText: '#2A2218',
        infoPanelMuted: '#635340',
      };

    case 'premium':
      return {
        ...baseSkin,
        appBg: '#F3F4F6',
        panelBg: '#FFFFFF',
        headerBg: '#E5E7EB',
        headerGradient: 'linear-gradient(90deg, #E5E7EB 0%, #D1D5DB 55%, #E5E7EB 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#F9FAFB',
        border: '#9CA3AF',
        accent: '#18181B',
        accentText: '#FFFFFF',
        textPrimary: '#111827',
        textMuted: '#4B5563',
        infoPanelBg: '#F9FAFB',
        infoPanelText: '#111827',
        infoPanelMuted: '#4B5563',
      };

    case 'rad_lad':
      return {
        ...baseSkin,
        appBg: '#ECF7EE',
        panelBg: '#FFFFFF',
        headerBg: '#D1F0D7',
        headerGradient: 'linear-gradient(90deg, #DCFCE7 0%, #BBF7D0 55%, #DCFCE7 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#F2FBF4',
        border: '#16A34A',
        accent: '#15803D',
        accentText: '#FFFFFF',
        textPrimary: '#052E16',
        textMuted: '#166534',
        terminalGlow: false,
      };

    case 'classic':
      return {
        ...baseSkin,
        appBg: '#E8EFFC',
        panelBg: '#FFFFFF',
        headerBg: '#D0DFFB',
        headerGradient: 'linear-gradient(90deg, #DBEAFE 0%, #BFDBFE 55%, #DBEAFE 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#F2F6FE',
        border: '#2563EB',
        accent: '#CA8A04',
        accentText: '#0F172A',
        textPrimary: '#0F172A',
        textMuted: '#334155',
      };

    case 'modern':
      return {
        ...baseSkin,
        appBg: '#F1F5F9',
        panelBg: '#FFFFFF',
        headerBg: '#E2E8F0',
        headerGradient: 'linear-gradient(90deg, #E2E8F0 0%, #CBD5E1 55%, #E2E8F0 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#F8FAFC',
        border: '#94A3B8',
        accent: '#2563EB',
        accentText: '#FFFFFF',
        textPrimary: '#0F172A',
        textMuted: '#475569',
      };

    case 'cable_box':
      return {
        ...baseSkin,
        appBg: '#EAEFF5',
        panelBg: '#FFFFFF',
        headerBg: '#DAE3EE',
        headerGradient: 'linear-gradient(90deg, #E2E8F0 0%, #CBD5E1 55%, #E2E8F0 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#F3F6FA',
        border: '#64748B',
        accent: '#0284C7',
        accentText: '#FFFFFF',
        textPrimary: '#0F172A',
        textMuted: '#475569',
      };

    case 'midnight_blue':
      return {
        ...baseSkin,
        appBg: '#E7EEFA',
        panelBg: '#FFFFFF',
        headerBg: '#D3E0F6',
        headerGradient: 'linear-gradient(90deg, #DBEAFE 0%, #BFDBFE 55%, #DBEAFE 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#EFF4FC',
        border: '#3B66B3',
        accent: '#1D4ED8',
        accentText: '#FFFFFF',
        textPrimary: '#0F172A',
        textMuted: '#475569',
        programBlockPalette: ['#E0ECFF', '#D6E4FA', '#E5EEFC', '#DCE8FB', '#D1E0F8'],
      };

    case 'glass':
      return {
        ...baseSkin,
        appBg: '#E0EAFF',
        appBackdrop:
          'radial-gradient(circle at 15% 15%, #BFDBFE 0%, #E2E8F0 48%, #DDD6FE 100%)',
        panelBg: 'rgba(255, 255, 255, 0.58)',
        headerBg: 'rgba(255, 255, 255, 0.68)',
        headerGradient:
          'linear-gradient(90deg, rgba(255, 255, 255, 0.72) 0%, rgba(226, 232, 240, 0.58) 55%, rgba(255, 255, 255, 0.72) 100%)',
        cellBg: 'rgba(255, 255, 255, 0.48)',
        cellAltBg: 'rgba(241, 245, 249, 0.44)',
        border: 'rgba(51, 65, 85, 0.24)',
        accent: '#0284C7',
        accentText: '#FFFFFF',
        textPrimary: '#0F172A',
        textMuted: '#334155',
        infoPanelBg: 'rgba(255, 255, 255, 0.68)',
        infoPanelText: '#0F172A',
        infoPanelMuted: '#334155',
      };

    case 'retrovue':
      return {
        ...baseSkin,
        appBg: '#F3EFE6',
        panelBg: '#FFFDF8',
        headerBg: '#EAE2D0',
        headerGradient: 'linear-gradient(90deg, #EFE7D6 0%, #E0D4B8 55%, #EFE7D6 100%)',
        cellBg: '#FFFDF8',
        cellAltBg: '#F7F3E9',
        border: '#8C7A52',
        accent: '#B45309',
        accentText: '#FFFFFF',
        textPrimary: '#1C1917',
        textMuted: '#57534E',
      };

    case 'doppler':
      return {
        ...baseSkin,
        appBg: '#ECEBFF',
        panelBg: '#FFFFFF',
        headerBg: '#DCD9FC',
        headerGradient: 'linear-gradient(90deg, #E0E7FF 0%, #C7D2FE 55%, #E0E7FF 100%)',
        cellBg: '#FFFFFF',
        cellAltBg: '#F4F3FF',
        border: '#4F46E5',
        accent: '#CA8A04',
        accentText: '#1E1B4B',
        textPrimary: '#1E1B4B',
        textMuted: '#4338CA',
      };

    default:
      return baseSkin;
  }
}

export const BUILT_IN_SKIN_IDS: BuiltInSkinId[] = Object.keys(RECEIVER_SKINS) as BuiltInSkinId[];

export const DEFAULT_CONTENT_TYPE_COLORS: ContentTypeColors = {
  movie: '#7C2D12',
  news: '#1E3A8A',
  sports: '#14532D',
  kids: '#581C87',
  documentary: '#0F4C5C',
  entertainment: '#3B2F63',
  weather: '#0369A1',
};

export const LIGHT_CONTENT_TYPE_COLORS: ContentTypeColors = {
  movie: '#FEE2E2',
  news: '#DBEAFE',
  sports: '#DCFCE7',
  kids: '#F3E8FF',
  documentary: '#CCFBF1',
  entertainment: '#EDE9FE',
  weather: '#E0F2FE',
};

export interface EpisodeCodeFormatOption {
  id: EpisodeCodeFormat;
  label: string;
  example: string;
}

export const EPISODE_CODE_FORMAT_OPTIONS: EpisodeCodeFormatOption[] = [
  { id: 's01e01', label: 'S01E01 (Padded)', example: 'S01E05' },
  { id: 's1e1', label: 'S1E1 (Compact)', example: 'S1E5' },
  { id: '1x01', label: '1x01 (Classic)', example: '1x05' },
  { id: 'dot', label: 'S1 · E1 (Spaced)', example: 'S1 · E5' },
  { id: 'hidden', label: 'Hidden', example: 'Title only' },
];

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function byteToHex(n: number): string {
  return clampByte(n).toString(16).padStart(2, '0').toUpperCase();
}

export function normalizeHexInput(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned) || /^[0-9a-fA-F]{8}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function parseColorToRgba(color: string): RgbaColor | null {
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-fA-F]+)$/.exec(trimmed);
  if (hexMatch) {
    const raw = hexMatch[1];
    if (raw.length === 3) {
      return {
        r: parseInt(raw[0] + raw[0], 16),
        g: parseInt(raw[1] + raw[1], 16),
        b: parseInt(raw[2] + raw[2], 16),
        a: 1,
      };
    }
    if (raw.length === 6) {
      return {
        r: parseInt(raw.slice(0, 2), 16),
        g: parseInt(raw.slice(2, 4), 16),
        b: parseInt(raw.slice(4, 6), 16),
        a: 1,
      };
    }
    if (raw.length === 8) {
      // #AARRGGBB (Alpha first)
      return {
        a: parseInt(raw.slice(0, 2), 16) / 255,
        r: parseInt(raw.slice(2, 4), 16),
        g: parseInt(raw.slice(4, 6), 16),
        b: parseInt(raw.slice(6, 8), 16),
      };
    }
  }
  const rgbaMatch =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(
      trimmed
    );
  if (rgbaMatch) {
    return {
      r: clampByte(Number(rgbaMatch[1])),
      g: clampByte(Number(rgbaMatch[2])),
      b: clampByte(Number(rgbaMatch[3])),
      a: rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbaMatch[4]))) : 1,
    };
  }
  return null;
}

export function rgbaToHexColor(rgba: RgbaColor, forceAlpha = false): string {
  const rgb = `${byteToHex(rgba.r)}${byteToHex(rgba.g)}${byteToHex(rgba.b)}`;
  if (!forceAlpha && rgba.a >= 0.996) {
    return `#${rgb}`;
  }
  return `#${byteToHex(rgba.a * 255)}${rgb}`;
}

export function cssColorToHex(color: string | undefined, fallback = '#000000'): string {
  if (!color) return fallback;
  const parsed = parseColorToRgba(color);
  if (!parsed) return fallback;
  return rgbaToHexColor(parsed);
}

export function hexColorToCss(color: string | undefined, fallback = '#000000'): string {
  if (!color) return fallback;
  const parsed = parseColorToRgba(color);
  if (!parsed) return color;
  if (parsed.a >= 0.996) {
    return `#${byteToHex(parsed.r)}${byteToHex(parsed.g)}${byteToHex(parsed.b)}`;
  }
  return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${Number(parsed.a.toFixed(3))})`;
}

export function applyOpacityToColor(color: string, opacityPct: number): string {
  const factor = Math.max(0, Math.min(100, opacityPct)) / 100;
  const parsed = parseColorToRgba(color);
  if (!parsed) return color;
  const finalAlpha = Math.max(0, Math.min(1, parsed.a * factor));
  return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${Number(finalAlpha.toFixed(3))})`;
}

export function adjustColorContrast(color: string, contrastPct: number): string {
  if (contrastPct === 100) return hexColorToCss(color, color);
  const parsed = parseColorToRgba(color);
  if (!parsed) return color;
  const factor = Math.max(0.4, Math.min(1.8, contrastPct / 100));
  const adjustChannel = (c: number) => clampByte((c - 128) * factor + 128);
  const r = adjustChannel(parsed.r);
  const g = adjustChannel(parsed.g);
  const b = adjustChannel(parsed.b);
  if (parsed.a >= 0.996) {
    return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
  }
  return `rgba(${r}, ${g}, ${b}, ${Number(parsed.a.toFixed(3))})`;
}

export function buildDepthBevelShadow(depthPct: number): string {
  const clamped = Math.max(0, Math.min(150, depthPct));
  if (clamped <= 2) {
    return 'none';
  }
  const t = clamped / 60;
  const topHighlight = Math.min(0.45, 0.22 * t).toFixed(2);
  const bottomEdge = Math.min(0.88, 0.55 * t).toFixed(2);
  const dropBlur = Math.round(6 * t);
  const dropY = Math.max(1, Math.round(3 * t));
  const dropAlpha = Math.min(0.62, 0.28 * t).toFixed(2);
  const bottomSpread = clamped >= 95 ? 2 : 1;
  return `inset 1px 1px 0 rgba(255, 255, 255, ${topHighlight}), inset -${bottomSpread}px -${bottomSpread}px 0 rgba(0, 0, 0, ${bottomEdge}), 0 ${dropY}px ${dropBlur}px rgba(0, 0, 0, ${dropAlpha})`;
}

export function formatEpisodeInfoForDisplay(
  episodeInfo: string | undefined,
  format: EpisodeCodeFormat = 's01e01'
): string | undefined {
  if (!episodeInfo) return undefined;
  const trimmed = episodeInfo.trim();
  if (!trimmed) return undefined;

  const seMatch = /^\s*S(\d+)\s*E(\d+)(.*)$/i.exec(trimmed);
  if (seMatch) {
    const sNum = parseInt(seMatch[1], 10);
    const eNum = parseInt(seMatch[2], 10);
    const rest = seMatch[3] ?? '';
    if (format === 'hidden') {
      const cleanedRest = rest.replace(/^\s*[·\-–|:]+\s*/, '').trim();
      return cleanedRest || undefined;
    }
    let code = `S${String(sNum).padStart(2, '0')}E${String(eNum).padStart(2, '0')}`;
    if (format === 's1e1') code = `S${sNum}E${eNum}`;
    else if (format === '1x01') code = `${sNum}x${String(eNum).padStart(2, '0')}`;
    else if (format === 'dot') code = `S${sNum} · E${eNum}`;
    return `${code}${rest}`;
  }

  if (format === 'hidden') {
    const eOnly = /^\s*E(\d+)\s*(?:[·\-–|:]+\s*)?(.*)$/i.exec(trimmed);
    if (eOnly) {
      return eOnly[2].trim() || undefined;
    }
  }
  return trimmed;
}

export function getContentTypeColorForCategory(
  category: string,
  colors: ContentTypeColors
): string | null {
  const lower = category.toLowerCase();
  if (lower.includes('movie') || lower.includes('cinema') || lower.includes('film')) {
    return colors.movie;
  }
  if (lower.includes('news') || lower.includes('finance') || lower.includes('world')) {
    return colors.news;
  }
  if (lower.includes('sport') || lower.includes('athlet') || lower.includes('racing')) {
    return colors.sports;
  }
  if (
    lower.includes('kid') ||
    lower.includes('child') ||
    lower.includes('animat') ||
    lower.includes('family') ||
    lower.includes('cartoon')
  ) {
    return colors.kids;
  }
  if (
    lower.includes('doc') ||
    lower.includes('science') ||
    lower.includes('nature') ||
    lower.includes('history') ||
    lower.includes('tech')
  ) {
    return colors.documentary;
  }
  if (lower.includes('weather') || lower.includes('forecast') || lower.includes('climate')) {
    return colors.weather;
  }
  if (
    lower.includes('entertain') ||
    lower.includes('comedy') ||
    lower.includes('drama') ||
    lower.includes('music') ||
    lower.includes('showcase')
  ) {
    return colors.entertainment;
  }
  return null;
}

export function buildDefaultOverlayColors(skin: ReceiverSkin): ThemeOverlayColors {
  return {
    classicOverlayBg: '#CC020612',
    classicChannelShadow: '#E6000000',
    classicOsdText: cssColorToHex(skin.osdColor, '#FACC15'),
    classicProgressFill: cssColorToHex(skin.accent, '#F59E0B'),
    satelliteOverlayBg: '#EB09142B',
    satelliteOverlayBorder: cssColorToHex(skin.accent, '#F59E0B'),
    satelliteOverlayAccent: cssColorToHex(skin.accent, '#F59E0B'),
    satelliteOverlayText: '#F8FAFC',
    lineupOverlayBg: '#EB0C1222',
    lineupOverlayBorder: cssColorToHex(skin.border, '#345CA3'),
    lineupOverlayNow: cssColorToHex(skin.accent, '#F59E0B'),
    lineupOverlayText: '#F8FAFC',
    receiverOverlayBg: '#F00F172A',
    receiverInfoBg: cssColorToHex(skin.infoPanelBg || skin.panelBg, '#1E293B'),
    receiverOverlayBorder: cssColorToHex(skin.border, '#345CA3'),
    receiverOverlayAccent: cssColorToHex(skin.accent, '#F59E0B'),
    crtOverlayColor: '#4ADE80',
    crtOverlayShadow: '#CC000000',
    basicCableBadgeBg: cssColorToHex(skin.accent, '#F59E0B'),
    basicCableBadgeText: cssColorToHex(skin.accentText, '#081124'),
    basicCableBandBg: '#EB0B132B',
    basicCableText: '#F8FAFC',
  };
}

export function getDefaultThemeSettings(
  baseSkin: ReceiverSkin,
  resolvedMode: 'dark' | 'light'
): ThemeSettings {
  const isLight = resolvedMode === 'light';
  return {
    selectedSurface: cssColorToHex(baseSkin.headerBg, '#163166'),
    guideChannelBg: cssColorToHex(baseSkin.cellAltBg, '#0C1D40'),
    guideProgramBg: cssColorToHex(baseSkin.cellBg, '#122854'),
    guideActiveProgramBg: cssColorToHex(baseSkin.accent, '#F59E0B'),
    guidePlayheadColor: cssColorToHex(baseSkin.accent, '#F59E0B'),
    statusLive: '#22C55E',
    statusWarning: '#F59E0B',
    statusError: '#EF4444',
    statusInfo: '#38BDF8',
    contentTypeColorsEnabled: Boolean(baseSkin.programBlockPalette?.length),
    contentTypeColors: isLight
      ? { ...LIGHT_CONTENT_TYPE_COLORS }
      : { ...DEFAULT_CONTENT_TYPE_COLORS },
    overlayColors: buildDefaultOverlayColors(baseSkin),
    guideFont: 'default',
    guideFontSize: 100,
    infoPanelFontSize: 100,
    overlayFont: 'default',
    overlayBandOpacity: 92,
    overlaySize: 100,
    classicChannelNumberShadow: true,
    primaryColorContrast: 100,
    secondaryColorContrast: 100,
    fontColorContrast: 100,
    timeIndicatorOpacity: 100,
    guideRowsDesktop: 5,
    guideRowsMobile: 10,
    programCellGaps: false,
    roundedProgramCells: Boolean(baseSkin.roundedCards),
    staticOverlayOpacity: 0,
    appScanlinesOpacity: baseSkin.uiScanlines ? 28 : 0,
    glassEffect: Boolean(baseSkin.glassEffect),
    depthEffect: 60,
    episodeCodeFormat: 's01e01',
  };
}

export function applyThemeOverrideToSkin(
  modeSkin: ReceiverSkin,
  resolvedMode: 'dark' | 'light',
  override?: ThemeOverridePayload,
  customMeta?: { id: string; name: string; baseTemplateId: BuiltInSkinId }
): ReceiverSkin {
  const defaultTheme = getDefaultThemeSettings(modeSkin, resolvedMode);

  const mergedTheme: ThemeSettings = {
    ...defaultTheme,
    ...(override ?? {}),
    contentTypeColors: {
      ...defaultTheme.contentTypeColors,
      ...(override?.contentTypeColors ?? {}),
    },
    overlayColors: {
      ...defaultTheme.overlayColors,
      ...(override?.overlayColors ?? {}),
    },
  };

  const pContrast = mergedTheme.primaryColorContrast;
  const sContrast = mergedTheme.secondaryColorContrast;
  const fContrast = mergedTheme.fontColorContrast;

  const rawAppBg = override?.appBg ?? modeSkin.appBg;
  const rawPanelBg = override?.panelBg ?? modeSkin.panelBg;
  const rawHeaderBg = override?.headerBg ?? modeSkin.headerBg;
  const rawCellBg = override?.cellBg ?? modeSkin.cellBg;
  const rawCellAltBg = override?.cellAltBg ?? modeSkin.cellAltBg;
  const rawBorder = override?.border ?? modeSkin.border;
  const rawAccent = override?.accent ?? modeSkin.accent;
  const rawAccentText = override?.accentText ?? modeSkin.accentText;
  const rawSecondary = override?.secondary ?? modeSkin.secondary;
  const rawTextPrimary = override?.textPrimary ?? modeSkin.textPrimary;
  const rawTextMuted = override?.textMuted ?? modeSkin.textMuted;
  const rawOsdColor = override?.osdColor ?? modeSkin.osdColor;
  const rawInfoPanelBg = override?.infoPanelBg ?? modeSkin.infoPanelBg ?? rawPanelBg;
  const rawInfoPanelText = override?.infoPanelText ?? modeSkin.infoPanelText ?? rawTextPrimary;
  const rawInfoPanelMuted = override?.infoPanelMuted ?? modeSkin.infoPanelMuted ?? rawTextMuted;

  const appBgCss = adjustColorContrast(rawAppBg, pContrast);
  const panelBgCss = adjustColorContrast(rawPanelBg, pContrast);
  const headerBgCss = adjustColorContrast(rawHeaderBg, pContrast);
  const cellBgCss = adjustColorContrast(rawCellBg, pContrast);
  const cellAltBgCss = adjustColorContrast(rawCellAltBg, pContrast);
  const borderCss = adjustColorContrast(rawBorder, sContrast);
  const accentCss = adjustColorContrast(rawAccent, pContrast);
  const accentTextCss = adjustColorContrast(rawAccentText, fContrast);
  const secondaryCss = adjustColorContrast(rawSecondary, sContrast);
  const textPrimaryCss = adjustColorContrast(rawTextPrimary, fContrast);
  const textMutedCss = adjustColorContrast(rawTextMuted, fContrast);
  const osdColorCss = adjustColorContrast(rawOsdColor, fContrast);

  // If user customized headerBg/panelBg, derive a matching gradient cleanly
  const headerGradient =
    override?.headerBg || override?.panelBg || pContrast !== 100
      ? `linear-gradient(90deg, ${panelBgCss} 0%, ${headerBgCss} 55%, ${panelBgCss} 100%)`
      : modeSkin.headerGradient;

  // Apply glass translucency boost when glassEffect is enabled on a theme that didn't already use alpha
  const effectivePanelBg =
    mergedTheme.glassEffect && !panelBgCss.startsWith('rgba')
      ? applyOpacityToColor(panelBgCss, 76)
      : panelBgCss;
  const effectiveCellBg =
    mergedTheme.glassEffect && !cellBgCss.startsWith('rgba')
      ? applyOpacityToColor(cellBgCss, 68)
      : cellBgCss;
  const effectiveCellAltBg =
    mergedTheme.glassEffect && !cellAltBgCss.startsWith('rgba')
      ? applyOpacityToColor(cellAltBgCss, 60)
      : cellAltBgCss;

  return {
    ...modeSkin,
    id: customMeta ? customMeta.id : modeSkin.id,
    name: customMeta ? customMeta.name : override?.name || modeSkin.name,
    isCustom: Boolean(customMeta),
    baseTemplateId: customMeta?.baseTemplateId,
    appBg: appBgCss,
    appBackdrop: override?.appBg ? undefined : modeSkin.appBackdrop,
    panelBg: effectivePanelBg,
    headerBg: headerBgCss,
    headerGradient,
    cellBg: effectiveCellBg,
    cellAltBg: effectiveCellAltBg,
    border: borderCss,
    accent: accentCss,
    accentText: accentTextCss,
    secondary: secondaryCss,
    textPrimary: textPrimaryCss,
    textMuted: textMutedCss,
    osdColor: osdColorCss,
    infoPanelBg: hexColorToCss(rawInfoPanelBg, effectivePanelBg),
    infoPanelText: adjustColorContrast(rawInfoPanelText, fContrast),
    infoPanelMuted: adjustColorContrast(rawInfoPanelMuted, fContrast),
    roundedCards: mergedTheme.roundedProgramCells,
    glassEffect: mergedTheme.glassEffect,
    uiScanlines: mergedTheme.appScanlinesOpacity > 0,
    theme: {
      ...mergedTheme,
      selectedSurface: hexColorToCss(mergedTheme.selectedSurface, headerBgCss),
      guideChannelBg: hexColorToCss(mergedTheme.guideChannelBg, effectiveCellAltBg),
      guideProgramBg: hexColorToCss(mergedTheme.guideProgramBg, effectiveCellBg),
      guideActiveProgramBg: hexColorToCss(mergedTheme.guideActiveProgramBg, accentCss),
      guidePlayheadColor: hexColorToCss(mergedTheme.guidePlayheadColor, accentCss),
    },
  };
}

export function resolveThemeSkin(
  skinId: SkinId,
  resolvedMode: 'dark' | 'light',
  customThemes: CustomThemeDefinition[] = [],
  themeOverrides: Record<string, ThemeOverridePayload> = {}
): ReceiverSkin {
  const custom = customThemes.find((ct) => ct.id === skinId);
  if (custom) {
    const baseTemplate = RECEIVER_SKINS[custom.baseTemplateId] ?? RECEIVER_SKINS.retro;
    const modeBase = resolveSkinForMode(baseTemplate, resolvedMode);
    return applyThemeOverrideToSkin(modeBase, resolvedMode, custom, {
      id: custom.id,
      name: custom.name,
      baseTemplateId: custom.baseTemplateId,
    });
  }
  const builtIn = RECEIVER_SKINS[skinId as BuiltInSkinId] ?? RECEIVER_SKINS.retro;
  const modeBase = resolveSkinForMode(builtIn, resolvedMode);
  const override = themeOverrides[builtIn.id];
  return applyThemeOverrideToSkin(modeBase, resolvedMode, override);
}

