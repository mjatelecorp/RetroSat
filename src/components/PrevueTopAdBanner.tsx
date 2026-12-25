import React, { useEffect, useState } from 'react';

interface PrevueTopAdBannerProps {
  heightPx?: number;
  dividerColor?: string;
  backgroundColor?: string;
}

const PREVUE_AD_DURATION_MS = 10_000;

const PREVUE_ADS = [
  {
    id: 'dawn',
    src: '/assets/aistudio/RetroSat_Prevue_Dawn_f55d354d.png',
    alt: 'RetroSat Prevue Dawn',
  },
  {
    id: 'day',
    src: '/assets/aistudio/RetroSat_Prevue_Day_62eebd39.png',
    alt: 'RetroSat Prevue Day',
  },
  {
    id: 'noon',
    src: '/assets/aistudio/RetroSat_Prevue_Noon_ea314d8d.png',
    alt: 'RetroSat Prevue Noon',
  },
  {
    id: 'night',
    src: '/assets/aistudio/RetroSat_Prevue_Night_83d5251c.png',
    alt: 'RetroSat Prevue Night',
  },
] as const;

export const PrevueTopAdBanner: React.FC<PrevueTopAdBannerProps> = ({
  heightPx = 240,
  dividerColor = '#FACC15',
  backgroundColor = '#071645',
}) => {
  const [adIdx, setAdIdx] = useState(0);

  // Rotate RetroSat Prevue banner ads every 10 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setAdIdx((prev) => (prev + 1) % PREVUE_ADS.length);
    }, PREVUE_AD_DURATION_MS);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="relative w-full shrink-0 border-b-4 overflow-hidden"
      style={{
        height: `${heightPx}px`,
        borderColor: dividerColor,
        backgroundColor,
      }}
    >
      {PREVUE_ADS.map((ad, idx) => (
        <img
          key={ad.id}
          src={ad.src}
          alt={ad.alt}
          className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
            idx === adIdx ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}
    </div>
  );
};
