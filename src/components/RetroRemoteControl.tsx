import React from 'react';
import type { AppLanguage } from '../types/iptv';
import { createTranslator } from '../i18n/translations';

interface RetroRemoteControlProps {
  channelNumberInput: string;
  isMuted: boolean;
  isFavorite?: boolean;
  language?: AppLanguage;
  onDigitPress: (digit: string) => void;
  onConfirmChannelNumber: () => void;
  onClearInput: () => void;
  onOpenSettings: () => void;
  onChannelStep: (delta: -1 | 1) => void;
  onVolumeStep: (delta: -1 | 1) => void;
  onToggleMute: () => void;
  onTogglePlay: () => void;
  onCycleAspect: () => void;
  onToggleFavorite: () => void;
  onPreviousChannel: () => void;
  onOpenGuide: () => void;
  onToggleOsd: () => void;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

const GRAY_KEY_CLASS =
  'w-full rounded-[4px] border border-[#565A62] bg-gradient-to-b from-[#969BA3] via-[#898E96] to-[#787D85] text-white font-sans uppercase flex items-center justify-center cursor-pointer select-none shadow-[inset_0_1px_0_rgba(255,255,255,0.34),inset_0_-1px_1px_rgba(0,0,0,0.32),0_2px_3px_rgba(0,0,0,0.72)] hover:brightness-105 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.55),0_1px_1px_rgba(0,0,0,0.55)] transition-transform duration-75';

const ORANGE_KEY_CLASS =
  'w-full rounded-[4px] border border-[#8E320D] bg-gradient-to-b from-[#EA622B] via-[#DC521B] to-[#C24110] text-white font-sans uppercase flex items-center justify-center cursor-pointer select-none shadow-[inset_0_1px_0_rgba(255,220,196,0.38),inset_0_-1px_1px_rgba(0,0,0,0.34),0_2px_3px_rgba(0,0,0,0.72)] hover:brightness-105 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.55),0_1px_1px_rgba(0,0,0,0.55)] transition-transform duration-75';

const LABEL_CLASS =
  'h-[14px] mb-[3px] flex items-end justify-center gap-[3px] text-[8.5px] font-sans font-bold tracking-[0.04em] text-white/95 uppercase leading-none whitespace-nowrap';

const DIGIT_LABEL_CLASS =
  'h-[14px] mb-[3px] flex items-end justify-center text-[11px] font-sans font-bold text-white/95 leading-none whitespace-nowrap';

const DirectionTriangle: React.FC<{ direction: 'up' | 'down' }> = ({
  direction,
}) => (
  <svg
    viewBox="0 0 10 9"
    className="w-[7px] h-[7px] shrink-0 overflow-visible mb-[0.5px]"
    aria-hidden="true"
  >
    {direction === 'up' ? (
      <polygon points="5,0.6 9.5,8.2 0.5,8.2" fill="currentColor" />
    ) : (
      <polygon points="0.5,0.8 9.5,0.8 5,8.4" fill="currentColor" />
    )}
  </svg>
);

export const RetroRemoteControl: React.FC<RetroRemoteControlProps> = ({
  channelNumberInput,
  isMuted,
  isFavorite = false,
  language = 'en',
  onDigitPress,
  onConfirmChannelNumber,
  onClearInput,
  onOpenSettings,
  onChannelStep,
  onVolumeStep,
  onToggleMute,
  onTogglePlay,
  onCycleAspect,
  onToggleFavorite,
  onPreviousChannel,
  onOpenGuide,
  onToggleOsd,
}) => {
  const tr = createTranslator(language);

  return (
    <section
      aria-label={tr('remote.aria')}
      className="w-full max-w-[292px] mx-auto select-none font-sans"
    >
      {/* 1990s Matte Charcoal-Black Rectangular Cable Remote Chassis */}
      <div
        className="relative rounded-[20px] px-3.5 pt-3.5 pb-4 border border-[#353840]"
        style={{
          background:
            'linear-gradient(180deg, #25272D 0%, #1D1F24 22%, #181A1E 75%, #131418 100%)',
          boxShadow:
            '0 14px 28px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.09), inset 0 -2px 5px rgba(0,0,0,0.85)',
        }}
      >
        {/* Subtle inner faceplate molding line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[5px] rounded-[16px] border border-white/[0.04]"
        />

        {/* Upper Two-Zone Keypad: Left 3-Col Main Pad | Vertical Separator | Right Channel Column */}
        <div className="relative grid grid-cols-[minmax(0,3fr)_1px_minmax(0,1fr)] gap-x-2.5 items-stretch">
          {/* LEFT MAIN KEYPAD */}
          <div className="flex flex-col">
            {/* Top Row: Play/Pause (white badge inside), GUIDE (label above), ASPECT (label above) */}
            <div className="grid grid-cols-3 gap-x-2">
              <div className="flex flex-col">
                <div className={LABEL_CLASS} aria-hidden="true">
                  <span className="inline-flex items-center justify-center gap-[2px] bg-white text-[#1A1B1F] rounded-[2px] px-1.5 py-[2px] shadow-[0_1px_1px_rgba(0,0,0,0.45)]">
                    {/* Play triangle */}
                    <svg
                      viewBox="0 0 8 9"
                      className="w-[6px] h-[7px] shrink-0"
                      aria-hidden="true"
                    >
                      <polygon points="0.5,0.5 7.5,4.5 0.5,8.5" fill="currentColor" />
                    </svg>
                    {/* Slash */}
                    <span className="text-[7.5px] font-bold leading-none tracking-tighter">
                      /
                    </span>
                    {/* Pause bars */}
                    <svg
                      viewBox="0 0 7 9"
                      className="w-[5.5px] h-[7px] shrink-0"
                      aria-hidden="true"
                    >
                      <rect x="0.5" y="0.8" width="2" height="7.4" fill="currentColor" />
                      <rect x="4" y="0.8" width="2" height="7.4" fill="currentColor" />
                    </svg>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label="Play or Pause"
                  title="Play / Pause"
                  className={`${ORANGE_KEY_CLASS} h-[28px]`}
                />
              </div>

              <div className="flex flex-col">
                <span className={LABEL_CLASS}>GUIDE</span>
                <button
                  type="button"
                  onClick={onOpenGuide}
                  aria-label="GUIDE"
                  title={tr('remote.guide')}
                  className={`${GRAY_KEY_CLASS} h-[28px]`}
                />
              </div>

              <div className="flex flex-col">
                <span className={LABEL_CLASS}>ASPECT</span>
                <button
                  type="button"
                  onClick={onCycleAspect}
                  aria-label="ASPECT"
                  title="Cycle Aspect Ratio"
                  className={`${GRAY_KEY_CLASS} h-[28px]`}
                />
              </div>
            </div>

            {/* Subtle Horizontal Dividing Line Below Top Row */}
            <div
              aria-hidden="true"
              className="my-2 h-[1px] w-full bg-white/25"
            />

            {/* Number Pad: 3x3 (1-9) + Centered 0 Directly Beneath 8 (labels above buttons) */}
            <div className="grid grid-cols-3 gap-x-2 gap-y-2">
              {KEYPAD_ROWS.flat().map((digit) => (
                <div key={digit} className="flex flex-col">
                  <span className={DIGIT_LABEL_CLASS}>{digit}</span>
                  <button
                    type="button"
                    onClick={() => onDigitPress(digit)}
                    aria-label={digit}
                    title={digit}
                    className={`${GRAY_KEY_CLASS} h-[28px]`}
                  />
                </div>
              ))}

              <div aria-hidden="true" />
              <div className="flex flex-col">
                <span className={DIGIT_LABEL_CLASS}>0</span>
                <button
                  type="button"
                  onClick={() => onDigitPress('0')}
                  aria-label="0"
                  title="0"
                  className={`${GRAY_KEY_CLASS} h-[28px]`}
                />
              </div>
              <div aria-hidden="true" />
            </div>

            {/* Navigation Row: MENU, CLR, SELECT (labels above burnt-orange buttons) */}
            <div className="grid grid-cols-3 gap-x-2 mt-2.5">
              <div className="flex flex-col">
                <span className={LABEL_CLASS}>MENU</span>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label={tr('remote.openSettings')}
                  title={tr('nav.settings')}
                  className={`${ORANGE_KEY_CLASS} h-[28px]`}
                />
              </div>

              <div className="flex flex-col">
                <span className={LABEL_CLASS}>CLR</span>
                <button
                  type="button"
                  onClick={onClearInput}
                  aria-label="Clear channel entry"
                  title={channelNumberInput ? `Clear ${channelNumberInput}` : 'Clear'}
                  className={`${ORANGE_KEY_CLASS} h-[28px]`}
                />
              </div>

              <div className="flex flex-col">
                <span className={LABEL_CLASS}>SELECT</span>
                <button
                  type="button"
                  onClick={onConfirmChannelNumber}
                  aria-label="SELECT"
                  title={tr('remote.confirmTuneTitle')}
                  className={`${ORANGE_KEY_CLASS} h-[28px]`}
                />
              </div>
            </div>
          </div>

          {/* VERTICAL SEPARATOR LINE */}
          <div aria-hidden="true" className="w-[1px] bg-white/25 my-0.5" />

          {/* RIGHT CHANNEL COLUMN */}
          <div className="flex flex-col">
            {/* CHANNEL Header Aligned With Top Row + Horizontal Underline Aligned With Top Divider */}
            <div className="h-[45px] flex flex-col justify-end items-center pb-[3px]">
              <span className="text-[9px] font-bold tracking-[0.06em] text-white/95 uppercase leading-none">
                CHANNEL
              </span>
            </div>
            <div
              aria-hidden="true"
              className="my-2 h-[1px] w-full bg-white/25"
            />

            {/* Stacked Channel Buttons: FAV, LAST, CH ▲, CH ▼ (labels above buttons) */}
            <div className="grid grid-cols-1 gap-y-2">
              <div className="flex flex-col">
                <span className={LABEL_CLASS}>FAV</span>
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-label={isFavorite ? 'Remove Favorite' : 'Add Favorite'}
                  aria-pressed={isFavorite}
                  title={isFavorite ? 'Remove Favorite' : 'Add Favorite'}
                  className={`${GRAY_KEY_CLASS} h-[28px]`}
                />
              </div>

              <div className="flex flex-col">
                <span className={LABEL_CLASS}>LAST</span>
                <button
                  type="button"
                  onClick={onPreviousChannel}
                  aria-label="LAST"
                  title={tr('remote.lastChannelTitle')}
                  className={`${GRAY_KEY_CLASS} h-[28px]`}
                />
              </div>

              <div className="flex flex-col">
                <span className={LABEL_CLASS}>
                  <span>CH</span>
                  <DirectionTriangle direction="up" />
                </span>
                <button
                  type="button"
                  onClick={() => onChannelStep(1)}
                  aria-label={tr('remote.nextChannel')}
                  title={tr('remote.nextChannel')}
                  className={`${GRAY_KEY_CLASS} h-[28px]`}
                />
              </div>

              <div className="flex flex-col">
                <span className={LABEL_CLASS}>
                  <span>CH</span>
                  <DirectionTriangle direction="down" />
                </span>
                <button
                  type="button"
                  onClick={() => onChannelStep(-1)}
                  aria-label={tr('remote.prevChannel')}
                  title={tr('remote.prevChannel')}
                  className={`${GRAY_KEY_CLASS} h-[28px]`}
                />
              </div>
            </div>

            {/* DISPLAY Button Aligned Horizontally With Navigation Row */}
            <div className="mt-2.5 flex flex-col">
              <span className={LABEL_CLASS}>DISPLAY</span>
              <button
                type="button"
                onClick={onToggleOsd}
                aria-label="DISPLAY"
                title={tr('remote.info')}
                className={`${GRAY_KEY_CLASS} h-[28px]`}
              />
            </div>
          </div>
        </div>

        {/* Horizontal Divider Above Bottom Volume Control Row */}
        <div
          aria-hidden="true"
          className="my-2.5 h-[1px] w-full bg-white/25"
        />

        {/* Bottom Control Row: Three Wider Light-Gray Buttons (MUTE, VOL ▼, VOL ▲) with Labels Above */}
        <div className="grid grid-cols-3 gap-x-2.5">
          <div className="flex flex-col">
            <span className={LABEL_CLASS}>MUTE</span>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              aria-pressed={isMuted}
              title={isMuted ? 'Unmute' : 'Mute'}
              className={`${GRAY_KEY_CLASS} h-[30px]`}
            />
          </div>

          <div className="flex flex-col">
            <span className={LABEL_CLASS}>
              <span>VOL</span>
              <DirectionTriangle direction="down" />
            </span>
            <button
              type="button"
              onClick={() => onVolumeStep(-1)}
              aria-label={tr('remote.volDown')}
              title={tr('remote.volDown')}
              className={`${GRAY_KEY_CLASS} h-[30px]`}
            />
          </div>

          <div className="flex flex-col">
            <span className={LABEL_CLASS}>
              <span>VOL</span>
              <DirectionTriangle direction="up" />
            </span>
            <button
              type="button"
              onClick={() => onVolumeStep(1)}
              aria-label={tr('remote.volUp')}
              title={tr('remote.volUp')}
              className={`${GRAY_KEY_CLASS} h-[30px]`}
            />
          </div>
        </div>

        {/* Subtle Horizontal Divider Below Volume Controls */}
        <div
          aria-hidden="true"
          className="mt-2.5 mb-2 h-[1px] w-full bg-white/20"
        />

        {/* Lower Branding Section: Device Model Name (upper-left) & RetroSat Logo (bottom-left) */}
        <div className="px-0.5 pt-0.5 flex flex-col">
          <div className="text-[11px] font-sans font-bold tracking-[0.05em] text-white/95 uppercase leading-none">
            RS-8550
          </div>
          <div className="mt-3 mb-0.5 flex items-center justify-start">
            <img
              src="/assets/aistudio/New_Project__5__c52708a9.png"
              alt="RetroSat"
              className="h-5 w-auto max-w-[155px] object-contain brightness-0 invert opacity-95 pointer-events-none select-none"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
