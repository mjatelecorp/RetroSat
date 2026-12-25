import React, { useState } from 'react';
import { Laptop, Monitor, Moon, Sliders, Sun, Tv, Type } from 'lucide-react';
import type {
  ReceiverSkin,
  SkinId,
  ThemeMode,
  VhsEffectsConfig,
} from '../types/iptv';
import {
  ASPECT_RATIO_MODES,
  EPG_CHANNEL_MODES,
  FONT_PRESETS,
  OSD_STYLES,
  RECEIVER_SKINS,
  TRANSPONDER_MODES,
  resolveSkinForMode,
} from '../constants/themes';
import { ReceiverEmblem, SkinStripeBar } from './ReceiverSkinGraphics';

interface VhsFxStudioProps {
  activeSkinId: SkinId;
  themeMode: ThemeMode;
  resolvedMode: 'dark' | 'light';
  effects: VhsEffectsConfig;
  skin: ReceiverSkin;
  onSelectSkin: (skinId: SkinId) => void;
  onSelectThemeMode: (mode: ThemeMode) => void;
  onUpdateEffects: (patch: Partial<VhsEffectsConfig>) => void;
}

export const VhsFxStudio: React.FC<VhsFxStudioProps> = ({
  activeSkinId,
  themeMode,
  resolvedMode,
  effects,
  skin,
  onSelectSkin,
  onSelectThemeMode,
  onUpdateEffects,
}) => {
  const [fontTarget, setFontTarget] = useState<'both' | 'title' | 'body'>('both');

  const getFontLabel = (id: VhsEffectsConfig['titleFont']) =>
    FONT_PRESETS.find((p) => p.id === id)?.name ?? id;

  const resolvedTitleLabel =
    effects.titleFont === 'default'
      ? `Default (${getFontLabel(skin.defaultTitleFont)})`
      : getFontLabel(effects.titleFont);
  const resolvedBodyLabel =
    effects.bodyFont === 'default'
      ? `Default (${getFontLabel(skin.defaultBodyFont)})`
      : getFontLabel(effects.bodyFont);

  return (
    <section
      aria-label="Retro Skins, Fonts, and VHS CRT Effects"
      className={`stb-bevel border-2 overflow-hidden ${
        skin.roundedCards ? 'rounded-2xl' : ''
      } ${skin.glassEffect ? 'skin-glass' : ''} ${
        skin.uiScanlines ? 'skin-ui-scanlines' : ''
      }`}
      style={{
        backgroundColor: skin.panelBg,
        borderColor: skin.border,
      }}
    >
      <div
        className="p-3 sm:px-4 border-b-2 flex items-center justify-between gap-3"
        style={{
          backgroundColor: skin.headerBg,
          borderColor: skin.border,
        }}
      >
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4" style={{ color: skin.accent }} />
          <h2 className="font-pixel text-sm sm:text-base" style={{ color: skin.accent }}>
            RECEIVER SKINS, FONTS &amp; VHS FX
          </h2>
        </div>
        <span className="font-data text-xs hidden sm:inline" style={{ color: skin.textMuted }}>
          90s–2000s Broadcast Graphics
        </span>
      </div>

      <div className="p-4 space-y-6">
        {/* Display Appearance Mode (Dark / Light / Device System) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-pixel text-xs flex items-center gap-2" style={{ color: skin.accent }}>
              <Sun className="w-4 h-4" />
              <span>APPEARANCE MODE</span>
            </h3>
            <span className="font-data text-xs" style={{ color: skin.textMuted }}>
              Active: {resolvedMode === 'light' ? 'Light' : 'Dark'}
              {themeMode === 'system' ? ' (Device System)' : ''}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:max-w-md">
            {(
              [
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'system', label: 'System', icon: Laptop },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectThemeMode(opt.id)}
                  aria-pressed={active}
                  className="min-h-[44px] px-3 border-2 stb-bevel flex items-center justify-center gap-2 font-pixel text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? skin.accent : skin.cellAltBg,
                    borderColor: active ? skin.accent : skin.border,
                    color: active ? skin.accentText : skin.textPrimary,
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 90s-2000s Set-Top Box UI Skin Selector */}
        <div className="space-y-3 pt-3 border-t" style={{ borderColor: skin.border }}>
          <h3 className="font-pixel text-xs flex items-center gap-2" style={{ color: skin.accent }}>
            <Monitor className="w-4 h-4" />
            <span>SET-TOP BOX UI THEME</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {(Object.values(RECEIVER_SKINS) as ReceiverSkin[]).map((rawItem) => {
              const item = resolveSkinForMode(rawItem, resolvedMode);
              const selected = item.id === activeSkinId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSkin(item.id)}
                  className={`text-left border-2 stb-bevel cursor-pointer transition-transform active:scale-[0.99] overflow-hidden flex flex-col ${
                    item.roundedCards ? 'rounded-xl' : ''
                  } ${item.glassEffect ? 'skin-glass' : ''} ${
                    item.uiScanlines ? 'skin-ui-scanlines' : ''
                  } ${item.terminalGlow ? 'skin-terminal-glow' : ''}`}
                  style={{
                    backgroundColor: item.panelBg,
                    borderColor: selected ? item.accent : item.border,
                  }}
                >
                  {/* Signature Theme Header Graphic */}
                  <div
                    className="px-3 py-2 flex items-center justify-between gap-2 border-b"
                    style={{
                      background: item.headerGradient,
                      borderColor: item.border,
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ReceiverEmblem skin={item} className="w-7 h-6 shrink-0" />
                      <span
                        className="font-pixel text-[11px] truncate"
                        style={{ color: item.accent }}
                      >
                        {item.brandTag}
                      </span>
                    </div>
                    <span
                      className="font-data text-[10px] shrink-0"
                      style={{ color: item.textMuted }}
                    >
                      {item.era}
                    </span>
                  </div>

                  <SkinStripeBar colors={item.stripeColors} className="h-1" />

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-pixel text-xs" style={{ color: item.textPrimary }}>
                        {item.name}
                      </span>
                      {selected && (
                        <span
                          className="font-pixel text-[10px] px-1.5 py-0.5"
                          style={{
                            backgroundColor: item.accent,
                            color: item.accentText,
                          }}
                        >
                          ACTIVE
                        </span>
                      )}
                    </div>

                    {/* Mini Visual Signature Preview (program blocks / info card / highlight bar) */}
                    {item.programBlockPalette ? (
                      <div className="grid grid-cols-4 gap-1">
                        {item.programBlockPalette.slice(0, 4).map((col, idx) => (
                          <div
                            key={`${item.id}-blk-${idx}`}
                            className="h-2.5 border"
                            style={{ backgroundColor: col, borderColor: item.border }}
                          />
                        ))}
                      </div>
                    ) : item.infoPanelBg ? (
                      <div
                        className={`px-2 py-1 text-[10px] font-data border truncate ${
                          item.roundedCards ? 'rounded-md' : ''
                        }`}
                        style={{
                          backgroundColor: item.infoPanelBg,
                          color: item.infoPanelText ?? item.textPrimary,
                          borderColor: item.border,
                        }}
                      >
                        Info Card · {item.era}
                      </div>
                    ) : (
                      <div
                        className="font-osd text-base leading-tight"
                        style={{ color: item.textMuted }}
                      >
                        {selected ? 'CH 101 · THEME ACTIVE' : 'Tap to apply theme'}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Receiver Typography / Title & Body Font Selector */}
        <div className="space-y-3 pt-3 border-t" style={{ borderColor: skin.border }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-pixel text-xs flex items-center gap-2" style={{ color: skin.accent }}>
              <Type className="w-4 h-4" />
              <span>RECEIVER TYPOGRAPHY</span>
            </h3>
            <span className="font-data text-xs" style={{ color: skin.textMuted }}>
              Title: <strong style={{ color: skin.accent }}>{resolvedTitleLabel}</strong> · Body:{' '}
              <strong style={{ color: skin.accent }}>{resolvedBodyLabel}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-data text-xs" style={{ color: skin.textMuted }}>
              Assign font to:
            </span>
            {(
              [
                { id: 'both', label: 'Title & Body' },
                { id: 'title', label: 'Title Font' },
                { id: 'body', label: 'Body Font' },
              ] as const
            ).map((target) => {
              const active = fontTarget === target.id;
              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => setFontTarget(target.id)}
                  aria-pressed={active}
                  className="min-h-[36px] px-3 border stb-bevel font-pixel text-[11px] cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? skin.accent : skin.cellAltBg,
                    borderColor: active ? skin.accent : skin.border,
                    color: active ? skin.accentText : skin.textPrimary,
                  }}
                >
                  {target.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FONT_PRESETS.map((preset) => {
              const isTitle = effects.titleFont === preset.id;
              const isBody = effects.bodyFont === preset.id;
              const selected = isTitle || isBody;
              return (
                <div
                  key={preset.id}
                  className={`border-2 stb-bevel flex flex-col justify-between overflow-hidden ${
                    skin.roundedCards ? 'rounded-xl' : ''
                  }`}
                  style={{
                    backgroundColor: selected ? skin.headerBg : skin.cellAltBg,
                    borderColor: selected ? skin.accent : skin.border,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (fontTarget === 'both') {
                        onUpdateEffects({ titleFont: preset.id, bodyFont: preset.id });
                      } else if (fontTarget === 'title') {
                        onUpdateEffects({ titleFont: preset.id });
                      } else {
                        onUpdateEffects({ bodyFont: preset.id });
                      }
                    }}
                    className="p-3.5 text-left cursor-pointer transition-transform active:scale-[0.99] flex-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`${preset.previewClass} text-sm font-semibold`}
                        style={{ color: selected ? skin.accent : skin.textPrimary }}
                      >
                        {preset.name}
                      </span>
                      <span
                        className="font-data text-[10px] px-1.5 py-0.5 shrink-0"
                        style={{
                          backgroundColor: isTitle && isBody ? skin.accent : skin.appBg,
                          color: isTitle && isBody ? skin.accentText : skin.textMuted,
                        }}
                      >
                        {isTitle && isBody
                          ? 'BOTH'
                          : isTitle
                            ? 'TITLE'
                            : isBody
                              ? 'BODY'
                              : 'SELECT'}
                      </span>
                    </div>
                    <div
                      className={`${preset.previewClass} text-xs mt-1.5`}
                      style={{ color: skin.textMuted }}
                    >
                      CH 101 · 19:30 EPG · {preset.stackLabel}
                    </div>
                  </button>

                  <div
                    className="grid grid-cols-2 border-t divide-x"
                    style={{ borderColor: skin.border }}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateEffects({ titleFont: preset.id })}
                      aria-pressed={isTitle}
                      className="min-h-[34px] px-2 font-pixel text-[10px] cursor-pointer transition-colors"
                      style={{
                        backgroundColor: isTitle ? skin.accent : skin.panelBg,
                        color: isTitle ? skin.accentText : skin.textMuted,
                        borderColor: skin.border,
                      }}
                    >
                      {isTitle ? '✓ TITLE' : 'SET TITLE'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateEffects({ bodyFont: preset.id })}
                      aria-pressed={isBody}
                      className="min-h-[34px] px-2 font-pixel text-[10px] cursor-pointer transition-colors"
                      style={{
                        backgroundColor: isBody ? skin.accent : skin.panelBg,
                        color: isBody ? skin.accentText : skin.textMuted,
                        borderColor: skin.border,
                      }}
                    >
                      {isBody ? '✓ BODY' : 'SET BODY'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Aspect Ratio, Transponder, OSD & EPG Display Options */}
        <div className="space-y-3 pt-3 border-t" style={{ borderColor: skin.border }}>
          <h3 className="font-pixel text-xs flex items-center gap-2" style={{ color: skin.accent }}>
            <Tv className="w-4 h-4" />
            <span>BROADCAST DISPLAY &amp; GUIDE</span>
          </h3>

          <div
            className="p-3.5 border space-y-4"
            style={{
              backgroundColor: skin.cellAltBg,
              borderColor: skin.border,
            }}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between font-data text-xs">
                <span style={{ color: skin.textPrimary }}>Aspect Ratio &amp; Tube Cabinet</span>
                <span style={{ color: skin.accent }}>
                  {ASPECT_RATIO_MODES.find((m) => m.id === effects.aspectRatio)?.label ?? 'Fit to screen'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {ASPECT_RATIO_MODES.map((mode) => {
                  const active = effects.aspectRatio === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onUpdateEffects({ aspectRatio: mode.id })}
                      aria-pressed={active}
                      className={`min-h-[54px] p-2.5 border text-left cursor-pointer transition-colors ${
                        skin.roundedCards ? 'rounded-lg' : ''
                      }`}
                      style={{
                        backgroundColor: active ? skin.headerBg : skin.panelBg,
                        borderColor: active ? skin.accent : skin.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-pixel text-xs"
                          style={{ color: active ? skin.accent : skin.textPrimary }}
                        >
                          {mode.label}
                        </span>
                        <span
                          className="font-data text-[10px] px-1.5 py-0.5"
                          style={{
                            backgroundColor: active ? skin.accent : skin.appBg,
                            color: active ? skin.accentText : skin.textMuted,
                          }}
                        >
                          {active ? 'ACTIVE' : mode.shortLabel}
                        </span>
                      </div>
                      <div
                        className="font-data text-[11px] mt-1 leading-snug"
                        style={{ color: skin.textMuted }}
                      >
                        {mode.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Acquiring Transponder Design Selector (9 modes) */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: skin.border }}>
              <div className="flex items-center justify-between font-data text-xs">
                <span style={{ color: skin.textPrimary }}>Acquiring Transponder Design</span>
                <span style={{ color: skin.accent }}>
                  {TRANSPONDER_MODES.find((m) => m.id === effects.transponderMode)?.label ??
                    'Classic CRT'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {TRANSPONDER_MODES.map((mode) => {
                  const active = effects.transponderMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onUpdateEffects({ transponderMode: mode.id })}
                      aria-pressed={active}
                      className={`min-h-[54px] p-2.5 border text-left cursor-pointer transition-colors ${
                        skin.roundedCards ? 'rounded-lg' : ''
                      }`}
                      style={{
                        backgroundColor: active ? skin.headerBg : skin.panelBg,
                        borderColor: active ? skin.accent : skin.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-pixel text-xs"
                          style={{ color: active ? skin.accent : skin.textPrimary }}
                        >
                          {mode.label}
                        </span>
                        <span
                          className="font-data text-[10px] px-1.5 py-0.5"
                          style={{
                            backgroundColor: active ? skin.accent : skin.appBg,
                            color: active ? skin.accentText : skin.textMuted,
                          }}
                        >
                          {active ? 'ACTIVE' : 'SELECT'}
                        </span>
                      </div>
                      <div
                        className="font-data text-[11px] mt-1 leading-snug"
                        style={{ color: skin.textMuted }}
                      >
                        {mode.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateEffects({ transponderTopLogo: !effects.transponderTopLogo })
                }
                aria-pressed={effects.transponderTopLogo}
                className={`w-full min-h-[56px] p-3 border stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer ${
                  skin.roundedCards ? 'rounded-lg' : ''
                }`}
                style={{
                  backgroundColor: effects.transponderTopLogo
                    ? skin.headerBg
                    : skin.panelBg,
                  borderColor: effects.transponderTopLogo ? skin.accent : skin.border,
                }}
              >
                <div className="min-w-0">
                  <div
                    className="font-pixel text-xs"
                    style={{
                      color: effects.transponderTopLogo ? skin.accent : skin.textPrimary,
                    }}
                  >
                    Channel Logo at Top (Transponder)
                  </div>
                  <div
                    className="font-data text-[11px] mt-0.5"
                    style={{ color: skin.textMuted }}
                  >
                    Show or hide the channel&apos;s logo at the top of the screen while acquiring transponder signal.
                  </div>
                </div>
                <span
                  className="font-pixel text-xs px-2.5 py-1 shrink-0"
                  style={{
                    backgroundColor: effects.transponderTopLogo ? skin.accent : skin.appBg,
                    color: effects.transponderTopLogo ? skin.accentText : skin.textMuted,
                  }}
                >
                  {effects.transponderTopLogo ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            {/* OSD Overlay Design Selector (6 styles) */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: skin.border }}>
              <div className="flex items-center justify-between font-data text-xs">
                <span style={{ color: skin.textPrimary }}>On-Screen Display (OSD) Style</span>
                <span style={{ color: skin.accent }}>
                  {OSD_STYLES.find((m) => m.id === effects.osdStyle)?.label ?? 'Receiver'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {OSD_STYLES.map((styleOpt) => {
                  const active = effects.osdStyle === styleOpt.id;
                  return (
                    <button
                      key={styleOpt.id}
                      type="button"
                      onClick={() => onUpdateEffects({ osdStyle: styleOpt.id })}
                      aria-pressed={active}
                      className={`min-h-[54px] p-2.5 border text-left cursor-pointer transition-colors ${
                        skin.roundedCards ? 'rounded-lg' : ''
                      }`}
                      style={{
                        backgroundColor: active ? skin.headerBg : skin.panelBg,
                        borderColor: active ? skin.accent : skin.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-pixel text-xs"
                          style={{ color: active ? skin.accent : skin.textPrimary }}
                        >
                          {styleOpt.label}
                        </span>
                        <span
                          className="font-data text-[10px] px-1.5 py-0.5"
                          style={{
                            backgroundColor: active ? skin.accent : skin.appBg,
                            color: active ? skin.accentText : skin.textMuted,
                          }}
                        >
                          {active ? 'ACTIVE' : 'SELECT'}
                        </span>
                      </div>
                      <div
                        className="font-data text-[11px] mt-1 leading-snug"
                        style={{ color: skin.textMuted }}
                      >
                        {styleOpt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* EPG Designs Mode Selector */}
            <div className="space-y-3 pt-3 border-t" style={{ borderColor: skin.border }}>
              <div className="flex items-center justify-between font-data text-xs">
                <span style={{ color: skin.textPrimary }}>EPG Designs Mode</span>
                <span style={{ color: skin.accent }}>
                  {EPG_CHANNEL_MODES.find((m) => m.id === effects.epgChannelMode)?.label ??
                    'Numbers + Logos'}{' '}
                  · {effects.epgDetailed ? 'Detailed' : 'Compact'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {EPG_CHANNEL_MODES.map((mode) => {
                  const active = effects.epgChannelMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onUpdateEffects({ epgChannelMode: mode.id })}
                      aria-pressed={active}
                      className={`min-h-[54px] p-2.5 border text-left cursor-pointer transition-colors ${
                        skin.roundedCards ? 'rounded-lg' : ''
                      }`}
                      style={{
                        backgroundColor: active ? skin.headerBg : skin.panelBg,
                        borderColor: active ? skin.accent : skin.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-pixel text-xs"
                          style={{ color: active ? skin.accent : skin.textPrimary }}
                        >
                          {mode.label}
                        </span>
                        <span
                          className="font-data text-[10px] px-1.5 py-0.5"
                          style={{
                            backgroundColor: active ? skin.accent : skin.appBg,
                            color: active ? skin.accentText : skin.textMuted,
                          }}
                        >
                          {active ? 'ACTIVE' : 'SELECT'}
                        </span>
                      </div>
                      <div
                        className="font-data text-[11px] mt-1 leading-snug"
                        style={{ color: skin.textMuted }}
                      >
                        {mode.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onUpdateEffects({ epgDetailed: !effects.epgDetailed })}
                aria-pressed={effects.epgDetailed}
                className={`w-full min-h-[60px] p-3 border stb-bevel text-left flex items-center justify-between gap-3 cursor-pointer ${
                  skin.roundedCards ? 'rounded-lg' : ''
                }`}
                style={{
                  backgroundColor: effects.epgDetailed ? skin.headerBg : skin.panelBg,
                  borderColor: effects.epgDetailed ? skin.accent : skin.border,
                }}
              >
                <div className="min-w-0">
                  <div
                    className="font-pixel text-xs"
                    style={{
                      color: effects.epgDetailed ? skin.accent : skin.textPrimary,
                    }}
                  >
                    Detailed EPG
                  </div>
                  <div
                    className="font-data text-[11px] mt-0.5"
                    style={{ color: skin.textMuted }}
                  >
                    Two-line program blocks with episode details under the show&apos;s name and rating / SD / HD badges on movies. Turn off for single-line titles.
                  </div>
                </div>
                <span
                  className="font-pixel text-xs px-2.5 py-1 shrink-0"
                  style={{
                    backgroundColor: effects.epgDetailed ? skin.accent : skin.appBg,
                    color: effects.epgDetailed ? skin.accentText : skin.textMuted,
                  }}
                >
                  {effects.epgDetailed ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
