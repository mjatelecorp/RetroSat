import React from 'react';
import type { ReceiverSkin } from '../types/iptv';

interface ReceiverEmblemProps {
  skin: ReceiverSkin;
  className?: string;
}

export const ReceiverEmblem: React.FC<ReceiverEmblemProps> = ({
  skin,
  className = 'w-7 h-6',
}) => {
  switch (skin.id) {
    case 'retro':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="2" fill="#0F224A" stroke="#345CA3" strokeWidth="1.5" />
          <rect x="4" y="5" width="9" height="6" fill="#F59E0B" />
          <rect x="15" y="5" width="9" height="6" fill="#EF4444" />
          <rect x="4" y="13" width="9" height="6" fill="#10B981" />
          <rect x="15" y="13" width="9" height="6" fill="#3B82F6" />
        </svg>
      );

    case 'vintage':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="2" fill="#27303A" stroke="#566575" strokeWidth="1.5" />
          <rect x="4" y="4" width="20" height="7" fill="#F4ECD8" />
          <rect x="4" y="13" width="20" height="3" fill="#D94A38" />
          <rect x="4" y="17.5" width="14" height="2.5" fill="#94A3B8" />
        </svg>
      );

    case 'premium':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="5" fill="#181A1F" stroke="#343945" strokeWidth="1.5" />
          <rect x="5" y="6" width="18" height="12" rx="3" fill="#22252D" stroke="#F5C451" strokeWidth="1.5" />
          <circle cx="14" cy="12" r="2.6" fill="#F5C451" />
        </svg>
      );

    case 'rad_lad':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="2" fill="#020502" stroke="#22C55E" strokeWidth="1.5" />
          <path d="M6 8 L11 12 L6 16" fill="none" stroke="#39FF14" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="13" y="14.5" width="9" height="2.5" fill="#39FF14" />
        </svg>
      );

    case 'classic':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="2" fill="#0A2166" stroke="#3B6BE0" strokeWidth="1.5" />
          <rect x="4" y="5" width="20" height="4" fill="#FACC15" />
          <rect x="4" y="11" width="12" height="3.5" fill="#60A5FA" />
          <rect x="4" y="16" width="20" height="3" fill="#1E40AF" />
        </svg>
      );

    case 'modern':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="4" fill="#111827" stroke="#2D3E5E" strokeWidth="1.5" />
          <rect x="4" y="5" width="20" height="5" rx="2" fill="#3B82F6" />
          <rect x="4" y="12.5" width="11" height="2.5" rx="1" fill="#E2E8F0" />
          <rect x="4" y="16.5" width="16" height="2.5" rx="1" fill="#64748B" />
        </svg>
      );

    case 'cable_box':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="2" fill="#242B35" stroke="#505D70" strokeWidth="1.5" />
          <rect x="4" y="6" width="20" height="12" rx="1" fill="#1A1F26" stroke="#94A3B8" strokeWidth="1" />
          <circle cx="8" cy="12" r="2" fill="#7DD3FC" />
          <rect x="12" y="10.5" width="9" height="3" fill="#7DD3FC" />
        </svg>
      );

    case 'midnight_blue':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="3" fill="#0B1633" stroke="#2B4687" strokeWidth="1.5" />
          <rect x="4" y="5" width="10" height="6" rx="1" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="1" />
          <rect x="15.5" y="5" width="8.5" height="6" rx="1" fill="#113563" />
          <rect x="4" y="13" width="20" height="6" rx="1" fill="#19316E" />
        </svg>
      );

    case 'glass':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="5" fill="#1E293B" fillOpacity="0.55" stroke="#BAE6FD" strokeWidth="1.5" />
          <path d="M5 17 L13 5" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M11 19 L19 7" stroke="#38BDF8" strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="21" cy="16" r="2.2" fill="#38BDF8" />
        </svg>
      );

    case 'retrovue':
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="3" fill="#161826" stroke="#504A73" strokeWidth="1.5" />
          <line x1="3" y1="6" x2="25" y2="6" stroke="#3F3B5C" strokeWidth="1" />
          <line x1="3" y1="18" x2="25" y2="18" stroke="#3F3B5C" strokeWidth="1" />
          <rect x="4" y="9" width="20" height="6" fill="#EAB308" />
          <rect x="6" y="11" width="10" height="2" fill="#141004" />
        </svg>
      );

    case 'doppler':
    default:
      return (
        <svg viewBox="0 0 28 24" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="26" height="22" rx="2" fill="#1E1754" stroke="#5B4CC4" strokeWidth="1.5" />
          <circle cx="14" cy="12" r="7" fill="none" stroke="#38BDF8" strokeWidth="1.5" />
          <circle cx="14" cy="12" r="3.5" fill="none" stroke="#FACC15" strokeWidth="1.8" />
          <path d="M14 12 L20 7" stroke="#FACC15" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
};

export const SkinStripeBar: React.FC<{
  colors: string[];
  className?: string;
}> = ({ colors, className = 'h-1.5' }) => {
  return (
    <div className={`flex w-full overflow-hidden ${className}`} aria-hidden="true">
      {colors.map((color, idx) => (
        <div
          key={`${color}-${idx}`}
          className="flex-1"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
};
