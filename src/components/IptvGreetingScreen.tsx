import React from 'react';

/**
 * Retro teletext / CRT welcome slate (Channel 03: IPTV Greeting).
 * Renders inside a centered 4:3 standard-definition frame with solid black pillarbox bars.
 */
export const IptvGreetingScreen: React.FC = () => {
  const cascadeRows = [
    { top: '12%', left: '12%', color: 'rgba(148, 176, 245, 0.24)', delay: '0ms', glow: 'none' },
    { top: '20.5%', left: '22%', color: 'rgba(176, 200, 255, 0.44)', delay: '140ms', glow: 'none' },
    { top: '29%', left: '32%', color: 'rgba(214, 228, 255, 0.70)', delay: '280ms', glow: '0 0 8px rgba(190, 215, 255, 0.25)' },
    {
      top: '37.5%',
      left: '42%',
      color: '#FFFFFF',
      delay: '420ms',
      glow: '0 0 12px rgba(255, 255, 255, 0.55), 2px 2px 0 rgba(0, 12, 68, 0.55)',
    },
  ];

  return (
    <div
      className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden select-none"
      role="region"
      aria-label="IPTV Greeting — welcome to RETROSAT IPTV PLAYER"
    >
      {/* Centered 4:3 Standard-Definition Frame with Black Pillarbox Bars */}
      <div
        className="relative h-full max-w-full aspect-[4/3] overflow-hidden"
        style={{ backgroundColor: '#0A259E' }}
      >
        {/* Subtle CRT Scanline Sheen */}
        <div
          className="absolute inset-0 pointer-events-none z-20 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 3px)',
          }}
        />

        {/* Soft CRT Edge Vignette */}
        <div
          className="absolute inset-0 pointer-events-none z-20"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, transparent 58%, rgba(2, 8, 46, 0.55) 100%)',
          }}
        />

        {/* Sharp 45° Diagonal Extrusion / Drop Shadow (from bottom of title block to lower-right corner) */}
        <svg
          viewBox="0 0 640 480"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none z-0"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="greetingShadowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#008F6A" />
              <stop offset="48%" stopColor="#12B89A" />
              <stop offset="100%" stopColor="#65FCEB" />
            </linearGradient>
          </defs>
          {/* Extrusion projected cleanly at 45° from title banner edges (x: 248..540, y: 312..392) down-right */}
          <polygon
            points="248,392 540,392 540,312 640,412 640,480 336,480"
            fill="url(#greetingShadowGrad)"
          />
          {/* Subtle inner darker seam along bottom edge for crisp 3D teletext step */}
          <polygon
            points="248,392 540,392 562,414 270,414"
            fill="rgba(0, 72, 54, 0.32)"
          />
        </svg>

        {/* Cascading "HELLO" Typography (4 staggered monospace/bitmap instances) */}
        <div className="relative z-10 w-full h-full teletext-crt-flicker">
          {cascadeRows.map((row, idx) => (
            <div
              key={idx}
              className="absolute font-vt323 uppercase tracking-[0.22em] leading-none teletext-cascade-step whitespace-nowrap"
              style={{
                top: row.top,
                left: row.left,
                color: row.color,
                textShadow: row.glow,
                fontSize: 'clamp(1.75rem, 8.2vw, 4.9rem)',
                animationDelay: row.delay,
              }}
            >
              HELLO
            </div>
          ))}

          {/* Lower Title Block: "welcome to" + white teletext block banner */}
          <div
            className="absolute flex items-center gap-[3.5%]"
            style={{
              left: '8.5%',
              right: '15.6%',
              top: '65%',
              height: '16.8%',
            }}
          >
            {/* Left lowercase monospace label */}
            <div
              className="shrink-0 font-share-tech text-white leading-none lowercase tracking-wide whitespace-nowrap"
              style={{
                fontSize: 'clamp(0.75rem, 2.35vw, 1.45rem)',
                textShadow: '2px 2px 0 rgba(0, 12, 68, 0.75)',
              }}
            >
              welcome to
            </div>

            {/* Right bold two-line white block banner with teletext green condensed lettering */}
            <div
              className="flex-1 min-w-0 h-full bg-white flex flex-col justify-center overflow-hidden relative"
              style={{
                boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.9)',
                backgroundImage:
                  'linear-gradient(to right, rgba(0,143,106,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,143,106,0.06) 1px, transparent 1px)',
                backgroundSize: '8px 8px',
              }}
            >
              <div
                className="w-full px-[5%] flex flex-col justify-center leading-[0.95] font-share-tech font-bold uppercase tracking-[0.06em]"
                style={{ color: '#009E60' }}
              >
                <span
                  className="block truncate"
                  style={{ fontSize: 'clamp(0.9rem, 3.6vw, 2.15rem)' }}
                >
                  RETROSAT
                </span>
                <span
                  className="block truncate tracking-[0.09em]"
                  style={{
                    fontSize: 'clamp(0.62rem, 2.15vw, 1.28rem)',
                    color: '#008253',
                  }}
                >
                  IPTV PLAYER
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
