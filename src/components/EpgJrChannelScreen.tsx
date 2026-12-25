import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Channel,
  EpgProgram,
  GuideScrollSpeed,
  ReceiverSkin,
} from '../types/iptv';
import { getGuideScrollIntervalMs } from '../constants/themes';
import { getProgramsForChannel } from '../utils/epgLookup';
import { PrevueTopAdBanner } from './PrevueTopAdBanner';

interface EpgJrChannelScreenProps {
  channels: Channel[];
  programs: EpgProgram[];
  xmltvChannelNames: Record<string, string>;
  playlistName?: string;
  scrollSpeed?: GuideScrollSpeed;
  prevueStyle?: boolean;
  skin: ReceiverSkin;
  nowMs: number;
  onSelectChannel: (channel: Channel) => void;
}

const STAGE_W = 640;
const STAGE_H = 480;
const HALF_HOUR_MS = 30 * 60 * 1000;
const MAX_TIMESLOTS = 10;
const MAX_VISIBLE_ROWS = 10;
const PREVUE_STYLE_VISIBLE_ROWS = 6; // 36px date/clock bar + 6 * 34px = 240px bottom half
const ROW_H = 34;

// Classic EPG Jr. slot & bar square palette: Yellow (12:00), Blue (12:30), Red (1:00), Green (1:30), repeating
const SLOT_BAR_COLORS = ['#FACC15', '#3B82F6', '#EF4444', '#22C55E'] as const;

const DAYS_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const MONTHS_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

function getSlotColor(slotStartMs: number): string {
  const d = new Date(slotStartMs);
  const halfHourIndex = d.getHours() * 2 + (d.getMinutes() >= 30 ? 1 : 0);
  return SLOT_BAR_COLORS[((halfHourIndex % 4) + 4) % 4];
}

function formatEpgJrDate(ms: number): string {
  const d = new Date(ms);
  const day = DAYS_SHORT[d.getDay()];
  const mon = MONTHS_SHORT[d.getMonth()];
  const dd = String(d.getDate()).padStart(2, '0');
  return `${day} ${mon} ${dd}`;
}

function formatEpgJrClock(ms: number): string {
  const d = new Date(ms);
  const h24 = d.getHours();
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} ${ampm}`;
}

function formatSlotHeading(ms: number): string {
  const d = new Date(ms);
  const h24 = d.getHours();
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${h12}:${mm} ${ampm}`;
}

function formatOffHourStart(ms: number): string {
  const d = new Date(ms);
  const h24 = d.getHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${h12}:${mm}`;
}

function extractFirstPlaylistWord(rawName?: string): string {
  const cleaned = (rawName || '').trim();
  if (!cleaned) return 'RETROSAT';
  const firstToken = cleaned.split(/\s+/)[0] || 'RETROSAT';
  const alphaNum = firstToken.replace(/[^A-Za-z0-9'-]/g, '');
  return (alphaNum || firstToken).toUpperCase();
}

function resolveChannelSlotProgram(
  ch: Channel,
  chProgs: EpgProgram[],
  slotStart: number
): string {
  const slotEnd = slotStart + HALF_HOUR_MS;

  // Starts on the half-hour boundary (:00 or :30)
  const exactStart = chProgs.find((p) => Math.abs(p.start - slotStart) < 60_000);
  if (exactStart) {
    return exactStart.title.toUpperCase();
  }

  // Starts off-slot inside the 30-minute window (:01..:29 or :31..:59)
  const offSlotStart = chProgs.find(
    (p) => p.start > slotStart && p.start < slotEnd
  );
  if (offSlotStart) {
    return `(${formatOffHourStart(offSlotStart.start)}) ${offSlotStart.title}`.toUpperCase();
  }

  // Started earlier and continues into this half-hour slot
  const continuing = chProgs.find((p) => p.start < slotStart && p.stop > slotStart);
  if (continuing) {
    return `${continuing.title} CONT.`.toUpperCase();
  }

  return ch.name.toUpperCase();
}

const SixLineBarSquare: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 16,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 18 18"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect x="0" y="0" width="18" height="2" fill={color} />
    <rect x="0" y="3.2" width="18" height="2" fill={color} />
    <rect x="0" y="6.4" width="18" height="2" fill={color} />
    <rect x="0" y="9.6" width="18" height="2" fill={color} />
    <rect x="0" y="12.8" width="18" height="2" fill={color} />
    <rect x="0" y="16" width="18" height="2" fill={color} />
  </svg>
);

type LineupRow =
  | {
      kind: 'timeslot';
      key: string;
      slotStart: number;
      label: string;
      color: string;
    }
  | {
      kind: 'channel';
      key: string;
      channel: Channel;
      programText: string;
    };

export const EpgJrChannelScreen: React.FC<EpgJrChannelScreenProps> = ({
  channels,
  programs,
  xmltvChannelNames,
  playlistName,
  scrollSpeed = 3,
  prevueStyle = false,
  nowMs,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
    w: STAGE_W,
    h: STAGE_H,
  });

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const firstPlaylistWord = useMemo(
    () => extractFirstPlaylistWord(playlistName),
    [playlistName]
  );

  const slot0 = Math.floor(nowMs / HALF_HOUR_MS) * HALF_HOUR_MS;
  const timeslotStarts = useMemo(
    () => Array.from({ length: MAX_TIMESLOTS }, (_, i) => slot0 + i * HALF_HOUR_MS),
    [slot0]
  );

  const channelProgramsMap = useMemo(() => {
    const map = new Map<string, EpgProgram[]>();
    for (const ch of channels) {
      map.set(ch.id, getProgramsForChannel(ch, programs, xmltvChannelNames));
    }
    return map;
  }, [channels, programs, xmltvChannelNames]);

  const baseRows = useMemo<LineupRow[]>(() => {
    const rows: LineupRow[] = [];
    for (const slotStart of timeslotStarts) {
      rows.push({
        kind: 'timeslot',
        key: `slot-${slotStart}`,
        slotStart,
        label: formatSlotHeading(slotStart),
        color: getSlotColor(slotStart),
      });
      for (const ch of channels) {
        const chProgs = channelProgramsMap.get(ch.id) ?? [];
        rows.push({
          kind: 'channel',
          key: `ch-${slotStart}-${ch.id}`,
          channel: ch,
          programText: resolveChannelSlotProgram(ch, chProgs, slotStart),
        });
      }
    }
    return rows;
  }, [timeslotStarts, channels, channelProgramsMap]);

  const visibleRowCount = prevueStyle ? PREVUE_STYLE_VISIBLE_ROWS : MAX_VISIBLE_ROWS;
  const shouldLoop = baseRows.length > visibleRowCount;
  const renderedRows = useMemo(
    () => (shouldLoop ? [...baseRows, ...baseRows] : baseRows),
    [baseRows, shouldLoop]
  );

  // Classic EPG Jr. vertical auto-scroll (speed 0-7, default 3 = 55ms)
  const scrollIntervalMs = getGuideScrollIntervalMs(scrollSpeed);
  useEffect(() => {
    if (!shouldLoop) return;
    const el = gridContainerRef.current;
    if (!el) return;

    const loopHeight = baseRows.length * ROW_H;
    const timer = window.setInterval(() => {
      if (loopHeight <= el.clientHeight) return;
      if (el.scrollTop + 1 >= loopHeight) {
        el.scrollTop = 0;
      } else {
        el.scrollTop += 1;
      }
    }, scrollIntervalMs);

    return () => window.clearInterval(timer);
  }, [shouldLoop, baseRows.length, scrollIntervalMs]);

  const bottomTickerChannels = useMemo(() => {
    const tunable = channels.filter((c) => c.format !== 'epgjr');
    const sourceList = tunable.length > 0 ? tunable : channels;
    const mapped = sourceList.slice(0, 8).map((ch) => {
      const chProgs = channelProgramsMap.get(ch.id) ?? [];
      const activeProg =
        chProgs.find((p) => p.start <= nowMs && p.stop > nowMs)?.title || ch.name;
      return {
        number: ch.number,
        programName: activeProg.toUpperCase(),
      };
    });
    if (mapped.length === 1) {
      return [mapped[0], mapped[0]];
    }
    return mapped;
  }, [channels, channelProgramsMap, nowMs]);

  const dateStr = formatEpgJrDate(nowMs);
  const clockStr = formatEpgJrClock(nowMs);
  const scaleX = stageSize.w / STAGE_W;
  const scaleY = stageSize.h / STAGE_H;

  const stageBg = '#000000';
  const headerBg = '#000000';
  const cellBg = '#000000';
  const outlineColor = '#3B82F6';
  const rowDividerColor = '#2563EB';
  const accentColor = '#FACC15';
  const textColor = '#FFFFFF';
  const titleColor = '#FFFFFF';

  return (
    <div
      ref={outerRef}
      className="font-prevue-list absolute inset-0 overflow-hidden select-none pointer-events-none uppercase"
      style={
        {
          backgroundColor: stageBg,
          color: textColor,
          fontFamily: '"PrevueList", "VT323", monospace',
          '--font-pixel': '"PrevueList", "VT323", monospace',
          '--font-osd': '"PrevueList", "VT323", monospace',
          '--font-data': '"PrevueList", "VT323", monospace',
        } as React.CSSProperties
      }
    >
      <div
        className={`absolute top-0 left-0 flex flex-col overflow-hidden ${
          prevueStyle ? '' : 'p-[4px]'
        }`}
        style={{
          width: `${STAGE_W}px`,
          height: `${STAGE_H}px`,
          backgroundColor: stageBg,
          transform: `scale(${scaleX}, ${scaleY})`,
          transformOrigin: 'top left',
        }}
      >
        {prevueStyle && (
          <PrevueTopAdBanner
            heightPx={STAGE_H / 2}
            dividerColor={accentColor}
            backgroundColor={stageBg}
          />
        )}

        {/* Row 1 (Standard EPG Jr. only): Top Bar — "(FIRST WORD) CABLE TV GUIDE" centered */}
        {!prevueStyle && (
          <header
            className="h-[42px] px-3 border-2 flex items-center justify-center shrink-0"
            style={{
              backgroundColor: headerBg,
              borderColor: outlineColor,
            }}
          >
            <span
              className="font-pixel text-[21px] leading-none tracking-wider truncate uppercase"
              style={{ color: titleColor }}
            >
              {firstPlaylistWord} CABLE TV GUIDE
            </span>
          </header>
        )}

        {/* Date (Left) & Live Clock (Right) */}
        <div
          className={`${
            prevueStyle ? 'h-[36px] border-t-0' : 'h-[38px]'
          } px-4 border-x-2 border-b-2 flex items-center justify-between gap-4 shrink-0`}
          style={{
            backgroundColor: headerBg,
            borderColor: outlineColor,
          }}
        >
          <span
            className="font-pixel text-[18px] leading-none tabular-nums whitespace-nowrap uppercase"
            style={{ color: textColor }}
          >
            {dateStr}
          </span>
          <span
            className="font-pixel text-[18px] leading-none tabular-nums whitespace-nowrap uppercase"
            style={{ color: textColor }}
          >
            {clockStr}
          </span>
        </div>

        {/* Scrolling Lineup (6 rows = 204px in Prevue style; 10 rows = 340px in standard EPG Jr.) */}
        <div
          ref={gridContainerRef}
          className="border-x-2 border-b-2 overflow-hidden shrink-0"
          style={{
            height: `${visibleRowCount * ROW_H}px`,
            backgroundColor: cellBg,
            borderColor: outlineColor,
          }}
        >
          {renderedRows.map((row, idx) => {
            if (row.kind === 'timeslot') {
              return (
                <div
                  key={`${idx}-${row.key}`}
                  className="w-full px-4 flex items-center justify-center gap-4 shrink-0"
                  style={{
                    height: `${ROW_H}px`,
                    backgroundColor: headerBg,
                    borderTop: `2px solid ${row.color}`,
                    borderBottom: `2px solid ${row.color}`,
                  }}
                >
                  <SixLineBarSquare color={row.color} size={17} />
                  <span
                    className="font-pixel text-[18px] leading-none tabular-nums whitespace-nowrap uppercase"
                    style={{ color: textColor }}
                  >
                    {row.label}
                  </span>
                  <SixLineBarSquare color={row.color} size={17} />
                </div>
              );
            }

            const callsignLabel = (
              row.channel.callsign || row.channel.name
            ).toUpperCase();

            return (
              <div
                key={`${idx}-${row.key}`}
                className="w-full px-3 border-b flex items-center text-left"
                style={{
                  height: `${ROW_H}px`,
                  backgroundColor: cellBg,
                  borderColor: rowDividerColor,
                }}
              >
                <span
                  className="font-osd text-[18px] leading-none truncate w-full uppercase tabular-nums"
                  style={{ color: textColor }}
                >
                  {row.channel.number} {callsignLabel}-{row.programText}
                </span>
              </div>
            );
          })}
        </div>

        {/* Bottom Bar (Standard EPG Jr. only) with Scrolling Multi-Color Six-Line Bar Squares */}
        {!prevueStyle && (
          <footer
            className="mt-[6px] h-[46px] border-2 flex items-center overflow-hidden shrink-0"
            style={{
              backgroundColor: headerBg,
              borderColor: outlineColor,
            }}
          >
            <div className="w-full overflow-hidden whitespace-nowrap flex items-center">
              <div
                className="weather-ticker-track items-center text-[19px] leading-none uppercase"
                style={{ color: textColor }}
              >
                {[0, 1].map((dupIdx) => (
                  <div
                    key={dupIdx}
                    aria-hidden={dupIdx === 1}
                    className="inline-flex items-center gap-3 pr-3"
                  >
                    {(bottomTickerChannels.length > 0
                      ? bottomTickerChannels
                      : [{ number: 16, programName: 'EPG JR. GUIDE CHANNEL' }]
                    ).map((item, itemIdx) => {
                      const c1 = SLOT_BAR_COLORS[(itemIdx * 2) % SLOT_BAR_COLORS.length];
                      const c2 =
                        SLOT_BAR_COLORS[(itemIdx * 2 + 1) % SLOT_BAR_COLORS.length];
                      return (
                        <React.Fragment key={`${dupIdx}-${item.number}-${itemIdx}`}>
                          <SixLineBarSquare color={c1} size={16} />
                          <span className="font-pixel whitespace-nowrap">
                            WELCOME TO {firstPlaylistWord} CABLE!
                          </span>
                          <SixLineBarSquare color={c2} size={16} />
                          <span className="font-pixel whitespace-nowrap tabular-nums">
                            CH {item.number} {item.programName}
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
