import React, { useMemo, useState } from 'react';
import { RotateCcw, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { useBroadcastTestTone } from '../utils/testTone';

interface GeometryTestScreenProps {
  isMuted: boolean;
  volume: number;
}

const TOTAL_COLS = 18; // 1 red border cell + 16 inner white cells + 1 red border cell
const TOTAL_ROWS = 14; // 1 red border cell + 12 inner white cells + 1 red border cell
const VB_W = 1440;
const VB_H = 1080; // Exact 4:3 aspect ratio
const CELL_W = VB_W / TOTAL_COLS; // 80
const CELL_H = VB_H / TOTAL_ROWS; // ~77.1428

function renderGridLayer(strokeColor: string, dotColor: string, strokeWidth: number) {
  const innerLeft = CELL_W;
  const innerRight = (TOTAL_COLS - 1) * CELL_W;
  const innerTop = CELL_H;
  const innerBottom = (TOTAL_ROWS - 1) * CELL_H;

  const whiteVLines: number[] = [];
  for (let c = 2; c < TOTAL_COLS - 1; c += 1) {
    whiteVLines.push(c * CELL_W);
  }
  const whiteHLines: number[] = [];
  for (let r = 2; r < TOTAL_ROWS - 1; r += 1) {
    whiteHLines.push(r * CELL_H);
  }

  return (
    <>
      {/* Inner 16x12 matrix grid lines */}
      {whiteVLines.map((x) => (
        <line
          key={`iv-${x}`}
          x1={x}
          y1={innerTop}
          x2={x}
          y2={innerBottom}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          shapeRendering="crispEdges"
        />
      ))}
      {whiteHLines.map((y) => (
        <line
          key={`ih-${y}`}
          x1={innerLeft}
          y1={y}
          x2={innerRight}
          y2={y}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          shapeRendering="crispEdges"
        />
      ))}
      {/* Inner 16x12 centered registration dots */}
      {Array.from({ length: TOTAL_ROWS - 2 }, (_, ri) => {
        const r = ri + 1;
        const cy = (r + 0.5) * CELL_H;
        return Array.from({ length: TOTAL_COLS - 2 }, (_, ci) => {
          const c = ci + 1;
          const cx = (c + 0.5) * CELL_W;
          return (
            <circle
              key={`id-${r}-${c}`}
              cx={cx}
              cy={cy}
              r={4.2}
              fill={dotColor}
              shapeRendering="geometricPrecision"
            />
          );
        });
      })}
    </>
  );
}

/**
 * CRT convergence and overscan calibration pattern (Channel 75: Geometry Test Signal).
 * Centered 4:3 frame with solid black pillarbox bars, 1-cell-thick red overscan border
 * with red registration dots, and an inner 16x12 crisp white convergence matrix.
 */
export const GeometryTestScreen: React.FC<GeometryTestScreenProps> = ({
  isMuted,
  volume,
}) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [scanlines, setScanlines] = useState(false);
  const [convX, setConvX] = useState(0); // -12..12 px RGB convergence test offset
  const [convY, setConvY] = useState(0); // -12..12 px RGB convergence test offset
  const [toneEnabled, setToneEnabled] = useState(false);

  useBroadcastTestTone(toneEnabled, isMuted, volume, 1000);

  const hasConvOffset = convX !== 0 || convY !== 0;

  const borderData = useMemo(() => {
    const outerVLines: number[] = [];
    for (let c = 0; c <= TOTAL_COLS; c += 1) {
      outerVLines.push(c * CELL_W);
    }
    const outerHLines: number[] = [];
    for (let r = 0; r <= TOTAL_ROWS; r += 1) {
      outerHLines.push(r * CELL_H);
    }
    const borderDots: Array<{ cx: number; cy: number; key: string }> = [];
    for (let r = 0; r < TOTAL_ROWS; r += 1) {
      for (let c = 0; c < TOTAL_COLS; c += 1) {
        const isBorder =
          r === 0 || r === TOTAL_ROWS - 1 || c === 0 || c === TOTAL_COLS - 1;
        if (!isBorder) continue;
        borderDots.push({
          key: `bd-${r}-${c}`,
          cx: (c + 0.5) * CELL_W,
          cy: (r + 0.5) * CELL_H,
        });
      }
    }
    return { outerVLines, outerHLines, borderDots };
  }, []);

  const primaryInnerLayer = useMemo(
    () => renderGridLayer('#FFFFFF', '#FFFFFF', 2.8),
    []
  );
  const redShiftLayer = useMemo(
    () => renderGridLayer('#FF2A2A', '#FF2A2A', 2.6),
    []
  );
  const cyanShiftLayer = useMemo(
    () => renderGridLayer('#00E5FF', '#00E5FF', 2.6),
    []
  );

  const innerLeft = CELL_W;
  const innerRight = (TOTAL_COLS - 1) * CELL_W;
  const innerTop = CELL_H;
  const innerBottom = (TOTAL_ROWS - 1) * CELL_H;

  return (
    <div
      className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden select-none group"
      role="region"
      aria-label="Geometry Test Signal — 16x12 CRT convergence and overscan calibration grid"
    >
      {/* Centered 4:3 Standard-Definition Frame with Black Pillarbox Bars */}
      <div className="relative h-full max-w-full aspect-[4/3] overflow-hidden bg-black">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          preserveAspectRatio="none"
          className="w-full h-full block"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          {/* Solid black calibration background */}
          <rect x={0} y={0} width={VB_W} height={VB_H} fill="#000000" />

          {/* Optional RGB convergence test shift layers (only rendered when sliders != 0) */}
          {hasConvOffset ? (
            <>
              <g
                transform={`translate(${convX}, ${convY})`}
                style={{ mixBlendMode: 'screen' }}
                opacity={0.9}
              >
                {redShiftLayer}
              </g>
              <g
                transform={`translate(${-convX}, ${-convY})`}
                style={{ mixBlendMode: 'screen' }}
                opacity={0.9}
              >
                {cyanShiftLayer}
              </g>
              <g style={{ mixBlendMode: 'screen' }} opacity={0.7}>
                {primaryInnerLayer}
              </g>
            </>
          ) : (
            primaryInnerLayer
          )}

          {/* Outer 1-cell-thick Red Overscan Border Grid */}
          {/* Outer frame rectangle (inset slightly so full stroke is visible) */}
          <rect
            x={2}
            y={2}
            width={VB_W - 4}
            height={VB_H - 4}
            fill="none"
            stroke="#FF0000"
            strokeWidth={4}
            shapeRendering="crispEdges"
          />
          {/* Inner red boundary separating red ring from 16x12 white matrix */}
          <rect
            x={innerLeft}
            y={innerTop}
            width={innerRight - innerLeft}
            height={innerBottom - innerTop}
            fill="none"
            stroke="#FF0000"
            strokeWidth={3.2}
            shapeRendering="crispEdges"
          />

          {/* Red tick dividers along top & bottom 1-cell border rows */}
          {borderData.outerVLines.slice(1, -1).map((x) => (
            <React.Fragment key={`rv-${x}`}>
              <line
                x1={x}
                y1={0}
                x2={x}
                y2={innerTop}
                stroke="#FF0000"
                strokeWidth={3}
                shapeRendering="crispEdges"
              />
              <line
                x1={x}
                y1={innerBottom}
                x2={x}
                y2={VB_H}
                stroke="#FF0000"
                strokeWidth={3}
                shapeRendering="crispEdges"
              />
            </React.Fragment>
          ))}

          {/* Red tick dividers along left & right 1-cell border columns */}
          {borderData.outerHLines.slice(1, -1).map((y) => (
            <React.Fragment key={`rh-${y}`}>
              <line
                x1={0}
                y1={y}
                x2={innerLeft}
                y2={y}
                stroke="#FF0000"
                strokeWidth={3}
                shapeRendering="crispEdges"
              />
              <line
                x1={innerRight}
                y1={y}
                x2={VB_W}
                y2={y}
                stroke="#FF0000"
                strokeWidth={3}
                shapeRendering="crispEdges"
              />
            </React.Fragment>
          ))}

          {/* Centered red registration dots inside every border cell */}
          {borderData.borderDots.map((dot) => (
            <circle
              key={dot.key}
              cx={dot.cx}
              cy={dot.cy}
              r={4.5}
              fill="#FF0000"
              shapeRendering="geometricPrecision"
            />
          ))}
        </svg>

        {/* Optional CRT Scanlines (OFF by default) */}
        {scanlines && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-35"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 1px, transparent 1px, transparent 3px)',
            }}
          />
        )}
      </div>

      {/* Subtle corner toggle for optional diagnostic overlays */}
      <div
        className="absolute top-2.5 right-2.5 z-30 flex flex-col items-end gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setPanelOpen((prev) => !prev)}
          aria-label="Geometry diagnostic options"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono uppercase tracking-wider border border-white/25 bg-black/80 text-white/90 hover:bg-black hover:text-white cursor-pointer transition-opacity ${
            panelOpen || scanlines || hasConvOffset || toneEnabled
              ? 'opacity-90'
              : 'opacity-0 group-hover:opacity-80 focus:opacity-100'
          }`}
        >
          {panelOpen ? (
            <X className="w-3.5 h-3.5" />
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">Diagnostics</span>
        </button>

        {panelOpen && (
          <div className="w-64 border border-white/25 bg-black/92 backdrop-blur-sm p-3 text-xs font-mono text-slate-100 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 pb-1.5">
              <span className="uppercase tracking-wider text-rose-400 font-semibold">
                Geometry Tools
              </span>
              <span className="text-[10px] text-slate-400">CH 75 · 16×12</span>
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>CRT Scanlines</span>
              <input
                type="checkbox"
                checked={scanlines}
                onChange={(e) => setScanlines(e.target.checked)}
                className="accent-rose-400 w-4 h-4 cursor-pointer"
              />
            </label>

            <div className="space-y-2 border-t border-white/10 pt-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">H-Convergence</span>
                <span className="text-cyan-300 tabular-nums">
                  {convX > 0 ? `+${convX}` : convX}px
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={convX}
                onChange={(e) => setConvX(Number(e.target.value))}
                className="w-full accent-rose-400 cursor-pointer"
              />

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">V-Convergence</span>
                <span className="text-cyan-300 tabular-nums">
                  {convY > 0 ? `+${convY}` : convY}px
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={convY}
                onChange={(e) => setConvY(Number(e.target.value))}
                className="w-full accent-rose-400 cursor-pointer"
              />

              {hasConvOffset && (
                <button
                  type="button"
                  onClick={() => {
                    setConvX(0);
                    setConvY(0);
                  }}
                  className="w-full flex items-center justify-center gap-1 py-1 text-[10px] uppercase tracking-wider border border-white/20 hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Alignment</span>
                </button>
              )}
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer border-t border-white/10 pt-2">
              <span className="flex items-center gap-1.5">
                {toneEnabled && !isMuted ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                )}
                1 kHz Ref Tone
              </span>
              <input
                type="checkbox"
                checked={toneEnabled}
                onChange={(e) => setToneEnabled(e.target.checked)}
                className="accent-emerald-400 w-4 h-4 cursor-pointer"
              />
            </label>

            {toneEnabled && isMuted && (
              <p className="text-[10px] text-amber-300/90 leading-snug">
                Muted — unmute via remote MUTE to hear 1 kHz tone.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
