import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppLanguage,
  Channel,
  EpgProgram,
  GuideScrollSpeed,
  ReceiverSkin,
} from '../types/iptv';
import { getGuideScrollIntervalMs } from '../constants/themes';
import { getProgramsForChannel } from '../utils/epgLookup';
import { translateMonth, translateWeekday } from '../i18n/translations';
import { PrevueTopAdBanner } from './PrevueTopAdBanner';

interface PrevueChannelScreenProps {
  channels: Channel[];
  programs: EpgProgram[];
  xmltvChannelNames: Record<string, string>;
  scrollSpeed?: GuideScrollSpeed;
  skin: ReceiverSkin;
  nowMs: number;
  isMuted: boolean;
  volume: number;
  language?: AppLanguage;
  onSelectChannel: (channel: Channel) => void;
}

const STAGE_W = 640;
const STAGE_H = 480;
const HALF_HOUR_MS = 30 * 60 * 1000;
const HEADER_ROW_H = 45;
const CHANNEL_ROW_H = 65;
const LOGO_ROW_H = CHANNEL_ROW_H * 2;
const PREVUE_END_LOGO_SRC = '/assets/aistudio/New_Project_96600da9.png';

function formatLiveClock(ms: number): string {
  const d = new Date(ms);
  const h24 = d.getHours();
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} ${ampm}`;
}

function formatPrevueLineupDate(ms: number, lang: AppLanguage = 'en'): string {
  const d = new Date(ms);
  const weekday = translateWeekday(d, lang, 'long');
  const month = translateMonth(d, lang, 'long');
  const day = d.getDate();
  const year = d.getFullYear();
  return `${weekday} ${month} ${day} ${year}`;
}

function formatSlotTime(ms: number): string {
  const d = new Date(ms);
  const h24 = d.getHours();
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} ${ampm}`;
}

function formatOffHourStart(ms: number): string {
  const d = new Date(ms);
  const h24 = d.getHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

interface MergedPrevueCell {
  key: string;
  span: 1 | 2 | 3;
  text: string;
  isPrimary: boolean;
}

type PrevueGridRow =
  | { kind: 'date'; key: string }
  | { kind: 'channel'; key: string; channel: Channel; altBg: boolean }
  | { kind: 'logo'; key: string };

function isSameProgram(a: EpgProgram | null, b: EpgProgram | null): boolean {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;
  return a.start === b.start && a.stop === b.stop && a.title === b.title;
}

function buildMergedRowCells(
  ch: Channel,
  chProgs: EpgProgram[],
  slots: [number, number, number]
): MergedPrevueCell[] {
  const slotPrograms: Array<EpgProgram | null> = slots.map((slotStart) => {
    const snappedMatch = chProgs.find(
      (p) => Math.floor(p.start / HALF_HOUR_MS) * HALF_HOUR_MS === slotStart
    );
    if (snappedMatch) return snappedMatch;

    const activeMatch = chProgs.find(
      (p) => p.start <= slotStart + 1000 && p.stop > slotStart + 1000
    );
    return activeMatch ?? null;
  });

  const cells: MergedPrevueCell[] = [];
  let i = 0;
  while (i < 3) {
    const cur = slotPrograms[i];
    let span = 1;
    while (i + span < 3 && isSameProgram(cur, slotPrograms[i + span])) {
      span += 1;
    }

    let text = ch.name;
    if (cur) {
      const startMins = new Date(cur.start).getMinutes();
      const isOffSlot = startMins !== 0 && startMins !== 30;
      text = isOffSlot ? `(${formatOffHourStart(cur.start)}) ${cur.title}` : cur.title;
    }

    cells.push({
      key: `${ch.id}-slot-${i}-${span}`,
      span: span as 1 | 2 | 3,
      text,
      isPrimary: i === 0,
    });
    i += span;
  }

  return cells;
}

export const PrevueChannelScreen: React.FC<PrevueChannelScreenProps> = ({
  channels,
  programs,
  xmltvChannelNames,
  scrollSpeed = 3,
  nowMs,
  language = 'en',
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);

  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
    w: STAGE_W,
    h: STAGE_H,
  });

  const slot0 = Math.floor(nowMs / HALF_HOUR_MS) * HALF_HOUR_MS;
  const slot1 = slot0 + HALF_HOUR_MS;
  const slot2 = slot0 + HALF_HOUR_MS * 2;
  const slots: [number, number, number] = [slot0, slot1, slot2];
  const lineupDateLabel = formatPrevueLineupDate(nowMs, language);

  // Keep native 4:3 broadcast canvas stretched cleanly to whatever screen ratio hosts it
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const baseRows = useMemo<PrevueGridRow[]>(() => {
    const rows: PrevueGridRow[] = [{ kind: 'date', key: 'lineup-date-banner' }];
    channels.forEach((ch, idx) => {
      rows.push({
        kind: 'channel',
        key: ch.id,
        channel: ch,
        altBg: idx % 2 === 1,
      });
    });
    rows.push({ kind: 'logo', key: 'lineup-end-logo' });
    return rows;
  }, [channels]);

  const loopHeight = useMemo(
    () =>
      baseRows.reduce(
        (sum, row) => sum + (row.kind === 'logo' ? LOGO_ROW_H : CHANNEL_ROW_H),
        0
      ),
    [baseRows]
  );

  const shouldLoop = loopHeight > CHANNEL_ROW_H * 3;
  const renderedRows = useMemo(
    () => (shouldLoop ? [...baseRows, ...baseRows] : baseRows),
    [baseRows, shouldLoop]
  );

  // Classic Prevue Channel vertical auto-scroll (speed 0-7, default 3 = 55ms)
  const scrollIntervalMs = getGuideScrollIntervalMs(scrollSpeed);
  useEffect(() => {
    if (!shouldLoop) return;
    const el = gridContainerRef.current;
    if (!el) return;

    const timer = window.setInterval(() => {
      if (loopHeight <= el.clientHeight) return;
      if (el.scrollTop + 1 >= loopHeight) {
        el.scrollTop = 0;
      } else {
        el.scrollTop += 1;
      }
    }, scrollIntervalMs);

    return () => window.clearInterval(timer);
  }, [shouldLoop, loopHeight, scrollIntervalMs]);

  const scaleX = stageSize.w / STAGE_W;
  const scaleY = stageSize.h / STAGE_H;

  const stageBg = '#000055';
  const headerBg = '#1c398e';
  const headerBorder = '#60A5FA';
  const dividerBorder = '#FACC15';
  const slotColor = '#cccc00';
  const cellBg = '#000055';
  const cellAltBg = '#000055';
  const gridDividerColor = 'rgba(125, 211, 252, 0.45)';
  const primaryTextColor = '#FFFFFF';
  const secondaryTextColor = '#E0F2FE';

  return (
    <div
      ref={outerRef}
      className="font-prevue-grid absolute inset-0 overflow-hidden select-none pointer-events-none text-white"
      style={
        {
          backgroundColor: stageBg,
          color: primaryTextColor,
          fontFamily: '"PrevueGrid", "VT323", monospace',
          '--font-pixel': '"PrevueGrid", "VT323", monospace',
          '--font-osd': '"PrevueGrid", "VT323", monospace',
          '--font-data': '"PrevueGrid", "VT323", monospace',
        } as React.CSSProperties
      }
    >
      <div
        className="absolute top-0 left-0 flex flex-col overflow-hidden"
        style={{
          width: `${STAGE_W}px`,
          height: `${STAGE_H}px`,
          transform: `scale(${scaleX}, ${scaleY})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Top Half (240px): Rotating RetroSat Prevue Ads */}
        <PrevueTopAdBanner
          heightPx={STAGE_H / 2}
          dividerColor={dividerBorder}
          backgroundColor={stageBg}
        />

        {/* Bottom Half (240px): 4-Row Prevue Grid (Row 1 = Clock + 3 Times, Rows 2-4 = Scrolling Date + Channels) */}
        <div
          className="flex flex-col shrink-0 overflow-hidden"
          style={{
            width: `${STAGE_W}px`,
            height: `${STAGE_H / 2}px`,
            textShadow: '2px 2px 0 rgba(0, 0, 0, 0.95)',
          }}
        >
          {/* Row 1: Header — Col 1 Live Clock + Cols 2-4 Time Slots */}
          <div
            className="grid grid-cols-4 border-b-2 text-[13px] font-pixel shrink-0"
            style={{
              height: `${HEADER_ROW_H}px`,
              backgroundColor: headerBg,
              borderColor: headerBorder,
              color: slotColor,
            }}
          >
            <div
              className="px-1.5 border-r flex items-center justify-center text-center whitespace-nowrap tabular-nums"
              style={{ borderColor: gridDividerColor, color: primaryTextColor }}
            >
              {formatLiveClock(nowMs)}
            </div>
            <div
              className="px-2 border-r flex items-center justify-center text-center whitespace-nowrap tabular-nums"
              style={{ borderColor: gridDividerColor }}
            >
              {formatSlotTime(slot0)}
            </div>
            <div
              className="px-2 border-r flex items-center justify-center text-center whitespace-nowrap tabular-nums"
              style={{ borderColor: gridDividerColor }}
            >
              {formatSlotTime(slot1)}
            </div>
            <div className="px-2 flex items-center justify-center text-center whitespace-nowrap tabular-nums">
              {formatSlotTime(slot2)}
            </div>
          </div>

          {/* Rows 2, 3, 4: Auto-Scrolling Date Row + Channel Rows (3 visible rows x 65px = 195px) */}
          <div
            ref={gridContainerRef}
            className="overflow-hidden"
            style={{ height: `${CHANNEL_ROW_H * 3}px` }}
          >
            {renderedRows.map((row, idx) => {
              if (row.kind === 'date') {
                return (
                  <div
                    key={`${idx}-${row.key}`}
                    className="w-full grid grid-cols-4 text-left border-b"
                    style={{
                      height: `${CHANNEL_ROW_H}px`,
                      borderColor: gridDividerColor,
                    }}
                  >
                    <div
                      className="h-full px-2 border-r"
                      style={{
                        backgroundColor: headerBg,
                        borderColor: gridDividerColor,
                      }}
                    />
                    <div
                      className="col-span-3 h-full px-3 flex items-center justify-center text-center min-w-0"
                      style={{ backgroundColor: headerBg }}
                    >
                      <span
                        className="font-osd text-[20px] leading-none tracking-wide truncate"
                        style={{ color: '#FFFFFF' }}
                      >
                        {lineupDateLabel}
                      </span>
                    </div>
                  </div>
                );
              }

              if (row.kind === 'logo') {
                return (
                  <div
                    key={`${idx}-${row.key}`}
                    className="w-full border-b flex items-center justify-center px-4 py-2"
                    style={{
                      height: `${LOGO_ROW_H}px`,
                      backgroundColor: cellBg,
                      borderColor: gridDividerColor,
                    }}
                  >
                    <img
                      src={PREVUE_END_LOGO_SRC}
                      alt="Retro Guide Channel"
                      className="h-[112px] max-w-full w-auto object-contain select-none"
                      draggable={false}
                    />
                  </div>
                );
              }

              const ch = row.channel;
              const chProgs = getProgramsForChannel(ch, programs, xmltvChannelNames);
              const mergedCells = buildMergedRowCells(ch, chProgs, slots);
              const callsignLabel = (ch.callsign || ch.name).toUpperCase();

              return (
                <div
                  key={`${idx}-${row.key}`}
                  className="w-full grid grid-cols-4 text-left border-b"
                  style={{
                    height: `${CHANNEL_ROW_H}px`,
                    borderColor: gridDividerColor,
                  }}
                >
                  {/* Column 1: Channel Number + Callsign Below, Centered */}
                  <div
                    className="h-full px-2 border-r flex flex-col items-center justify-center text-center min-w-0"
                    style={{
                      backgroundColor: headerBg,
                      borderColor: gridDividerColor,
                    }}
                  >
                    <span
                      className="font-pixel text-[14px] leading-tight tabular-nums"
                      style={{ color: primaryTextColor }}
                    >
                      {ch.number}
                    </span>
                    <span
                      className="font-pixel text-[12px] leading-tight w-full truncate mt-0.5"
                      style={{ color: primaryTextColor }}
                    >
                      {callsignLabel}
                    </span>
                  </div>

                  {/* Columns 2, 3, 4: Merged Program Timeslot Cells */}
                  <div
                    className="col-span-3 h-full grid grid-cols-3 min-w-0"
                    style={{
                      backgroundColor: row.altBg ? cellAltBg : cellBg,
                    }}
                  >
                    {mergedCells.map((cell, cellIdx) => (
                      <div
                        key={cell.key}
                        className={`h-full px-2.5 flex items-center min-w-0 ${
                          cellIdx < mergedCells.length - 1 ? 'border-r' : ''
                        } ${
                          cell.span === 3
                            ? 'col-span-3'
                            : cell.span === 2
                              ? 'col-span-2'
                              : 'col-span-1'
                        }`}
                        style={{ borderColor: gridDividerColor }}
                      >
                        <span
                          className="font-osd text-[16px] leading-snug line-clamp-2"
                          style={{
                            color: cell.isPrimary
                              ? primaryTextColor
                              : secondaryTextColor,
                          }}
                        >
                          {cell.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
