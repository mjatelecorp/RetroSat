import React, { useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { useBroadcastTestTone } from '../utils/testTone';

interface SmpteColorBarsScreenProps {
  isMuted: boolean;
  volume: number;
}

const UPPER_BARS = [
  { name: 'Light Gray', color: '#C0C0C0' },
  { name: 'Yellow', color: '#C0C000' },
  { name: 'Cyan', color: '#00C0C0' },
  { name: 'Green', color: '#00C000' },
  { name: 'Magenta', color: '#C000C0' },
  { name: 'Red', color: '#C00000' },
  { name: 'Deep Blue', color: '#0000C0' },
] as const;

const MIDDLE_BARS = [
  { name: 'Deep Blue', color: '#0000C0' },
  { name: 'Charcoal', color: '#131313' },
  { name: 'Magenta', color: '#C000C0' },
  { name: 'Charcoal', color: '#131313' },
  { name: 'Cyan', color: '#00C0C0' },
  { name: 'Charcoal', color: '#131313' },
  { name: 'Light Gray', color: '#C0C0C0' },
] as const;

/**
 * Authentic SMPTE EG 1 broadcast calibration slate (Channel 73: Color Bars Test Signal).
 * Centered 4:3 frame with solid black pillarbox bars and zero overlays by default.
 */
export const SmpteColorBarsScreen: React.FC<SmpteColorBarsScreenProps> = ({
  isMuted,
  volume,
}) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [scanlines, setScanlines] = useState(false);
  const [jitter, setJitter] = useState(false);
  const [toneEnabled, setToneEnabled] = useState(false);

  useBroadcastTestTone(toneEnabled, isMuted, volume, 1000);

  return (
    <div
      className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden select-none group"
      role="region"
      aria-label="Color Bars Test Signal — SMPTE broadcast calibration pattern"
    >
      {/* Centered 4:3 Standard-Definition Frame with Black Pillarbox Bars */}
      <div
        className={`relative h-full max-w-full aspect-[4/3] overflow-hidden bg-black ${
          jitter ? 'calibration-h-jitter' : ''
        }`}
      >
        {/* Upper Band (67% height): 7 primary vertical bars */}
        <div className="w-full h-[67%] grid grid-cols-7">
          {UPPER_BARS.map((bar, idx) => (
            <div
              key={idx}
              className="h-full w-full"
              style={{ backgroundColor: bar.color }}
              title={bar.name}
            />
          ))}
        </div>

        {/* Middle Reverse Band (8% height): 7 reverse-phase blocks */}
        <div className="w-full h-[8%] grid grid-cols-7">
          {MIDDLE_BARS.map((bar, idx) => (
            <div
              key={idx}
              className="h-full w-full"
              style={{ backgroundColor: bar.color }}
            />
          ))}
        </div>

        {/* Lower PLUGE / Sync Band (25% height): -I, White, +Q, Near-black, PLUGE steps, Charcoal */}
        <div className="w-full h-[25%] flex">
          <div className="h-full" style={{ width: '17.8572%', backgroundColor: '#00214C' }} />
          <div className="h-full" style={{ width: '17.8572%', backgroundColor: '#FFFFFF' }} />
          <div className="h-full" style={{ width: '17.8572%', backgroundColor: '#32006A' }} />
          <div className="h-full" style={{ width: '17.8572%', backgroundColor: '#131313' }} />
          {/* PLUGE triple step under bar 6 (1/7 width) */}
          <div className="h-full flex" style={{ width: '14.2856%' }}>
            <div className="h-full w-1/3" style={{ backgroundColor: '#000000' }} />
            <div className="h-full w-1/3" style={{ backgroundColor: '#131313' }} />
            <div className="h-full w-1/3" style={{ backgroundColor: '#262626' }} />
          </div>
          {/* Charcoal under bar 7 */}
          <div className="h-full" style={{ width: '14.2856%', backgroundColor: '#131313' }} />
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

      {/* Subtle corner toggle for optional analog effects (stays unobtrusive) */}
      <div
        className="absolute top-2.5 right-2.5 z-30 flex flex-col items-end gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setPanelOpen((prev) => !prev)}
          aria-label="Calibration options"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono uppercase tracking-wider border border-white/25 bg-black/80 text-white/90 hover:bg-black hover:text-white cursor-pointer transition-opacity ${
            panelOpen || scanlines || jitter || toneEnabled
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
              <span className="uppercase tracking-wider text-amber-300 font-semibold">
                SMPTE Controls
              </span>
              <span className="text-[10px] text-slate-400">CH 73</span>
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>CRT Scanlines</span>
              <input
                type="checkbox"
                checked={scanlines}
                onChange={(e) => setScanlines(e.target.checked)}
                className="accent-amber-400 w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>Horizontal Jitter</span>
              <input
                type="checkbox"
                checked={jitter}
                onChange={(e) => setJitter(e.target.checked)}
                className="accent-amber-400 w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-1.5">
                {toneEnabled && !isMuted ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                )}
                1 kHz Test Tone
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
