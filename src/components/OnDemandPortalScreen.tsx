import React, { useMemo } from 'react';

interface OnDemandPortalScreenProps {
  onOpenMenu?: () => void;
}

/**
 * Retro 2000s cable box Video-on-Demand portal slate (4:3 pillarboxed inside black).
 * Mirrors the classic tangerine-to-burgundy broadcast gradient, glowing right-hand
 * radial spiral fan, cream-yellow italicized "1" emblem with rotated red "ON DEMAND"
 * lettering running bottom-to-top inside its stem, and "Press MENU to watch now" CTA.
 */
export const OnDemandPortalScreen: React.FC<OnDemandPortalScreenProps> = ({
  onOpenMenu,
}) => {
  // Generate 30 sweeping Bezier radial lines curving from the mid-right focal point down toward bottom
  const spiralPaths = useMemo(() => {
    const fx = 528; // mid-right focal X (640x480 coordinate space)
    const fy = 222; // mid-right focal Y
    const count = 30;
    const paths: Array<{ d: string; opacity: number; width: number }> = [];
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      // Fan radiates left-and-up slightly at top, then sweeps strongly down and right/left to bottom edge
      const angle = (-1.15 + t * 2.55); // radians spread
      const r1 = 95 + t * 140;
      const r2 = 240 + Math.sin(t * Math.PI) * 190;
      const endAngle = angle + 0.52 + t * 0.25;

      const c1x = fx - Math.cos(angle) * r1 * 0.72;
      const c1y = fy + Math.sin(angle) * r1 * 0.85;
      const c2x = fx - Math.cos(angle + 0.28) * r2 * 0.88;
      const c2y = fy + Math.sin(angle + 0.28) * r2 * 1.15 + t * 110;
      const ex = fx - Math.cos(endAngle) * 440;
      const ey = fy + Math.sin(endAngle) * 420 + 60 + t * 130;

      paths.push({
        d: `M ${fx} ${fy} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`,
        opacity: 0.14 + Math.sin(t * Math.PI) * 0.34,
        width: 0.9 + Math.sin(t * Math.PI) * 0.9,
      });
    }
    return paths;
  }, []);

  return (
    <div
      className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden select-none"
      onClick={(e) => {
        if (onOpenMenu) {
          e.stopPropagation();
          onOpenMenu();
        }
      }}
      role="region"
      aria-label="ON DEMAND Portal — Press MENU to watch now"
    >
      {/* Centered 4:3 Standard-Definition Frame with Black Pillarbox Bars */}
      <div
        className="relative h-full max-w-full aspect-[4/3] overflow-hidden"
        style={{
          background:
            'linear-gradient(180deg, #FF8A00 0%, #F53D00 36%, #BF180E 69%, #4A000A 100%)',
        }}
      >
        {/* Right-Side Sweeping Radial Spiral Fan Overlay */}
        <svg
          viewBox="0 0 640 480"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full pointer-events-none vod-spiral-pulse"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="vodFocalGlow" cx="82.5%" cy="46.25%" r="48%">
              <stop offset="0%" stopColor="#FFF5B8" stopOpacity="0.68" />
              <stop offset="22%" stopColor="#FFC13B" stopOpacity="0.34" />
              <stop offset="55%" stopColor="#FF5500" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#800008" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="vodLineGrad" x1="100%" y1="30%" x2="25%" y2="100%">
              <stop offset="0%" stopColor="#FFF3A8" stopOpacity="0.95" />
              <stop offset="48%" stopColor="#FFB833" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#FF6A00" stopOpacity="0.08" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width="640" height="480" fill="url(#vodFocalGlow)" />

          <g fill="none" stroke="url(#vodLineGrad)" strokeLinecap="round">
            {spiralPaths.map((line, idx) => (
              <path
                key={idx}
                d={line.d}
                strokeWidth={line.width}
                strokeOpacity={line.opacity}
              />
            ))}
          </g>
        </svg>

        {/* Soft Top-to-Bottom SD Broadcast Vignette */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at 50% 45%, transparent 48%, rgba(35, 0, 4, 0.42) 100%)',
          }}
        />

        {/* Foreground Portal Lockup: Left Numeral "1" Emblem + Right CTA Copy */}
        <div className="relative z-10 w-full h-full flex items-center justify-center px-[7%]">
          <div className="w-full flex items-center justify-center gap-[5%] sm:gap-[6%]">
            {/* Left Focal Emblem: Large bold italicized pale cream-yellow "1" with glowing red-orange echo layers */}
            <div className="relative shrink-0 w-[34%] max-w-[230px] aspect-[3/4] flex items-center justify-center vod-emblem-pulse">
              <svg
                viewBox="0 0 220 300"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="vodOneFill" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#FFFCE0" />
                    <stop offset="55%" stopColor="#FFF2B2" />
                    <stop offset="100%" stopColor="#FFE17D" />
                  </linearGradient>
                </defs>

                {/* Soft glowing red-orange echo layers offset behind numeral "1" */}
                <g transform="skewX(-12) translate(28, 0)">
                  <path
                    d="M 118 28 L 154 28 L 154 274 L 92 274 L 92 92 L 50 112 L 42 74 Z"
                    fill="#A61100"
                    fillOpacity="0.28"
                    transform="translate(-28, 12)"
                  />
                  <path
                    d="M 118 28 L 154 28 L 154 274 L 92 274 L 92 92 L 50 112 L 42 74 Z"
                    fill="#D92900"
                    fillOpacity="0.38"
                    transform="translate(-17, 7)"
                  />
                  <path
                    d="M 118 28 L 154 28 L 154 274 L 92 274 L 92 92 L 50 112 L 42 74 Z"
                    fill="#FF4A00"
                    fillOpacity="0.46"
                    transform="translate(-8, 3)"
                  />

                  {/* Main Pale Cream-Yellow Numeral "1" */}
                  <path
                    d="M 118 28 L 154 28 L 154 274 L 92 274 L 92 92 L 50 112 L 42 74 Z"
                    fill="url(#vodOneFill)"
                  />

                  {/* Thin uppercase rotated red "ON DEMAND" running bottom-to-top inside stem */}
                  <text
                    x="125"
                    y="256"
                    fill="#C91408"
                    fontSize="26"
                    fontWeight="500"
                    letterSpacing="2.4"
                    fontFamily='ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
                    transform="rotate(-90 125 256)"
                  >
                    ON DEMAND
                  </text>
                </g>
              </svg>
            </div>

            {/* Right Call-to-Action Text */}
            <div className="min-w-0 flex-1 text-left">
              <div
                className="font-sans-preset italic font-medium text-white leading-[1.15] tracking-tight"
                style={{
                  fontSize: 'clamp(1.1rem, 4.6vw, 3.1rem)',
                  textShadow:
                    '0 3px 10px rgba(45, 0, 5, 0.72), 0 1px 2px rgba(0, 0, 0, 0.85)',
                }}
              >
                <div>Press MENU</div>
                <div className="font-normal opacity-95">to watch now</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
