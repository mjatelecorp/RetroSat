import React, { useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { useBroadcastTestTone } from '../utils/testTone';

interface EbuColorBarsScreenProps {
  isMuted: boolean;
  volume: number;
}

const EBU_BARS = [
  { name: 'Pure White', color: '#FFFFFF' },
  { name: 'Yellow', color: '#FFFF00' },
  { name: 'Cyan', color: '#00FFFF' },
  { name: 'Green', color: '#00FF00' },
  { name: 'Magenta', color: '#FF00FF' },
  { name: 'Red', color: '#FF0000' },
  { name: 'Deep Blue', color: '#0000FF' },
  { name: 'Pure Black', color: '#000000' },
] as const;

/**
 * Full-height 8-bar EBU broadcast test pattern (Channel 74: EBU Color Bars Test Signal).
 * Centered 4:3 frame with solid black pillarbox bars and razor-sharp edges.
 * Zero text, grids, or logos cover the bars by default.
 */
export const EbuColorBarsScreen: React.FC<EbuColorBarsScreenProps> = ({
  isMuted,
  volume,
}) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [scanlines, setScanlines] = useState(false);
  const [toneEnabled, setToneEnabled] = useState(false);

  useBroadcastTestTone(toneEnabled, isMuted, volume, 1000);

  return (
    <div
      className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden select-none group"
      role="region"
      aria-label="EBU Color Bars Test Signal — 8-bar full-height broadcast alignment feed"
    >
      {/* Centered 4:3 Standard-Definition Frame with Black Pillarbox Bars */}
      <div className="relative h-full max-w-full aspect-[4/3] overflow-hidden bg-black">
        {/* 8 Equal-Width Full-Height Vertical Bars */}
        <div className="w-full h-full grid grid-cols-8">
          {EBU_BARS.map((bar) => (
            <div
              key={bar.name}
              className="h-full w-full"
              style={{ backgroundColor: bar.color }}
            />
          ))}
        </div>

        {/* Optional CRT Scanlines (OFF by default) */}
        {scanlines && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-30"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, rgba(0,0,0,0.6) 0px, rgba(0,0,0,0.6) 1px, transparent 1px, transparent 3px)',
            }}
          />
        )}
      </div>

      {/* Subtle corner toggle for optional analog effects */}
      <div
        className="absolute top-2.5 right-2.5 z-30 flex flex-col items-end gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setPanelOpen((prev) => !prev)}
          aria-label="EBU calibration options"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono uppercase tracking-wider border border-white/25 bg-black/80 text-white/90 hover:bg-black hover:text-white cursor-pointer transition-opacity ${
            panelOpen || scanlines || toneEnabled
              ? 'opacity-90'
              : 'opacity-0 group-hover:opacity-80 focus:opacity-100'
          }`}
        >
          {panelOpen ? (
            <X className="w-3.5 h-3.5" />
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">Test Signal</span>
        </button>

        {panelOpen && (
          <div className="w-60 border border-white/25 bg-black/92 backdrop-blur-sm p-3 text-xs font-mono text-slate-100 space-y-2.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 pb-1.5">
              <span className="uppercase tracking-wider text-cyan-300 font-semibold">
                EBU Controls
              </span>
              <span className="text-[10px] text-slate-400">CH 74</span>
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>CRT Scanlines</span>
              <input
                type="checkbox"
                checked={scanlines}
                onChange={(e) => setScanlines(e.target.checked)}
                className="accent-cyan-400 w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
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
