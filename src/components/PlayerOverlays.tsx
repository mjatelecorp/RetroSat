import React from 'react';
import {
  AudioLines,
  Captions,
  Film,
  Info,
  Maximize,
  Minimize,
  MoreVertical,
  Pause,
  Play,
  RotateCw,
  Star,
} from 'lucide-react';
import type {
  AppLanguage,
  Channel,
  EpgProgram,
  FontPresetId,
  ReceiverSkin,
  TransponderMode,
  VhsEffectsConfig,
} from '../types/iptv';
import {
  OSD_DEFAULT_FONTS,
  TRANSPONDER_DEFAULT_FONTS,
  applyOpacityToColor,
  buildDefaultOverlayColors,
  hexColorToCss,
} from '../constants/themes';
import { resolveFontFamily, useCustomFonts } from '../utils/customFonts';
import { formatBroadcastTime, formatClockSeconds } from '../utils/epgLookup';
import { createTranslator } from '../i18n/translations';
import { SkinStripeBar } from './ReceiverSkinGraphics';

const ChannelLogoBox: React.FC<{
  channel: Channel;
  osdLogoFailed: boolean;
  onOsdLogoError?: () => void;
  sizeClass?: string;
}> = ({
  channel,
  osdLogoFailed,
  onOsdLogoError,
  sizeClass = 'w-11 h-10 sm:w-14 sm:h-12',
}) => {
  if (!channel.logo || osdLogoFailed) {
    return null;
  }
  return (
    <img
      src={channel.logo}
      alt={`${channel.name} logo`}
      referrerPolicy="no-referrer"
      onError={onOsdLogoError}
      className={`${sizeClass} shrink-0 object-contain`}
    />
  );
};

interface TransponderAcquisitionOverlayProps {
  mode: TransponderMode;
  channel: Channel;
  skin: ReceiverSkin;
  nowMs: number;
  showTopLogo: boolean;
  titleFont?: FontPresetId;
  bodyFont?: FontPresetId;
  osdLogoFailed?: boolean;
  language?: AppLanguage;
  onOsdLogoError?: () => void;
}

export const TransponderAcquisitionOverlay: React.FC<TransponderAcquisitionOverlayProps> = ({
  mode,
  channel,
  skin,
  nowMs,
  showTopLogo,
  titleFont = 'default',
  bodyFont = 'default',
  osdLogoFailed = false,
  language = 'en',
  onOsdLogoError,
}) => {
  const tr = createTranslator(language);
  const chLabel = `${tr('common.ch')} ${String(channel.number).padStart(3, '0')}`;
  const pulseOn = Math.floor(nowMs / 500) % 2 === 0;

  const customFonts = useCustomFonts();
  const defaults = TRANSPONDER_DEFAULT_FONTS[mode];
  const resolvedTitleFont =
    defaults.title === null
      ? undefined
      : resolveFontFamily(titleFont, defaults.title, customFonts);
  const resolvedBodyFont =
    defaults.body === null
      ? undefined
      : resolveFontFamily(bodyFont, defaults.body, customFonts);
  const resolvedBodySecondaryFont =
    defaults.bodySecondary != null
      ? resolveFontFamily(bodyFont, defaults.bodySecondary, customFonts)
      : resolvedBodyFont;

  const transponderFontVars =
    resolvedTitleFont && resolvedBodyFont
      ? ({
          '--font-pixel': resolvedTitleFont,
          '--font-osd': resolvedTitleFont,
          '--font-data': resolvedBodyFont,
        } as React.CSSProperties)
      : undefined;

  const renderChannelLogo = (sizeClass = 'w-14 h-12 sm:w-16 sm:h-14') =>
    showTopLogo ? (
      <ChannelLogoBox
        channel={channel}
        osdLogoFailed={osdLogoFailed}
        onOsdLogoError={onOsdLogoError}
        sizeClass={sizeClass}
      />
    ) : null;

  const topLogoBadge = renderChannelLogo();

  if (mode === 'static') {
    // Pure analog snow static (rendered by TvStaticCanvas beneath), with medium channel logo in the middle
    if (!showTopLogo) return null;
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-none select-none">
        {renderChannelLogo()}
      </div>
    );
  }

  if (mode === 'static_standby') {
    return (
      <div
        className="absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-none"
        style={transponderFontVars}
      >
        <div
          className="px-5 py-3 border-2 bg-black/85 shadow-2xl flex items-center gap-3.5 max-w-full"
          style={{ borderColor: skin.accent }}
        >
          {renderChannelLogo()}
          <div className="text-left min-w-0">
            <div
              className="font-pixel text-sm sm:text-base tracking-widest"
              style={{ color: skin.accent, opacity: pulseOn ? 1 : 0.45 }}
            >
              {tr('overlay.standby')}
            </div>
            <div className="font-osd text-xl sm:text-2xl text-white mt-0.5 leading-none font-semibold truncate">
              {chLabel} · {channel.name}
            </div>
            <div className="font-data text-[11px] text-slate-300 mt-1">
              {tr('overlay.acquiringSignal')}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'color_bars') {
    return (
      <div
        className="absolute inset-0 z-20 flex flex-col bg-black pointer-events-none select-none"
        style={transponderFontVars}
      >
        <div className="flex-1 grid grid-cols-7">
          <div className="bg-[#C0C0C0]" />
          <div className="bg-[#C0C000]" />
          <div className="bg-[#00C0C0]" />
          <div className="bg-[#00C000]" />
          <div className="bg-[#C000C0]" />
          <div className="bg-[#C00000]" />
          <div className="bg-[#0000C0]" />
        </div>
        <div className="h-[10%] grid grid-cols-7">
          <div className="bg-[#0000C0]" />
          <div className="bg-[#131313]" />
          <div className="bg-[#C000C0]" />
          <div className="bg-[#131313]" />
          <div className="bg-[#00C0C0]" />
          <div className="bg-[#131313]" />
          <div className="bg-[#C0C0C0]" />
        </div>
        <div className="h-[22%] grid grid-cols-12">
          <div className="col-span-2 bg-[#00214C]" />
          <div className="col-span-2 bg-[#FFFFFF]" />
          <div className="col-span-2 bg-[#32006A]" />
          <div className="col-span-3 bg-[#131313]" />
          <div className="col-span-1 bg-[#090909]" />
          <div className="col-span-1 bg-[#131313]" />
          <div className="col-span-1 bg-[#1F1F1F]" />
        </div>

        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="px-5 py-3 bg-black/88 border-2 border-white shadow-2xl flex items-center gap-3.5 max-w-full">
            {renderChannelLogo()}
            <div className="text-left min-w-0">
              <div className="font-pixel text-sm sm:text-lg text-amber-300 tracking-widest">
                {tr('overlay.standby')}
              </div>
              <div className="font-osd text-xl sm:text-2xl text-white mt-0.5 truncate">
                {chLabel} · {channel.name}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'standby_card') {
    return (
      <div
        className="absolute inset-0 z-20 flex items-center justify-center bg-[#181A1F] p-4 pointer-events-none select-none overflow-hidden"
        style={transponderFontVars}
      >
        <div
          className="relative w-full h-full max-w-[92%] max-h-[88%] border-2 border-[#D4CBB8] flex flex-col items-center justify-center text-center p-4"
          style={{
            background:
              'radial-gradient(circle at center, #2D313B 0%, #17191E 75%, #0D0E12 100%)',
          }}
        >
          <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full border-2 border-dashed border-[#E8DEC8]/45 flex items-center justify-center mb-2">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border border-[#E8DEC8]/70 flex flex-col items-center justify-center gap-1 p-1.5">
              {renderChannelLogo()}
              <span className="font-pixel text-[11px] sm:text-xs text-[#F4ECD8] leading-none">
                {chLabel}
              </span>
            </div>
          </div>
          <div className="font-pixel text-base sm:text-xl tracking-[0.2em] text-[#F4ECD8]">
            {tr('overlay.pleaseStandBy')}
          </div>
          <div className="font-data text-xs text-[#D4CBB8] mt-1.5">
            {chLabel} · {channel.name} · {tr('overlay.tuningTransponder')}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'channel_osd') {
    return (
      <div
        className="absolute inset-0 z-20 bg-black p-4 sm:p-6 flex flex-col justify-between pointer-events-none select-none"
        style={transponderFontVars}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {topLogoBadge}
            <div
              className="text-xl sm:text-2xl text-[#39FF14] tracking-wider leading-none"
              style={{ fontFamily: resolvedBodyFont }}
            >
              {tr('overlay.videoStereo')}
            </div>
          </div>
          <div
            className="text-right font-pixel leading-none"
            style={{
              color: '#39FF14',
              textShadow: '0 0 10px rgba(57, 255, 20, 0.55)',
            }}
          >
            <div className="text-xl sm:text-3xl">{tr('common.ch')} {String(channel.number).padStart(2, '0')}</div>
            <div className="text-xs sm:text-base mt-2 max-w-[200px] truncate">{channel.name}</div>
          </div>
        </div>
        <div
          className="flex items-center gap-2 text-xs text-[#39FF14]/85"
          style={{ fontFamily: resolvedBodySecondaryFont }}
        >
          <span
            className="w-2 h-2 rounded-full bg-[#39FF14]"
            style={{ opacity: pulseOn ? 1 : 0.2 }}
          />
          <span>{tr('overlay.lockingCarrier')}</span>
        </div>
      </div>
    );
  }

  if (mode === 'tuning_dial') {
    const dialStep = ((channel.number % 12) + 12) % 12;
    const angleDeg = dialStep * 30 - 150;
    const vhfTicks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
    return (
      <div
        className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 pointer-events-none select-none"
        style={{
          ...transponderFontVars,
          background:
            'radial-gradient(circle at center, #262930 0%, #14161B 70%, #090A0D 100%)',
        }}
      >
        <div className="flex items-center justify-center gap-4 sm:gap-8">
          <div className="w-14 sm:w-16 flex items-center justify-center shrink-0">
            {renderChannelLogo()}
          </div>

          <div className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-[#111318] border-4 border-[#5C6475] shadow-2xl flex items-center justify-center shrink-0">
            {vhfTicks.map((num, idx) => {
              const rad = ((idx * 30 - 90) * Math.PI) / 180;
              const r = 42;
              const x = 50 + r * Math.cos(rad);
              const y = 50 + r * Math.sin(rad);
              const activeTick = idx === dialStep;
              return (
                <span
                  key={num}
                  className="absolute font-data text-[10px] sm:text-xs font-bold -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                    color: activeTick ? '#FACC15' : '#CBD5E1',
                  }}
                >
                  {num}
                </span>
              );
            })}
            {/* Rotating Mechanical VHF Knob */}
            <div
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-b from-slate-600 to-slate-800 border-2 border-slate-400 shadow-inner flex items-center justify-center transition-transform duration-300"
              style={{ transform: `rotate(${angleDeg}deg)` }}
            >
              <div className="w-2 h-9 sm:h-11 bg-amber-400 rounded-full -translate-y-2 border border-black/40" />
            </div>
          </div>

          <div className="w-14 sm:w-16 flex items-center justify-center shrink-0">
            {renderChannelLogo()}
          </div>
        </div>
        <div className="mt-3 px-3 py-1 bg-black/75 border border-amber-400/50 font-pixel text-xs text-amber-300 max-w-full truncate">
          {tr('overlay.vhfTuner')} · {chLabel} · {channel.name}
        </div>
      </div>
    );
  }

  if (mode === 'station_slate') {
    return (
      <div
        className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-none select-none"
        style={{
          ...transponderFontVars,
          background: `linear-gradient(135deg, ${skin.appBg} 0%, ${skin.headerBg} 100%)`,
        }}
      >
        <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: skin.border }}>
          <span className="font-pixel text-xs" style={{ color: skin.accent }}>
            {tr('overlay.stationSlate')} · {skin.brandTag}
          </span>
          <span className="font-data text-xs sm:text-sm" style={{ color: skin.textPrimary }}>
            {formatClockSeconds(nowMs)}
          </span>
        </div>

        <div className="my-auto flex items-center justify-center gap-3.5 sm:gap-5 px-2 max-w-full">
          {renderChannelLogo()}
          <div className="text-left min-w-0">
            <div className="font-pixel text-xl sm:text-3xl leading-none" style={{ color: skin.accent }}>
              {chLabel}
            </div>
            <div className="font-osd text-2xl sm:text-3xl mt-1 leading-tight truncate" style={{ color: skin.textPrimary }}>
              {channel.name}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t pt-2 font-data text-xs" style={{ borderColor: skin.border, color: skin.textMuted }}>
          <span>{tr('overlay.feed', { format: channel.format.toUpperCase() })}</span>
          <span style={{ color: skin.accent }}>{tr('overlay.acquiringTransponder')}</span>
        </div>
      </div>
    );
  }

  if (mode === 'signal_search') {
    const pct = 48 + Math.round(((Math.sin(nowMs / 240) + 1) / 2) * 40);
    return (
      <div
        className="absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-none select-none"
        style={transponderFontVars}
      >
        <div
          className="w-full max-w-md bg-black/85 border-2 p-3.5 shadow-2xl flex items-center justify-between gap-3.5"
          style={{ borderColor: skin.accent }}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 font-pixel text-base sm:text-lg leading-none" style={{ color: skin.accent }}>
              <span className="truncate">{tr('overlay.signalSearch')} · {chLabel}</span>
              <span className="shrink-0">{tr('overlay.pctLock', { pct })}</span>
            </div>
            <div className="mt-2 h-3.5 w-full bg-slate-900 border border-white/25 p-0.5 flex gap-0.5">
              {Array.from({ length: 16 }).map((_, idx) => {
                const filled = ((idx + 1) / 16) * 100 <= pct;
                return (
                  <div
                    key={idx}
                    className="flex-1 h-full"
                    style={{
                      backgroundColor: filled
                        ? idx > 11
                          ? '#22C55E'
                          : skin.accent
                        : 'rgba(255,255,255,0.1)',
                    }}
                  />
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 font-data text-[11px] text-slate-300">
              <span className="truncate">{channel.name}</span>
              <span className="shrink-0">{tr('overlay.scanningTransponder')}</span>
            </div>
          </div>

          {renderChannelLogo()}
        </div>
      </div>
    );
  }

  // Default: 'classic_crt' — CRT scanlines with blinking STANDBY, channel number, and logo above channel name
  return (
    <div
      className="absolute inset-0 z-20 bg-[#05070B] crt-scanlines flex flex-col justify-between p-4 sm:p-6 pointer-events-none select-none"
      style={transponderFontVars}
    >
      <div className="flex items-start justify-between gap-4">
        <div
          className="font-osd text-2xl sm:text-4xl leading-none osd-shadow"
          style={{ color: skin.osdColor }}
        >
          {chLabel}
        </div>
        <div
          className="px-2.5 py-1 border font-pixel text-base sm:text-lg leading-none tracking-widest"
          style={{
            borderColor: skin.osdColor,
            color: skin.osdColor,
            opacity: pulseOn ? 1 : 0.25,
          }}
        >
          {tr('overlay.standby')}
        </div>
      </div>

      <div className="flex flex-col items-center text-center my-auto px-2 gap-1.5">
        {renderChannelLogo()}
        <div
          className="font-pixel text-xl sm:text-3xl leading-tight tracking-wider osd-shadow truncate max-w-full"
          style={{ color: skin.osdColor }}
        >
          {channel.name}
        </div>
        <div className="font-data text-xs text-slate-300">
          {tr('overlay.acquiringTransponder')}
        </div>
      </div>

      <div className="flex items-center justify-between font-data text-[11px] text-slate-400">
        <span>{tr('overlay.tunerSuffix', { format: channel.format.toUpperCase() })}</span>
        <span>{formatClockSeconds(nowMs)}</span>
      </div>
    </div>
  );
};

interface BroadcastOsdOverlayProps {
  channel: Channel;
  currentProgram?: EpgProgram;
  nextProgram?: EpgProgram;
  upcomingPrograms: EpgProgram[];
  skin: ReceiverSkin;
  effects: VhsEffectsConfig;
  nowMs: number;
  channelNumberInput: string;
  isPlaying: boolean;
  activeEngine: string;
  aspectShortLabel: string;
  osdLogoFailed: boolean;
  onOsdLogoError: () => void;
  progressPct: number;
  showAutoRotateButton?: boolean;
  autoRotateEnabled?: boolean;
  onToggleAutoRotate?: () => void;
  showUtilityControls?: boolean;
  isMoreMenuOpen?: boolean;
  isLandscape?: boolean;
  onToggleMoreMenu?: () => void;
  isFullscreen?: boolean;
  showInfoOverlay?: boolean;
  openTrackMenu?: 'subtitles' | 'audio' | 'video' | null;
  onTogglePlay?: () => void;
  onToggleInfo?: () => void;
  onToggleFavorite?: () => void;
  onToggleTrackMenu?: (kind: 'subtitles' | 'audio' | 'video') => void;
  onToggleFullscreen?: () => void;
}

export const BroadcastOsdOverlay: React.FC<BroadcastOsdOverlayProps> = ({
  channel,
  currentProgram,
  nextProgram,
  upcomingPrograms,
  skin,
  effects,
  nowMs,
  channelNumberInput,
  isPlaying,
  activeEngine,
  aspectShortLabel,
  osdLogoFailed,
  onOsdLogoError,
  progressPct,
  showAutoRotateButton = false,
  autoRotateEnabled = false,
  onToggleAutoRotate,
  showUtilityControls = false,
  isMoreMenuOpen = false,
  isLandscape = false,
  onToggleMoreMenu,
  isFullscreen = false,
  showInfoOverlay = false,
  openTrackMenu = null,
  onTogglePlay,
  onToggleInfo,
  onToggleFavorite,
  onToggleTrackMenu,
  onToggleFullscreen,
}) => {
  const tr = createTranslator(effects.language);
  const chTag = channelNumberInput
    ? tr('overlay.tuneTag', { digits: channelNumberInput.padEnd(3, '-') })
    : `${tr('common.ch')} ${String(channel.number).padStart(3, '0')}`;

  const theme = skin.theme;
  const overlayColors = theme?.overlayColors ?? buildDefaultOverlayColors(skin);
  const bandOpacity = theme?.overlayBandOpacity ?? 92;
  const overlayZoom = (theme?.overlaySize ?? 100) / 100;
  const infoPanelScale = (theme?.infoPanelFontSize ?? 100) / 100;
  const glassClass = theme?.glassEffect || skin.glassEffect ? 'skin-glass' : '';
  const roundedCards = Boolean(theme?.roundedProgramCells ?? skin.roundedCards);
  const showClassicShadow = theme?.classicChannelNumberShadow ?? true;

  const customFonts = useCustomFonts();
  const osdDefaults = OSD_DEFAULT_FONTS[effects.osdStyle] ?? OSD_DEFAULT_FONTS.receiver;
  const themeFontOverride =
    theme?.overlayFont && theme.overlayFont !== 'default' ? theme.overlayFont : null;
  const resolvedOsdTitleFont = resolveFontFamily(
    themeFontOverride ?? effects.titleFont,
    osdDefaults.title,
    customFonts
  );
  const resolvedOsdBodyFont = resolveFontFamily(
    themeFontOverride ?? effects.bodyFont,
    osdDefaults.body,
    customFonts
  );
  const osdFontVars = {
    '--font-pixel': resolvedOsdTitleFont,
    '--font-osd': resolvedOsdTitleFont,
    '--font-data': resolvedOsdBodyFont,
  } as React.CSSProperties;

  const classicShadowCss = showClassicShadow
    ? `2px 2px 0 ${hexColorToCss(overlayColors.classicChannelShadow, '#000000')}, -1px -1px 0 ${hexColorToCss(overlayColors.classicChannelShadow, '#000000')}`
    : 'none';

  const crtShadowCss = `2px 2px 0 ${hexColorToCss(overlayColors.crtOverlayShadow, '#000000')}, -1px -1px 0 ${hexColorToCss(overlayColors.crtOverlayShadow, '#000000')}`;

  const renderOsdControls = (opts: {
    accentColor: string;
    accentTextColor: string;
    borderColor: string;
    textColor: string;
    btnBg: string;
    className?: string;
    dividerColor?: string;
  }) => {
    const stopAll = (e: React.SyntheticEvent) => {
      e.stopPropagation();
    };
    const btnBase = `w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center border cursor-pointer transition-transform active:scale-95 shrink-0 ${
      roundedCards ? 'rounded' : ''
    }`;
    const activeStyle = {
      backgroundColor: opts.accentColor,
      borderColor: opts.accentColor,
      color: opts.accentTextColor,
    };
    const idleStyle = {
      backgroundColor: opts.btnBg,
      borderColor: opts.borderColor,
      color: opts.textColor,
    };

    return (
      <div
        onClick={stopAll}
        onTouchStart={stopAll}
        onTouchEnd={stopAll}
        className={`pointer-events-auto flex items-center justify-between gap-1.5 ${opts.className ?? ''}`}
        style={opts.dividerColor ? { borderColor: opts.dividerColor } : undefined}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay?.();
          }}
          aria-label={isPlaying ? tr('player.pauseAria') : tr('player.playAria')}
          title={isPlaying ? tr('player.pause') : tr('player.play')}
          className={btnBase}
          style={activeStyle}
        >
          {isPlaying ? (
            <Pause className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          ) : (
            <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          )}
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleInfo?.();
            }}
            aria-label={tr('player.infoBtnAria')}
            aria-pressed={showInfoOverlay}
            title={tr('player.infoBtnTitle')}
            className={btnBase}
            style={showInfoOverlay ? activeStyle : idleStyle}
          >
            <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite?.();
            }}
            aria-label={
              channel.isFavorite
                ? tr('dir.removeFromFavorites')
                : tr('dir.addToFavorites')
            }
            aria-pressed={Boolean(channel.isFavorite)}
            title={
              channel.isFavorite
                ? tr('dir.removeFromFavorites')
                : tr('dir.addToFavorites')
            }
            className={btnBase}
            style={channel.isFavorite ? activeStyle : idleStyle}
          >
            <Star
              className="w-3 h-3 sm:w-3.5 sm:h-3.5"
              fill={channel.isFavorite ? 'currentColor' : 'none'}
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleTrackMenu?.('subtitles');
            }}
            aria-label={tr('player.subtitles')}
            aria-pressed={openTrackMenu === 'subtitles'}
            title={tr('player.subtitles')}
            className={btnBase}
            style={openTrackMenu === 'subtitles' ? activeStyle : idleStyle}
          >
            <Captions className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleTrackMenu?.('audio');
            }}
            aria-label={tr('player.audioTracks')}
            aria-pressed={openTrackMenu === 'audio'}
            title={tr('player.audioTracks')}
            className={btnBase}
            style={openTrackMenu === 'audio' ? activeStyle : idleStyle}
          >
            <AudioLines className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleTrackMenu?.('video');
            }}
            aria-label={tr('player.videoTracks')}
            aria-pressed={openTrackMenu === 'video'}
            title={tr('player.videoTracks')}
            className={btnBase}
            style={openTrackMenu === 'video' ? activeStyle : idleStyle}
          >
            <Film className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFullscreen?.();
            }}
            aria-label={
              isFullscreen
                ? tr('player.normalScreenAria')
                : tr('player.fullscreenAria')
            }
            title={
              isFullscreen ? tr('player.normalScreen') : tr('player.fullscreen')
            }
            className={btnBase}
            style={idleStyle}
          >
            {isFullscreen ? (
              <Minimize className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            ) : (
              <Maximize className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            )}
          </button>
        </div>
      </div>
    );
  };

  const renderUtilityRow = (extraClass = '') => {
    const showMore = Boolean(showUtilityControls && onToggleMoreMenu);
    const showRotate = Boolean(showAutoRotateButton && onToggleAutoRotate);
    if (!showMore && !showRotate) return null;

    return (
      <div
        className={`flex items-center justify-end gap-1.5 pointer-events-auto ${extraClass}`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        {showMore && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMoreMenu?.();
            }}
            aria-expanded={isMoreMenuOpen}
            aria-label={tr('overlay.moreOptions')}
            title={tr('overlay.moreOptions')}
            className={`h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center border-2 stb-bevel cursor-pointer transition-transform active:scale-95 shadow-lg ${
              roundedCards ? 'rounded-lg' : ''
            }`}
            style={{
              backgroundColor: isMoreMenuOpen ? skin.accent : 'rgba(2, 6, 23, 0.88)',
              borderColor: isMoreMenuOpen ? skin.accent : skin.border,
              color: isMoreMenuOpen ? skin.accentText : skin.textPrimary,
            }}
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        )}

        {showRotate && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleAutoRotate?.();
            }}
            aria-pressed={autoRotateEnabled}
            aria-label={
              isLandscape ? tr('overlay.switchPortrait') : tr('overlay.switchLandscape')
            }
            title={
              isLandscape ? tr('overlay.switchPortrait') : tr('overlay.switchLandscape')
            }
            className={`h-8 sm:h-9 px-2.5 flex items-center justify-center gap-1.5 border-2 stb-bevel cursor-pointer transition-transform active:scale-95 shadow-lg ${
              roundedCards ? 'rounded-lg' : ''
            }`}
            style={{
              backgroundColor: autoRotateEnabled ? skin.accent : 'rgba(2, 6, 23, 0.88)',
              borderColor: autoRotateEnabled ? skin.accent : skin.border,
              color: autoRotateEnabled ? skin.accentText : skin.textPrimary,
            }}
          >
            <RotateCw className="w-3.5 h-3.5 shrink-0" />
            <span className="font-pixel text-[9px] leading-none tracking-wider whitespace-nowrap">
              {tr('overlay.auto')}-{tr('overlay.rotate')}
            </span>
          </button>
        )}
      </div>
    );
  };

  const renderOsdLayout = () => {
    // 1. CRT: Pure channel number & name at top-right, buttons along the bottom side, utility row below buttons
    if (effects.osdStyle === 'crt') {
      const crtColor = hexColorToCss(overlayColors.crtOverlayColor, '#4ADE80');
      return (
        <div
          className="absolute inset-0 z-30 pointer-events-none p-2 sm:p-4 flex flex-col justify-between overflow-hidden"
          style={osdFontVars}
        >
          <div className="flex items-start justify-end max-w-full">
            <div
              className="text-right leading-none max-w-full"
              style={{
                color: crtColor,
                textShadow: crtShadowCss,
                zoom: overlayZoom,
              }}
            >
              <div className="font-osd text-xl sm:text-3xl truncate">{chTag}</div>
              <div className="font-data text-xs sm:text-base mt-1.5 opacity-95 truncate">
                {channel.name}
              </div>
            </div>
          </div>

          <div className="w-full max-w-full" style={{ zoom: overlayZoom }}>
            {renderOsdControls({
              accentColor: crtColor,
              accentTextColor: '#050A06',
              borderColor: crtColor,
              textColor: crtColor,
              btnBg: 'rgba(0, 0, 0, 0.72)',
            })}
            {renderUtilityRow('mt-1.5')}
          </div>
        </div>
      );
    }

    // 2. Classic: Corner-anchored info with the timeline along the bottom, utility row above box
    if (effects.osdStyle === 'classic') {
      const classicTextColor = hexColorToCss(overlayColors.classicOsdText, skin.osdColor);
      const classicBandBg = applyOpacityToColor(
        overlayColors.classicOverlayBg,
        bandOpacity
      );
      const classicFill = hexColorToCss(overlayColors.classicProgressFill, skin.accent);
      return (
        <div
          className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-between p-2 sm:p-4 overflow-hidden"
          style={osdFontVars}
        >
          <div className="flex items-start justify-between gap-2 sm:gap-4 max-w-full" style={{ zoom: overlayZoom }}>
            <div
              className="font-osd text-lg sm:text-2xl leading-tight min-w-0"
              style={{ color: classicTextColor, textShadow: classicShadowCss }}
            >
              <div>{isPlaying ? tr('overlay.playOsd') : tr('overlay.pauseOsd')} · SP</div>
              <div className="text-base sm:text-xl opacity-90 truncate max-w-[60vw] sm:max-w-[320px]">
                {chTag} · {channel.name}
              </div>
            </div>
            <div
              className="text-right font-osd text-base sm:text-2xl leading-tight shrink-0"
              style={{ color: classicTextColor, textShadow: classicShadowCss }}
            >
              <div>{formatClockSeconds(nowMs)}</div>
              <div className="text-sm sm:text-lg opacity-90">
                {activeEngine} · {aspectShortLabel}
              </div>
            </div>
          </div>

          <div className="w-full max-w-full" style={{ zoom: overlayZoom }}>
            {renderUtilityRow('mb-1.5')}
            <div
              className={`border px-2.5 py-2 sm:px-3 w-full max-w-full overflow-hidden ${roundedCards ? 'rounded-lg' : ''} ${glassClass}`}
              style={{
                backgroundColor: classicBandBg,
                borderColor: skin.border,
              }}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span
                  className="font-osd text-base sm:text-xl truncate"
                  style={{ color: classicTextColor }}
                >
                  {currentProgram ? currentProgram.title : channel.name}
                </span>
                {currentProgram && (
                  <span className="font-data text-[10px] sm:text-[11px] text-slate-300 shrink-0">
                    {formatBroadcastTime(currentProgram.start)} –{' '}
                    {formatBroadcastTime(currentProgram.stop)}
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-slate-800/80 overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${currentProgram ? progressPct : 100}%`,
                    backgroundColor: classicFill,
                  }}
                />
              </div>
              {renderOsdControls({
                accentColor: classicFill,
                accentTextColor: skin.accentText,
                borderColor: skin.border,
                textColor: classicTextColor,
                btnBg: 'rgba(0, 0, 0, 0.45)',
                dividerColor: 'rgba(255, 255, 255, 0.14)',
                className: 'mt-1.5 pt-1.5 border-t',
              })}
            </div>
          </div>
        </div>
      );
    }

    // 3. Satellite: 2000s satellite-receiver banner across the top, utility row below box
    if (effects.osdStyle === 'satellite') {
      const satBg = applyOpacityToColor(overlayColors.satelliteOverlayBg, bandOpacity);
      const satBorder = hexColorToCss(overlayColors.satelliteOverlayBorder, skin.border);
      const satAccent = hexColorToCss(overlayColors.satelliteOverlayAccent, skin.accent);
      const satText = hexColorToCss(overlayColors.satelliteOverlayText, '#F8FAFC');
      return (
        <div
          className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-start p-2 sm:p-4 overflow-hidden"
          style={osdFontVars}
        >
          <div className="w-full max-w-full" style={{ zoom: overlayZoom }}>
            <div
              className={`border-2 overflow-hidden shadow-2xl w-full max-w-full ${
                roundedCards ? 'rounded-xl' : ''
              } ${glassClass}`}
              style={{
                backgroundColor: satBg,
                borderColor: satBorder,
              }}
            >
              <SkinStripeBar colors={skin.stripeColors} className="h-1" />
              <div className="px-2.5 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <ChannelLogoBox
                    channel={channel}
                    osdLogoFailed={osdLogoFailed}
                    onOsdLogoError={onOsdLogoError}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 sm:gap-2 font-pixel text-[11px] sm:text-sm truncate">
                      <span style={{ color: satAccent }}>{chTag}</span>
                      <span className="text-slate-400" aria-hidden="true">
                        /
                      </span>
                      <span className="truncate" style={{ color: satText }}>
                        {channel.name}
                      </span>
                    </div>
                    <div
                      className="font-osd text-base sm:text-2xl truncate leading-tight mt-0.5"
                      style={{ color: satText }}
                    >
                      {currentProgram
                        ? currentProgram.title
                        : tr('overlay.liveBroadcastSuffix', { group: channel.group })}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-osd text-lg sm:text-2xl leading-none" style={{ color: satAccent }}>
                    {formatClockSeconds(nowMs)}
                  </div>
                  {currentProgram && (
                    <div className="font-data text-[10px] sm:text-[11px] text-slate-300 mt-0.5 hidden sm:block">
                      {formatBroadcastTime(currentProgram.start)} –{' '}
                      {formatBroadcastTime(currentProgram.stop)}
                    </div>
                  )}
                </div>
              </div>
              {currentProgram && (
                <div className="h-1 w-full bg-slate-800/80 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${progressPct}%`, backgroundColor: satAccent }}
                  />
                </div>
              )}
              {renderOsdControls({
                accentColor: satAccent,
                accentTextColor: skin.accentText,
                borderColor: satBorder,
                textColor: satText,
                btnBg: 'rgba(0, 0, 0, 0.35)',
                dividerColor: 'rgba(255, 255, 255, 0.14)',
                className: 'border-t px-2.5 py-1.5 sm:px-4',
              })}
            </div>
            {renderUtilityRow('mt-1.5')}
          </div>
        </div>
      );
    }

    // 4. Lineup: Bottom bar with the channel, clock, next programs, utility row above box
    if (effects.osdStyle === 'lineup') {
      const queue = upcomingPrograms.slice(0, 3);
      const lineupBg = applyOpacityToColor(overlayColors.lineupOverlayBg, bandOpacity);
      const lineupBorder = hexColorToCss(overlayColors.lineupOverlayBorder, skin.border);
      const lineupNow = hexColorToCss(overlayColors.lineupOverlayNow, skin.accent);
      const lineupText = hexColorToCss(overlayColors.lineupOverlayText, '#F8FAFC');
      return (
        <div
          className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-end p-2 sm:p-4 overflow-hidden"
          style={osdFontVars}
        >
          <div className="w-full max-w-full" style={{ zoom: overlayZoom }}>
            {renderUtilityRow('mb-1.5')}
            <div
              className={`border-2 overflow-hidden shadow-2xl w-full max-w-full ${
                roundedCards ? 'rounded-xl' : ''
              } ${glassClass}`}
              style={{
                backgroundColor: lineupBg,
                borderColor: lineupBorder,
              }}
            >
              <SkinStripeBar colors={skin.stripeColors} className="h-1" />
              <div className="grid grid-cols-1 sm:grid-cols-12 divide-y sm:divide-y-0 sm:divide-x divide-white/15">
                <div className="sm:col-span-4 px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <ChannelLogoBox
                      channel={channel}
                      osdLogoFailed={osdLogoFailed}
                      onOsdLogoError={onOsdLogoError}
                      sizeClass="w-8 h-7 sm:w-9 sm:h-8"
                    />
                    <div className="min-w-0">
                      <div className="font-pixel text-[11px] sm:text-xs truncate" style={{ color: lineupNow }}>
                        {chTag}
                      </div>
                      <div className="font-data text-[10px] sm:text-[11px] truncate opacity-80" style={{ color: lineupText }}>
                        {channel.name}
                      </div>
                    </div>
                  </div>
                  <div className="font-osd text-base sm:text-lg shrink-0" style={{ color: lineupNow }}>
                    {formatClockSeconds(nowMs)}
                  </div>
                </div>

                <div className="sm:col-span-8 grid grid-cols-3 divide-x divide-white/15">
                  {queue.length > 0 ? (
                    queue.map((prog, idx) => (
                      <div key={prog.id} className="px-2 py-1.5 sm:px-2.5 sm:py-2 min-w-0">
                        <div
                          className="font-data text-[9px] sm:text-[10px] truncate"
                          style={{ color: idx === 0 ? lineupNow : '#94A3B8' }}
                        >
                          {idx === 0 ? tr('epg.now') : formatBroadcastTime(prog.start)}
                        </div>
                        <div
                          className="font-osd text-xs sm:text-base truncate leading-tight"
                          style={{ color: lineupText }}
                        >
                          {prog.title}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div
                      className="col-span-3 px-2.5 py-1.5 sm:px-3 sm:py-2 font-osd text-sm sm:text-base truncate"
                      style={{ color: lineupText }}
                    >
                      {tr('overlay.nowLineupPrefix', {
                        title: currentProgram
                          ? currentProgram.title
                          : tr('overlay.liveShortSuffix', { group: channel.group }),
                      })}
                    </div>
                  )}
                </div>
              </div>
              {renderOsdControls({
                accentColor: lineupNow,
                accentTextColor: skin.accentText,
                borderColor: lineupBorder,
                textColor: lineupText,
                btnBg: 'rgba(0, 0, 0, 0.35)',
                dividerColor: 'rgba(255, 255, 255, 0.14)',
                className: 'border-t px-2.5 py-1.5 sm:px-3',
              })}
            </div>
          </div>
        </div>
      );
    }

    // 5. Basic Cable: Basic-cable band along the bottom, utility row above box
    if (effects.osdStyle === 'basic_cable') {
      const badgeBg = hexColorToCss(overlayColors.basicCableBadgeBg, skin.accent);
      const badgeText = hexColorToCss(overlayColors.basicCableBadgeText, skin.accentText);
      const bandBg = applyOpacityToColor(overlayColors.basicCableBandBg, bandOpacity);
      const bandText = hexColorToCss(overlayColors.basicCableText, '#F8FAFC');
      return (
        <div
          className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-end overflow-hidden"
          style={osdFontVars}
        >
          <div className="w-full max-w-full" style={{ zoom: overlayZoom }}>
            {renderUtilityRow('mb-1.5 px-2 sm:px-3')}
            <div
              className={`border-t-2 flex flex-col w-full max-w-full overflow-hidden ${glassClass}`}
              style={{
                backgroundColor: bandBg,
                borderColor: badgeBg,
              }}
            >
              <div className="grid grid-cols-12 items-stretch">
                <div
                  className="col-span-4 sm:col-span-3 px-2 py-1.5 sm:px-2.5 sm:py-2 flex items-center justify-center text-center min-w-0"
                  style={{ backgroundColor: badgeBg, color: badgeText }}
                >
                  <div className="min-w-0">
                    <div className="font-pixel text-[11px] sm:text-sm truncate">{chTag}</div>
                    <div className="font-data text-[10px] font-bold truncate">
                      {channel.name}
                    </div>
                  </div>
                </div>

                <div className="col-span-8 sm:col-span-5 px-2.5 py-1.5 sm:px-3 flex flex-col justify-center min-w-0 border-r border-white/15">
                  <div className="font-data text-[10px] uppercase truncate" style={{ color: badgeBg }}>
                    {tr('overlay.onNow')} {currentProgram ? `· ${formatBroadcastTime(currentProgram.start)}` : ''}
                  </div>
                  <div
                    className="font-osd text-base sm:text-xl truncate leading-tight"
                    style={{ color: bandText }}
                  >
                    {currentProgram ? currentProgram.title : channel.name}
                  </div>
                </div>

                <div className="hidden sm:flex sm:col-span-4 px-3 py-1.5 flex-col justify-center min-w-0 bg-white/5">
                  <div className="font-data text-[10px] text-slate-400 uppercase truncate">
                    {tr('overlay.next')} {nextProgram ? `· ${formatBroadcastTime(nextProgram.start)}` : ''}
                  </div>
                  <div
                    className="font-osd text-base truncate leading-tight opacity-90"
                    style={{ color: bandText }}
                  >
                    {nextProgram
                      ? nextProgram.title
                      : tr('overlay.programmingSuffix', { group: channel.group })}
                  </div>
                </div>
              </div>

              {renderOsdControls({
                accentColor: badgeBg,
                accentTextColor: badgeText,
                borderColor: 'rgba(255, 255, 255, 0.25)',
                textColor: bandText,
                btnBg: 'rgba(0, 0, 0, 0.35)',
                dividerColor: 'rgba(255, 255, 255, 0.14)',
                className: 'border-t px-2.5 py-1.5',
              })}
            </div>
          </div>
        </div>
      );
    }

    // 6. Receiver (Default): 2000s satellite-receiver banner at bottom with info panel above it, utility row above box
    const receiverBg = applyOpacityToColor(overlayColors.receiverOverlayBg, bandOpacity);
    const receiverInfoBg = applyOpacityToColor(overlayColors.receiverInfoBg, bandOpacity);
    const receiverBorder = hexColorToCss(overlayColors.receiverOverlayBorder, skin.border);
    const receiverAccent = hexColorToCss(overlayColors.receiverOverlayAccent, skin.accent);

    return (
      <div
        className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-between p-2 sm:p-4 overflow-hidden"
        style={osdFontVars}
      >
        {/* Top VCR Corner Telemetry */}
        <div className="flex items-start justify-between gap-2 sm:gap-4 max-w-full" style={{ zoom: overlayZoom }}>
          <div
            className="font-osd text-lg sm:text-2xl leading-tight osd-shadow min-w-0"
            style={{ color: skin.osdColor }}
          >
            <div>{isPlaying ? tr('overlay.playOsd') : tr('overlay.pauseOsd')} · SP</div>
            <div className="text-base sm:text-xl opacity-90 truncate">
              {chTag}
            </div>
          </div>

          <div
            className="text-right font-osd text-base sm:text-2xl leading-tight osd-shadow shrink-0"
            style={{ color: skin.osdColor }}
          >
            <div>{formatClockSeconds(nowMs)}</div>
            <div className="text-sm sm:text-lg opacity-90">
              {activeEngine} · {aspectShortLabel}
            </div>
          </div>
        </div>

        {/* Bottom Stack: Utility Row + Info Panel + 2000s Satellite-Receiver Banner */}
        <div className="w-full max-w-full space-y-1.5" style={{ zoom: overlayZoom }}>
          {renderUtilityRow()}
          {currentProgram && (
            <div
              className={`px-2.5 py-1.5 sm:px-3 border flex items-center justify-between gap-2 sm:gap-3 w-full max-w-full overflow-hidden ${
                roundedCards ? 'rounded-lg' : ''
              } ${glassClass}`}
              style={{
                backgroundColor: receiverInfoBg,
                borderColor: receiverBorder,
                color: skin.infoPanelText ?? '#F8FAFC',
              }}
            >
              <p
                className="font-data truncate"
                style={{ fontSize: `${Math.round(12 * infoPanelScale)}px` }}
              >
                <span className="font-semibold" style={{ color: receiverAccent }}>
                  {currentProgram.category}
                  {currentProgram.rating ? ` (${currentProgram.rating})` : ''}:
                </span>{' '}
                {currentProgram.description}
              </p>
              {nextProgram && (
                <span
                  className="font-data shrink-0 hidden sm:inline"
                  style={{
                    color: skin.infoPanelMuted ?? '#CBD5E1',
                    fontSize: `${Math.round(11 * infoPanelScale)}px`,
                  }}
                >
                  {tr('overlay.nextColon', { title: nextProgram.title })}
                </span>
              )}
            </div>
          )}

          <div
            className={`border-2 overflow-hidden w-full max-w-full ${
              roundedCards ? 'rounded-xl' : ''
            } ${glassClass}`}
            style={{
              backgroundColor: receiverBg,
              borderColor: receiverBorder,
            }}
          >
            <SkinStripeBar colors={skin.stripeColors} className="h-1" />
            <div className="px-2.5 py-2 sm:px-4 sm:py-2.5">
              <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <ChannelLogoBox
                    channel={channel}
                    osdLogoFailed={osdLogoFailed}
                    onOsdLogoError={onOsdLogoError}
                  />

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 sm:gap-2 font-pixel text-[11px] sm:text-sm truncate">
                      <span style={{ color: receiverAccent }}>
                        {channelNumberInput ? chTag : `${tr('common.ch')} ${channel.number}`}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        /
                      </span>
                      <span className="text-white truncate">{channel.name}</span>
                    </div>
                    <div className="font-osd text-base sm:text-2xl text-slate-100 truncate leading-snug mt-0.5">
                      {currentProgram
                        ? currentProgram.title
                        : tr('overlay.liveBroadcastSuffix', { group: channel.group })}
                    </div>
                  </div>
                </div>
                {currentProgram && (
                  <div className="text-right font-data text-xs text-slate-300 shrink-0 hidden sm:block">
                    {formatBroadcastTime(currentProgram.start)} –{' '}
                    {formatBroadcastTime(currentProgram.stop)}
                  </div>
                )}
              </div>

              {currentProgram && (
                <div className="mt-1.5 h-1.5 w-full bg-slate-800/80 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: receiverAccent,
                    }}
                  />
                </div>
              )}
              {renderOsdControls({
                accentColor: receiverAccent,
                accentTextColor: skin.accentText,
                borderColor: receiverBorder,
                textColor: '#F8FAFC',
                btnBg: 'rgba(0, 0, 0, 0.35)',
                dividerColor: 'rgba(255, 255, 255, 0.14)',
                className: 'mt-1.5 pt-1.5 border-t',
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return <>{renderOsdLayout()}</>;
};
