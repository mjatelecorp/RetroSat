import React, { useEffect, useState } from 'react';

const PORTRAIT_OPENER_SRC = '/assets/aistudio/New_Project_3_802f15b5.png';
const LANDSCAPE_OPENER_SRC = '/assets/aistudio/New_Project_4_01bd479d.png';
const HOLD_MS = 2200;
const FADE_MS = 450;

export const AppOpener: React.FC = () => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, HOLD_MS);
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, HOLD_MS + FADE_MS);

    const dismiss = () => {
      setPhase((prev) => (prev === 'visible' ? 'fading' : prev));
      window.setTimeout(() => setPhase('done'), FADE_MS);
    };
    window.addEventListener('keydown', dismiss, { once: true });

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', dismiss);
    };
  }, []);

  if (phase === 'done') return null;

  const handleDismiss = () => {
    if (phase !== 'visible') return;
    setPhase('fading');
    window.setTimeout(() => setPhase('done'), FADE_MS);
  };

  return (
    <div
      role="presentation"
      onClick={handleDismiss}
      className={`fixed inset-0 z-[9999] bg-[#0B66B8] flex items-center justify-center transition-opacity ease-out cursor-pointer select-none ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
      aria-label="RetroSat IPTV Player"
    >
      <picture className="w-full h-full block">
        <source media="(orientation: landscape)" srcSet={LANDSCAPE_OPENER_SRC} />
        <img
          src={PORTRAIT_OPENER_SRC}
          alt="RetroSat IPTV Player"
          className="w-full h-full object-cover object-center"
          draggable={false}
        />
      </picture>
    </div>
  );
};
