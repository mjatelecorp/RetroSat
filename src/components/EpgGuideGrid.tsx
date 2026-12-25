import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ListPlus, Tv, X } from 'lucide-react';
import type {
  AppLanguage,
  Channel,
  EpgChannelDisplayMode,
  EpgProgram,
  ReceiverSkin,
} from '../types/iptv';
import {
  formatEpisodeInfoForDisplay,
  getContentTypeColorForCategory,
  hexColorToCss,
  parseColorToRgba,
} from '../constants/themes';
import { resolveFontFamily, useCustomFonts } from '../utils/customFonts';
import { formatBroadcastTime, getProgramsForChannel } from '../utils/epgLookup';
import { createTranslator, t } from '../i18n/translations';

interface EpgGuideGridProps {
  channels: Channel[];
  programs: EpgProgram[];
  xmltvChannelNames: Record<string, string>;
  activeChannelId: string;
  skin: ReceiverSkin;
  nowMs: number;
  epgChannelMode: EpgChannelDisplayMode;
  epgDetailed: boolean;
  language?: AppLanguage;
  onSelectChannel: (channel: Channel) => void;
  onImportPlaylistRequest?: (mode: 'm3u' | 'xtream') => void;
  onEnableDemoPlaylist?: () => void;
}

function getProgramBlockColor(
  palette: string[] | undefined,
  category: string,
  title: string
): string | undefined {
  if (!palette || palette.length === 0) return undefined;
  const key = `${category}|${title}`;
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

function isLightSurface(cssColor: string | undefined): boolean {
  if (!cssColor) return false;
  const parsed = parseColorToRgba(cssColor);
  if (!parsed) return false;
  const lum = (0.299 * parsed.r + 0.587 * parsed.g + 0.114 * parsed.b) / 255;
  return lum > 0.62 && parsed.a > 0.45;
}

function resolveProgramQuality(
  prog: EpgProgram,
  channel: Channel
): 'SD' | 'HD' | '4K' | undefined {
  if (prog.quality) return prog.quality;
  const haystack = `${prog.title} ${prog.description} ${channel.name}`;
  if (/\b(4K|UHD|2160p)\b/i.test(haystack)) return '4K';
  if (/\b(SD|480p|480i|576i)\b/i.test(haystack)) return 'SD';
  if (/\b(HD|FHD|1080p|1080i|720p)\b/i.test(haystack)) return 'HD';
  const isMovie =
    /\b(movie|movies|film|cinema|feature)\b/i.test(
      `${prog.category} ${channel.group}`
    ) || /\b(director cut|matinee|feature)\b/i.test(prog.title);
  if (isMovie) {
    return channel.format === 'mpd' || channel.format === 'hls' ? 'HD' : 'SD';
  }
  return undefined;
}

function EpgChannelCell({
  channel,
  isSelected,
  mode,
  skin,
  guideScale,
  boldChannelName,
  programCellGaps,
  roundedProgramCells,
  glassEffect,
  language = 'en',
  onSelect,
}: {
  channel: Channel;
  isSelected: boolean;
  mode: EpgChannelDisplayMode;
  skin: ReceiverSkin;
  guideScale: number;
  boldChannelName: boolean;
  programCellGaps: boolean;
  roundedProgramCells: boolean;
  glassEffect: boolean;
  language?: AppLanguage;
  onSelect: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const hasLogo = Boolean(channel.logo) && !imgFailed;
  const columnWidthClass =
    mode === 'logos_only' ? 'w-28 sm:w-36' : 'w-40 sm:w-52';

  const baseBg = isSelected
    ? skin.theme?.selectedSurface ?? skin.headerBg
    : skin.theme?.guideChannelBg ?? skin.cellAltBg;
  const lightBg = isLightSurface(baseBg);
  const textColor = lightBg ? '#0F172A' : skin.textPrimary;
  const numColor = isSelected ? skin.accent : lightBg ? '#1D4ED8' : skin.accent;

  return (
    <div
      className={`${columnWidthClass} shrink-0 flex items-center px-2 py-1.5 sticky left-0 z-10 ${
        programCellGaps ? 'border mr-1 my-0.5' : 'border-r'
      } ${roundedProgramCells ? 'rounded-md' : ''} ${
        glassEffect ? 'skin-glass' : ''
      }`}
      style={{
        borderColor: isSelected ? skin.accent : skin.border,
        background: glassEffect
          ? baseBg
          : `linear-gradient(0deg, ${baseBg}, ${baseBg}), ${skin.appBg}`,
        color: textColor,
        boxShadow: isSelected ? `inset 3px 0 0 ${skin.accent}` : undefined,
      }}
    >
      <button
        type="button"
        onClick={onSelect}
        title={channel.name}
        aria-label={
          mode === 'logos_only'
            ? channel.name
            : t(language, 'epg.channelAria', {
                number: channel.number,
                name: channel.name,
              })
        }
        className="w-full min-w-0 text-left cursor-pointer py-0.5 flex items-center gap-2.5"
      >
        {mode === 'numbers_logos' && (
          <>
            {hasLogo && (
              <img
                src={channel.logo}
                alt={`${channel.name} logo`}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setImgFailed(true)}
                className="w-10 h-9 shrink-0 object-contain"
              />
            )}

            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <div
                className="font-pixel leading-tight truncate"
                style={{
                  color: numColor,
                  fontSize: `${Math.round(11 * guideScale)}px`,
                }}
              >
                {channel.number}
              </div>
              <div
                className={`font-pixel truncate leading-tight mt-0.5 ${
                  boldChannelName ? 'font-bold' : ''
                }`}
                style={{
                  fontSize: `${Math.round(11 * guideScale)}px`,
                }}
              >
                {channel.name}
              </div>
            </div>
          </>
        )}

        {mode === 'logos_only' && (
          <div className="w-full h-10 flex items-center justify-center px-1 overflow-hidden">
            {hasLogo ? (
              <img
                src={channel.logo}
                alt={channel.name}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setImgFailed(true)}
                className="max-h-9 max-w-full object-contain"
              />
            ) : (
              <span
                className={`font-pixel truncate text-center leading-tight ${
                  boldChannelName ? 'font-bold' : ''
                }`}
                style={{
                  color: textColor,
                  fontSize: `${Math.round(11 * guideScale)}px`,
                }}
              >
                {channel.name}
              </span>
            )}
          </div>
        )}

        {mode === 'numbers' && (
          <div className="min-w-0 flex-1 flex flex-col justify-center">
            <div
              className="font-pixel leading-tight truncate"
              style={{
                color: numColor,
                fontSize: `${Math.round(12 * guideScale)}px`,
              }}
            >
              {channel.number}
            </div>
            <div
              className={`font-pixel truncate leading-tight mt-0.5 ${
                boldChannelName ? 'font-bold' : ''
              }`}
              style={{
                fontSize: `${Math.round(11 * guideScale)}px`,
              }}
            >
              {channel.name}
            </div>
          </div>
        )}
      </button>
    </div>
  );
}

export const EpgGuideGrid: React.FC<EpgGuideGridProps> = ({
  channels,
  programs,
  xmltvChannelNames,
  activeChannelId,
  skin,
  nowMs,
  epgChannelMode,
  epgDetailed,
  language = 'en',
  onSelectChannel,
  onImportPlaylistRequest,
  onEnableDemoPlaylist,
}) => {
  const tr = createTranslator(language);
  const [inspectedProgram, setInspectedProgram] = useState<{
    channel: Channel;
    program: EpgProgram;
  } | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const headerRowRef = useRef<HTMLDivElement | null>(null);
  const [scrollHeight, setScrollHeight] = useState<number>(0);
  const [headerHeight, setHeaderHeight] = useState<number>(40);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const syncViewport = () => setIsMobileViewport(mq.matches);
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const measure = () => {
      setScrollHeight(el.clientHeight);
      if (headerRowRef.current) {
        setHeaderHeight(headerRowRef.current.offsetHeight || 40);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [epgDetailed, inspectedProgram]);

  const theme = skin.theme;
  const guideFontScale = (theme?.guideFontSize ?? 100) / 100;
  const infoPanelScale = (theme?.infoPanelFontSize ?? 100) / 100;
  const programCellGaps = Boolean(theme?.programCellGaps);
  const roundedProgramCells = Boolean(theme?.roundedProgramCells ?? skin.roundedCards);
  const glassEffect = Boolean(theme?.glassEffect ?? skin.glassEffect);
  const episodeCodeFormat = theme?.episodeCodeFormat ?? 's01e01';
  const timeIndicatorOpacity = (theme?.timeIndicatorOpacity ?? 100) / 100;
  const playheadColor = theme?.guidePlayheadColor ?? '#F43F5E';

  const customFonts = useCustomFonts();
  const resolvedTitleFont = resolveFontFamily(
    theme?.guideFont,
    skin.defaultTitleFont,
    customFonts
  );
  const resolvedBodyFont = resolveFontFamily(
    theme?.guideFont,
    skin.defaultBodyFont,
    customFonts
  );
  const boldChannelName =
    theme?.guideFont === 'sans_serif' ||
    ((!theme?.guideFont || theme.guideFont === 'default') &&
      skin.defaultTitleFont === 'sans_serif');

  const targetRows = isMobileViewport
    ? theme?.guideRowsMobile ?? 10
    : theme?.guideRowsDesktop ?? 5;

  const minRowHeight = epgDetailed ? 54 : 40;
  const rowHeightPx =
    scrollHeight > headerHeight + 80
      ? Math.max(
          minRowHeight,
          Math.floor((scrollHeight - headerHeight - 2) / Math.max(1, targetRows))
        )
      : epgDetailed
        ? 68
        : 48;

  // 3-hour EPG window anchored to current 30-min slot
  const halfHourMs = 30 * 60 * 1000;
  const windowStart = Math.floor(nowMs / halfHourMs) * halfHourMs;
  const windowDurationMs = 3 * 60 * 60 * 1000; // 3 hours (6 slots of 30m)
  const windowEnd = windowStart + windowDurationMs;

  const timeSlots = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => windowStart + i * halfHourMs);
  }, [windowStart, halfHourMs]);

  const nowPercent = Math.min(
    100,
    Math.max(0, ((nowMs - windowStart) / windowDurationMs) * 100)
  );

  const leftColWidthClass =
    epgChannelMode === 'logos_only' ? 'w-28 sm:w-36' : 'w-40 sm:w-52';

  const inspectedFormattedEp = inspectedProgram?.program.episodeInfo
    ? formatEpisodeInfoForDisplay(
        inspectedProgram.program.episodeInfo,
        episodeCodeFormat
      )
    : undefined;

  return (
    <section
      aria-label={tr('epg.aria')}
      className={`border-2 overflow-hidden relative flex-1 min-h-0 flex flex-col ${
        roundedProgramCells ? 'rounded-2xl' : ''
      } ${glassEffect ? 'skin-glass' : ''} ${
        skin.uiScanlines ? 'skin-ui-scanlines' : ''
      }`}
      style={
        {
          backgroundColor: skin.panelBg,
          borderColor: skin.border,
          '--font-pixel': resolvedTitleFont,
          '--font-osd': resolvedTitleFont,
          '--font-data': resolvedBodyFont,
        } as React.CSSProperties
      }
    >
      {/* Program Inspector Panel (when user clicks a guide cell) */}
      {inspectedProgram && (
        <div
          className={`shrink-0 p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            roundedProgramCells ? 'm-3 rounded-xl border-2 shadow-lg' : 'border-b-2'
          } ${glassEffect ? 'skin-glass' : ''}`}
          style={{
            backgroundColor: skin.infoPanelBg ?? skin.appBg,
            borderColor: skin.accent,
            color: skin.infoPanelText ?? skin.textPrimary,
          }}
        >
          <div className="min-w-0">
            <div
              className="flex flex-wrap items-center gap-2 font-data"
              style={{
                color: skin.infoPanelMuted ?? skin.textMuted,
                fontSize: `${Math.round(12 * infoPanelScale)}px`,
              }}
            >
              <span className="font-semibold" style={{ color: skin.accent }}>
                {epgChannelMode === 'logos_only'
                  ? inspectedProgram.channel.name
                  : `${tr('common.ch')} ${inspectedProgram.channel.number} · ${inspectedProgram.channel.name}`}
              </span>
              <span aria-hidden="true">/</span>
              <span>
                {formatBroadcastTime(inspectedProgram.program.start)} –{' '}
                {formatBroadcastTime(inspectedProgram.program.stop)}
              </span>
              <span aria-hidden="true">/</span>
              <span>{inspectedProgram.program.category}</span>
              {inspectedProgram.program.rating && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>{inspectedProgram.program.rating}</span>
                </>
              )}
              {resolveProgramQuality(
                inspectedProgram.program,
                inspectedProgram.channel
              ) && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>
                    {resolveProgramQuality(
                      inspectedProgram.program,
                      inspectedProgram.channel
                    )}
                  </span>
                </>
              )}
            </div>
            <h3
              className="font-data font-bold leading-tight mt-0.5"
              style={{
                color: skin.infoPanelText ?? skin.textPrimary,
                fontSize: `${Math.round(19 * infoPanelScale)}px`,
              }}
            >
              {inspectedProgram.program.title}
            </h3>
            {inspectedFormattedEp && (
              <p
                className="font-data font-semibold mt-0.5"
                style={{
                  color: skin.accent,
                  fontSize: `${Math.round(12 * infoPanelScale)}px`,
                }}
              >
                {inspectedFormattedEp}
              </p>
            )}
            <p
              className="font-data mt-1 max-w-3xl"
              style={{
                color: skin.infoPanelMuted ?? skin.textMuted,
                fontSize: `${Math.round(12 * infoPanelScale)}px`,
              }}
            >
              {inspectedProgram.program.description}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectChannel(inspectedProgram.channel)}
              className={`min-h-[44px] px-4 flex items-center gap-2 font-pixel text-xs cursor-pointer whitespace-nowrap ${
                roundedProgramCells ? 'rounded-lg' : ''
              }`}
              style={{
                backgroundColor: skin.accent,
                color: skin.accentText,
              }}
            >
              <Tv className="w-4 h-4" />
              <span>{tr('epg.tuneChannel')}</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectedProgram(null)}
              className={`min-h-[44px] px-3 font-data text-xs border cursor-pointer whitespace-nowrap ${
                roundedProgramCells ? 'rounded-lg' : ''
              }`}
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              {tr('epg.closeBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Empty State vs Time-Slot Grid */}
      {channels.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center p-6 sm:p-10 text-center">
          <div className="max-w-md w-full flex flex-col items-center gap-4">
            <p
              className="font-data text-lg sm:text-xl font-semibold"
              style={{ color: skin.textPrimary }}
            >
              {tr('epg.noChannelsTitle')}
            </p>

            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className={`min-h-[44px] px-5 inline-flex items-center justify-center gap-2 font-pixel text-xs stb-bevel cursor-pointer ${
                roundedProgramCells ? 'rounded-lg' : ''
              }`}
              style={{
                backgroundColor: skin.accent,
                color: skin.accentText,
              }}
            >
              <ListPlus className="w-4 h-4 shrink-0" />
              <span>{tr('epg.importPlaylistBtn')}</span>
            </button>

            {onEnableDemoPlaylist && (
              <p
                className="font-data text-xs sm:text-sm"
                style={{ color: skin.textMuted }}
              >
                {tr('epg.noPlaylistPrompt')}{' '}
                <button
                  type="button"
                  onClick={onEnableDemoPlaylist}
                  className="underline underline-offset-4 font-semibold cursor-pointer hover:brightness-125"
                  style={{ color: skin.accent }}
                >
                  {tr('epg.enableDemoLink')}
                </button>
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-auto retro-scroll"
        >
          <div className="min-w-[920px] relative">
            {/* First Row: Sticky Timeslot Header */}
            <div
              ref={headerRowRef}
              className="flex border-b-2 sticky top-0 z-20"
              style={{
                background: `linear-gradient(0deg, ${skin.headerBg}, ${skin.headerBg}), ${skin.appBg}`,
                borderColor: skin.border,
              }}
            >
              {/* Top-Left Corner Cell: Stuck on both Top and Left */}
              <div
                className={`${leftColWidthClass} shrink-0 px-3 py-2.5 font-pixel border-r flex items-center sticky left-0 z-30`}
                style={{
                  background: `linear-gradient(0deg, ${skin.headerBg}, ${skin.headerBg}), ${skin.appBg}`,
                  borderColor: skin.border,
                  color: skin.accent,
                  fontSize: `${Math.round(12 * guideFontScale)}px`,
                }}
              >
                {epgChannelMode === 'logos_only' ? tr('epg.networkCol') : tr('epg.channelCol')}
              </div>
              <div className="flex-1 grid grid-cols-6 relative">
                {timeSlots.map((slotStart, idx) => (
                  <div
                    key={slotStart}
                    className="px-2 py-2.5 font-pixel leading-tight whitespace-nowrap gap-1.5 border-r last:border-r-0 flex items-center justify-between"
                    style={{
                      borderColor: skin.border,
                      color: skin.textPrimary,
                      fontSize: `${Math.round(11 * guideFontScale)}px`,
                    }}
                  >
                    <span>{idx === 0 ? tr('epg.now') : formatBroadcastTime(slotStart)}</span>
                    {idx === 0 && (
                      <span
                        style={{
                          color: skin.accent,
                          fontSize: `${Math.round(10 * guideFontScale)}px`,
                        }}
                      >
                        {formatBroadcastTime(slotStart)}
                      </span>
                    )}
                  </div>
                ))}
                {/* Current Time Playhead Marker */}
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-0.5 z-10 pointer-events-none"
                  style={{
                    left: `${nowPercent}%`,
                    backgroundColor: playheadColor,
                    opacity: timeIndicatorOpacity,
                  }}
                />
              </div>
            </div>

            {/* Channel Rows */}
            <div
              className={programCellGaps ? 'p-1.5 space-y-1.5' : 'divide-y'}
              style={{ borderColor: skin.border }}
            >
              {channels.map((ch, rowIdx) => {
                const isSelected = ch.id === activeChannelId;
                const chPrograms = getProgramsForChannel(
                  ch,
                  programs,
                  xmltvChannelNames
                ).filter((p) => p.stop > windowStart && p.start < windowEnd);

                const defaultRowBg =
                  rowIdx % 2 === 0
                    ? theme?.guideProgramBg ?? skin.cellBg
                    : skin.cellAltBg;

                return (
                  <div
                    key={ch.id}
                    className="flex"
                    style={{
                      height: `${rowHeightPx}px`,
                      minHeight: `${rowHeightPx}px`,
                      backgroundColor: programCellGaps ? 'transparent' : defaultRowBg,
                    }}
                  >
                    {/* Left Channel Cell */}
                    <EpgChannelCell
                      channel={ch}
                      isSelected={isSelected}
                      mode={epgChannelMode}
                      skin={skin}
                      guideScale={guideFontScale}
                      boldChannelName={boldChannelName}
                      programCellGaps={programCellGaps}
                      roundedProgramCells={roundedProgramCells}
                      glassEffect={glassEffect}
                      language={language}
                      onSelect={() => onSelectChannel(ch)}
                    />

                    {/* Horizontal Program Track */}
                    <div
                      className="flex-1 relative"
                      style={{
                        height: `${rowHeightPx}px`,
                        minHeight: `${rowHeightPx}px`,
                      }}
                    >
                      {/* Subtle 30-min grid lines */}
                      <div className="absolute inset-0 grid grid-cols-6 pointer-events-none">
                        {timeSlots.map((slot) => (
                          <div
                            key={slot}
                            className="border-r last:border-r-0 opacity-30"
                            style={{ borderColor: skin.border }}
                          />
                        ))}
                      </div>

                      {/* Playhead Line */}
                      <div
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 w-0.5 z-[5] pointer-events-none"
                        style={{
                          left: `${nowPercent}%`,
                          backgroundColor: playheadColor,
                          opacity: timeIndicatorOpacity * 0.8,
                        }}
                      />

                      {chPrograms.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => onSelectChannel(ch)}
                          className={`text-left cursor-pointer hover:brightness-110 flex flex-col justify-center px-3 py-1.5 ${
                            programCellGaps
                              ? 'absolute inset-0.5 border'
                              : 'w-full h-full'
                          } ${roundedProgramCells ? 'rounded-md' : ''} ${
                            glassEffect ? 'skin-glass' : ''
                          }`}
                          style={{
                            backgroundColor: defaultRowBg,
                            borderColor: skin.border,
                          }}
                        >
                          <span
                            className="font-data font-semibold truncate"
                            style={{
                              color: skin.textPrimary,
                              fontSize: `${Math.round(14 * guideFontScale)}px`,
                            }}
                          >
                            {ch.name}
                          </span>
                          {epgDetailed && (
                            <span
                              className="font-data truncate"
                              style={{
                                color: skin.textMuted,
                                fontSize: `${Math.round(11 * guideFontScale)}px`,
                              }}
                            >
                              {tr('epg.tapToTuneNoXmltv')}
                            </span>
                          )}
                        </button>
                      ) : (
                        chPrograms.map((prog) => {
                          const clampedStart = Math.max(prog.start, windowStart);
                          const clampedStop = Math.min(prog.stop, windowEnd);
                          const leftPct =
                            ((clampedStart - windowStart) / windowDurationMs) * 100;
                          const widthPct =
                            ((clampedStop - clampedStart) / windowDurationMs) * 100;
                          const isAiringNow = prog.start <= nowMs && prog.stop > nowMs;
                          const isInspected = inspectedProgram?.program.id === prog.id;

                          const categoryColor = theme?.contentTypeColorsEnabled
                            ? getContentTypeColorForCategory(
                                prog.category,
                                theme.contentTypeColors
                              )
                            : null;
                          const categoryBg = categoryColor
                            ? hexColorToCss(categoryColor)
                            : undefined;

                          const paletteBg = categoryBg
                            ? categoryBg
                            : getProgramBlockColor(
                                skin.programBlockPalette,
                                prog.category,
                                prog.title
                              ) ?? (theme?.guideProgramBg ?? defaultRowBg);

                          const resolvedBg = isInspected
                            ? skin.accent
                            : isAiringNow && isSelected
                              ? theme?.guideActiveProgramBg ?? skin.headerBg
                              : paletteBg;

                          const lightBlock = isLightSurface(resolvedBg);
                          const blockTextColor = isInspected
                            ? skin.accentText
                            : lightBlock
                              ? '#0F172A'
                              : skin.textPrimary;
                          const blockMutedColor = isInspected
                            ? skin.accentText
                            : lightBlock
                              ? '#334155'
                              : skin.textMuted;

                          const qualityBadge = resolveProgramQuality(prog, ch);
                          const formattedEp = formatEpisodeInfoForDisplay(
                            prog.episodeInfo,
                            episodeCodeFormat
                          );
                          const secondLineText =
                            formattedEp ||
                            (prog.description &&
                            prog.description !==
                              'No program synopsis provided by broadcaster.'
                              ? prog.description
                              : `${prog.category} · ${formatBroadcastTime(prog.start)}`);

                          const blockStyle: React.CSSProperties = programCellGaps
                            ? {
                                left: `calc(${leftPct}% + 2px)`,
                                width: `max(12px, calc(${widthPct}% - 4px))`,
                                top: '2px',
                                bottom: '2px',
                                backgroundColor: resolvedBg,
                                color: blockTextColor,
                                borderColor: isInspected ? skin.accent : skin.border,
                              }
                            : {
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                top: '2px',
                                bottom: '2px',
                                backgroundColor: resolvedBg,
                                color: blockTextColor,
                                borderColor: isInspected ? skin.accent : skin.border,
                              };

                          return (
                            <button
                              key={prog.id}
                              type="button"
                              onClick={() => {
                                setInspectedProgram({ channel: ch, program: prog });
                              }}
                              onDoubleClick={() => onSelectChannel(ch)}
                              style={blockStyle}
                              className={`absolute px-2.5 py-1 text-left overflow-hidden cursor-pointer hover:brightness-110 transition-colors flex flex-col justify-center ${
                                programCellGaps ? 'border' : 'border-r'
                              } ${roundedProgramCells ? 'rounded-md' : ''} ${
                                glassEffect ? 'skin-glass' : ''
                              }`}
                            >
                              {epgDetailed ? (
                                <>
                                  {/* Line 1: Show Title + Rating & SD/HD Badges */}
                                  <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                                    <span
                                      className="font-data font-semibold leading-tight truncate flex-1 min-w-0"
                                      style={{
                                        fontSize: `${Math.round(13 * guideFontScale)}px`,
                                      }}
                                    >
                                      {prog.title}
                                    </span>
                                    {(prog.rating || qualityBadge || prog.isNew) && (
                                      <span className="flex items-center gap-1 shrink-0">
                                        {prog.isNew && (
                                          <span
                                            className="px-1 py-0.5 font-data font-bold leading-none border uppercase"
                                            style={{
                                              fontSize: `${Math.round(9 * guideFontScale)}px`,
                                              backgroundColor: isInspected
                                                ? skin.appBg
                                                : theme?.statusLive ?? skin.accent,
                                              borderColor: isInspected
                                                ? skin.accentText
                                                : theme?.statusLive ?? skin.accent,
                                              color: isInspected
                                                ? skin.accent
                                                : '#052E16',
                                            }}
                                          >
                                            {tr('epg.newBadge')}
                                          </span>
                                        )}
                                        {prog.rating && (
                                          <span
                                            className="px-1 py-0.5 font-data leading-none font-semibold border uppercase"
                                            style={{
                                              fontSize: `${Math.round(9 * guideFontScale)}px`,
                                              backgroundColor: isInspected
                                                ? skin.appBg
                                                : skin.appBg,
                                              borderColor: isInspected
                                                ? skin.accentText
                                                : skin.border,
                                              color: skin.textPrimary,
                                            }}
                                          >
                                            {prog.rating}
                                          </span>
                                        )}
                                        {qualityBadge && (
                                          <span
                                            className="px-1 py-0.5 font-data font-bold leading-none border uppercase"
                                            style={{
                                              fontSize: `${Math.round(9 * guideFontScale)}px`,
                                              backgroundColor: isInspected
                                                ? skin.appBg
                                                : skin.headerBg,
                                              borderColor: isInspected
                                                ? skin.accentText
                                                : skin.accent,
                                              color: skin.accent,
                                            }}
                                          >
                                            {qualityBadge}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                  {/* Line 2: Episode Details / Synopsis */}
                                  <div
                                    className="font-data leading-tight truncate w-full mt-0.5"
                                    style={{
                                      color: blockMutedColor,
                                      fontSize: `${Math.round(11 * guideFontScale)}px`,
                                    }}
                                  >
                                    {secondLineText}
                                  </div>
                                </>
                              ) : (
                                <div
                                  className="font-data font-semibold leading-tight truncate w-full"
                                  style={{
                                    fontSize: `${Math.round(13 * guideFontScale)}px`,
                                  }}
                                >
                                  {prog.title}
                                </div>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Import Playlist Pop-Up Modal (New M3U playlist / New Xtream Codes playlist) */}
      {importModalOpen && (
        <div
          onClick={() => setImportModalOpen(false)}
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
            <div className="flex items-center justify-between gap-2">
              <div className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.pl.addModalTitle')}
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                aria-label={tr('epg.closeBtn')}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center border cursor-pointer"
                style={{
                  backgroundColor: skin.cellBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setImportModalOpen(false);
                  onImportPlaylistRequest?.('m3u');
                }}
                className="w-full min-h-[46px] px-3 border stb-bevel font-data text-xs font-semibold text-left cursor-pointer hover:brightness-110"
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
                onClick={() => {
                  setImportModalOpen(false);
                  onImportPlaylistRequest?.('xtream');
                }}
                className="w-full min-h-[46px] px-3 border stb-bevel font-data text-xs font-semibold text-left cursor-pointer hover:brightness-110"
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
    </section>
  );
};
