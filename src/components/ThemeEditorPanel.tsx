import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  Layers,
  Palette,
  RotateCcw,
  Sliders,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type {
  AppLanguage,
  BuiltInSkinId,
  ContentTypeColors,
  CustomThemeDefinition,
  EpisodeCodeFormat,
  FontPresetId,
  ReceiverSkin,
  SkinId,
  ThemeOverlayColors,
  ThemeOverridePayload,
  ThemeSettings,
} from '../types/iptv';
import {
  BUILT_IN_SKIN_IDS,
  EPISODE_CODE_FORMAT_OPTIONS,
  FONT_PRESETS,
  RECEIVER_SKINS,
  applyThemeOverrideToSkin,
  buildDepthBevelShadow,
  cssColorToHex,
  formatEpisodeInfoForDisplay,
  getDefaultThemeSettings,
  hexColorToCss,
  normalizeHexInput,
  resolveSkinForMode,
} from '../constants/themes';
import {
  MAX_CUSTOM_FONTS_PER_PROFILE,
  deleteCustomFont,
  formatFontBytes,
  resolveFontFamily,
  saveCustomFont,
  toCustomFontId,
  useCustomFonts,
} from '../utils/customFonts';
import { createTranslator } from '../i18n/translations';

export type ThemeEditorTab = 'colours' | 'font_size' | 'contrast' | 'guide_layout';

interface ThemeEditorPanelProps {
  mode: 'create' | 'edit';
  skin: ReceiverSkin;
  resolvedMode: 'dark' | 'light';
  language: AppLanguage;
  customThemes: CustomThemeDefinition[];
  themeOverrides: Record<string, ThemeOverridePayload>;
  onUpdateBuiltInOverride: (skinId: BuiltInSkinId, next: ThemeOverridePayload) => void;
  onUpdateCustomTheme: (custom: CustomThemeDefinition) => void;
  onCreateCustomTheme: (custom: CustomThemeDefinition) => void;
  onRequestResetBuiltIn: (skinId: BuiltInSkinId, name: string) => void;
  onRequestDeleteCustom: (customId: string, name: string) => void;
  onCancel: () => void;
}

interface HexColorRowProps {
  label: string;
  value: string;
  defaultValue: string;
  skin: ReceiverSkin;
  resetLabel: string;
  onChange: (hex: string) => void;
}

function HexColorRow({
  label,
  value,
  defaultValue,
  skin,
  resetLabel,
  onChange,
}: HexColorRowProps) {
  const normalizedCurrent = cssColorToHex(value, defaultValue);
  const normalizedDefault = cssColorToHex(defaultValue, '#000000');
  const [draft, setDraft] = useState(normalizedCurrent);
  const [isEditing, setIsEditing] = useState(false);

  const displayedText = isEditing ? draft : normalizedCurrent;
  const pickerHex = `#${normalizedCurrent.replace(/^#/, '').slice(-6)}`.toLowerCase();
  const isDirty = normalizedCurrent.toUpperCase() !== normalizedDefault.toUpperCase();

  return (
    <div
      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3 py-2 border"
      style={{
        backgroundColor: skin.cellAltBg,
        borderColor: skin.border,
      }}
    >
      <span className="font-data text-xs font-medium truncate min-w-[140px] flex-1" style={{ color: skin.textPrimary }}>
        {label}
      </span>

      <div className="flex items-center gap-2 shrink-0">
        <label
          className="relative w-9 h-9 border overflow-hidden cursor-pointer shrink-0"
          style={{
            borderColor: skin.border,
            backgroundColor: hexColorToCss(normalizedCurrent),
          }}
          title={normalizedCurrent}
        >
          <input
            type="color"
            value={pickerHex.length === 7 ? pickerHex : '#000000'}
            onChange={(e) => {
              const next6 = e.target.value.toUpperCase();
              // Preserve existing alpha prefix if editing an 8-digit #AARRGGBB value
              const cleanCur = normalizedCurrent.replace(/^#/, '');
              const nextHex =
                cleanCur.length === 8 ? `#${cleanCur.slice(0, 2)}${next6.slice(1)}` : next6;
              setDraft(nextHex);
              onChange(nextHex);
            }}
            aria-label={label}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>

        <input
          type="text"
          value={displayedText}
          onFocus={() => {
            setDraft(normalizedCurrent);
            setIsEditing(true);
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const parsed = normalizeHexInput(raw);
            if (parsed) {
              onChange(parsed);
            }
          }}
          onBlur={() => {
            setIsEditing(false);
            const parsed = normalizeHexInput(draft);
            if (parsed) {
              onChange(parsed);
            } else {
              setDraft(normalizedCurrent);
            }
          }}
          maxLength={9}
          spellCheck={false}
          aria-label={`${label} hex`}
          placeholder="#RRGGBB"
          className="w-[102px] min-h-[36px] px-2 font-mono-preset text-xs uppercase border focus:outline-none tabular-nums"
          style={{
            backgroundColor: skin.appBg,
            borderColor: skin.border,
            color: skin.textPrimary,
          }}
        />

        <button
          type="button"
          onClick={() => {
            setDraft(normalizedDefault);
            onChange(normalizedDefault);
          }}
          disabled={!isDirty}
          className="min-h-[36px] px-2.5 border font-data text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-default"
          style={{
            backgroundColor: skin.panelBg,
            borderColor: skin.border,
            color: isDirty ? skin.accent : skin.textMuted,
          }}
          title={resetLabel}
        >
          <RotateCcw className="w-3 h-3" />
          <span>{resetLabel}</span>
        </button>
      </div>
    </div>
  );
}

interface EditorToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  skin: ReceiverSkin;
  onLabel: string;
  offLabel: string;
}

function EditorToggleRow({
  label,
  description,
  checked,
  onChange,
  skin,
  onLabel,
  offLabel,
}: EditorToggleRowProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className="w-full min-h-[48px] px-3 py-2.5 border stb-bevel flex items-center justify-between gap-3 text-left cursor-pointer"
      style={{
        backgroundColor: skin.cellAltBg,
        borderColor: skin.border,
      }}
    >
      <div className="min-w-0">
        <div className="font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
          {label}
        </div>
        {description && (
          <div className="font-data text-[11px] mt-0.5 leading-snug" style={{ color: skin.textMuted }}>
            {description}
          </div>
        )}
      </div>
      <span
        className="shrink-0 min-w-[54px] text-center py-1 px-2 border font-pixel text-[10px]"
        style={{
          backgroundColor: checked ? skin.accent : skin.panelBg,
          borderColor: checked ? skin.accent : skin.border,
          color: checked ? skin.accentText : skin.textMuted,
        }}
      >
        {checked ? onLabel : offLabel}
      </span>
    </button>
  );
}

interface EditorSliderRowProps {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  onChange: (v: number) => void;
  skin: ReceiverSkin;
}

function EditorSliderRow({
  label,
  description,
  value,
  min,
  max,
  step,
  formatValue,
  onChange,
  skin,
}: EditorSliderRowProps) {
  return (
    <div
      className="px-3 py-2.5 border space-y-2"
      style={{
        backgroundColor: skin.cellAltBg,
        borderColor: skin.border,
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
          {label}
        </span>
        <span
          className="font-data text-xs font-semibold tabular-nums px-2 py-0.5 border"
          style={{
            backgroundColor: skin.appBg,
            borderColor: skin.border,
            color: skin.accent,
          }}
        >
          {formatValue(value)}
        </span>
      </div>
      {description && (
        <p className="font-data text-[11px] leading-snug" style={{ color: skin.textMuted }}>
          {description}
        </p>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 cursor-pointer accent-amber-400"
      />
    </div>
  );
}

function buildPayloadFromSkin(
  templateId: SkinId,
  resolvedMode: 'dark' | 'light',
  customThemes: CustomThemeDefinition[],
  themeOverrides: Record<string, ThemeOverridePayload>
): { baseTemplateId: BuiltInSkinId; payload: ThemeOverridePayload } {
  const customMatch = customThemes.find((ct) => ct.id === templateId);
  const baseTemplateId: BuiltInSkinId = customMatch
    ? customMatch.baseTemplateId
    : (templateId in RECEIVER_SKINS ? (templateId as BuiltInSkinId) : 'retro');

  const sourceOverride: ThemeOverridePayload = customMatch
    ? customMatch
    : (themeOverrides[baseTemplateId] ?? {});

  const modeBase = resolveSkinForMode(RECEIVER_SKINS[baseTemplateId], resolvedMode);
  const defaults = getDefaultThemeSettings(modeBase, resolvedMode);

  const payload: ThemeOverridePayload = {
    appBg: cssColorToHex(sourceOverride.appBg ?? modeBase.appBg),
    panelBg: cssColorToHex(sourceOverride.panelBg ?? modeBase.panelBg),
    headerBg: cssColorToHex(sourceOverride.headerBg ?? modeBase.headerBg),
    selectedSurface: cssColorToHex(
      sourceOverride.selectedSurface ?? defaults.selectedSurface
    ),
    cellBg: cssColorToHex(sourceOverride.cellBg ?? modeBase.cellBg),
    cellAltBg: cssColorToHex(sourceOverride.cellAltBg ?? modeBase.cellAltBg),
    border: cssColorToHex(sourceOverride.border ?? modeBase.border),
    accent: cssColorToHex(sourceOverride.accent ?? modeBase.accent),
    accentText: cssColorToHex(sourceOverride.accentText ?? modeBase.accentText),
    secondary: cssColorToHex(sourceOverride.secondary ?? modeBase.secondary),
    textPrimary: cssColorToHex(sourceOverride.textPrimary ?? modeBase.textPrimary),
    textMuted: cssColorToHex(sourceOverride.textMuted ?? modeBase.textMuted),
    osdColor: cssColorToHex(sourceOverride.osdColor ?? modeBase.osdColor),
    infoPanelBg: cssColorToHex(
      sourceOverride.infoPanelBg ?? modeBase.infoPanelBg ?? modeBase.panelBg
    ),
    infoPanelText: cssColorToHex(
      sourceOverride.infoPanelText ?? modeBase.infoPanelText ?? modeBase.textPrimary
    ),
    infoPanelMuted: cssColorToHex(
      sourceOverride.infoPanelMuted ?? modeBase.infoPanelMuted ?? modeBase.textMuted
    ),
    guideChannelBg: cssColorToHex(
      sourceOverride.guideChannelBg ?? defaults.guideChannelBg
    ),
    guideProgramBg: cssColorToHex(
      sourceOverride.guideProgramBg ?? defaults.guideProgramBg
    ),
    guideActiveProgramBg: cssColorToHex(
      sourceOverride.guideActiveProgramBg ?? defaults.guideActiveProgramBg
    ),
    guidePlayheadColor: cssColorToHex(
      sourceOverride.guidePlayheadColor ?? defaults.guidePlayheadColor
    ),
    statusLive: cssColorToHex(sourceOverride.statusLive ?? defaults.statusLive),
    statusWarning: cssColorToHex(sourceOverride.statusWarning ?? defaults.statusWarning),
    statusError: cssColorToHex(sourceOverride.statusError ?? defaults.statusError),
    statusInfo: cssColorToHex(sourceOverride.statusInfo ?? defaults.statusInfo),
    contentTypeColorsEnabled:
      sourceOverride.contentTypeColorsEnabled ?? defaults.contentTypeColorsEnabled,
    contentTypeColors: {
      ...defaults.contentTypeColors,
      ...(sourceOverride.contentTypeColors ?? {}),
    },
    overlayColors: {
      ...defaults.overlayColors,
      ...(sourceOverride.overlayColors ?? {}),
    },
    guideFont: sourceOverride.guideFont ?? defaults.guideFont,
    guideFontSize: sourceOverride.guideFontSize ?? defaults.guideFontSize,
    infoPanelFontSize: sourceOverride.infoPanelFontSize ?? defaults.infoPanelFontSize,
    overlayFont: sourceOverride.overlayFont ?? defaults.overlayFont,
    overlayBandOpacity: sourceOverride.overlayBandOpacity ?? defaults.overlayBandOpacity,
    overlaySize: sourceOverride.overlaySize ?? defaults.overlaySize,
    classicChannelNumberShadow:
      sourceOverride.classicChannelNumberShadow ?? defaults.classicChannelNumberShadow,
    primaryColorContrast:
      sourceOverride.primaryColorContrast ?? defaults.primaryColorContrast,
    secondaryColorContrast:
      sourceOverride.secondaryColorContrast ?? defaults.secondaryColorContrast,
    fontColorContrast: sourceOverride.fontColorContrast ?? defaults.fontColorContrast,
    timeIndicatorOpacity:
      sourceOverride.timeIndicatorOpacity ?? defaults.timeIndicatorOpacity,
    guideRowsDesktop: sourceOverride.guideRowsDesktop ?? defaults.guideRowsDesktop,
    guideRowsMobile: sourceOverride.guideRowsMobile ?? defaults.guideRowsMobile,
    programCellGaps: sourceOverride.programCellGaps ?? defaults.programCellGaps,
    roundedProgramCells:
      sourceOverride.roundedProgramCells ?? defaults.roundedProgramCells,
    staticOverlayOpacity:
      sourceOverride.staticOverlayOpacity ?? defaults.staticOverlayOpacity,
    appScanlinesOpacity:
      sourceOverride.appScanlinesOpacity ?? defaults.appScanlinesOpacity,
    glassEffect: sourceOverride.glassEffect ?? defaults.glassEffect,
    depthEffect: sourceOverride.depthEffect ?? defaults.depthEffect,
    episodeCodeFormat: sourceOverride.episodeCodeFormat ?? defaults.episodeCodeFormat,
  };

  return { baseTemplateId, payload };
}

export const ThemeEditorPanel: React.FC<ThemeEditorPanelProps> = ({
  mode,
  skin,
  resolvedMode,
  language,
  customThemes,
  themeOverrides,
  onUpdateBuiltInOverride,
  onUpdateCustomTheme,
  onCreateCustomTheme,
  onRequestResetBuiltIn,
  onRequestDeleteCustom,
  onCancel,
}) => {
  const tr = createTranslator(language);
  const customFonts = useCustomFonts();
  const fontFileInputRef = useRef<HTMLInputElement | null>(null);
  const [fontFeedback, setFontFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [fontUploading, setFontUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<ThemeEditorTab>('colours');
  const [nameError, setNameError] = useState<string | null>(null);

  // Create-mode draft state
  const initialTemplateSourceId: SkinId = skin.id;
  const initialDraft = buildPayloadFromSkin(
    initialTemplateSourceId,
    resolvedMode,
    customThemes,
    themeOverrides
  );
  const [templateChoiceId, setTemplateChoiceId] = useState<SkinId>(initialTemplateSourceId);
  const [draftBaseTemplateId, setDraftBaseTemplateId] = useState<BuiltInSkinId>(
    initialDraft.baseTemplateId
  );
  const [draftThemeName, setDraftThemeName] = useState<string>(
    `${skin.name} Custom`
  );
  const [draftPayload, setDraftPayload] = useState<ThemeOverridePayload>(initialDraft.payload);

  // Determine the editing baseline defaults (always derived from the shipped base template in current mode)
  const editingCustom = useMemo(
    () => (mode === 'edit' && skin.isCustom ? customThemes.find((c) => c.id === skin.id) : undefined),
    [customThemes, mode, skin.id, skin.isCustom]
  );

  const effectiveBaseTemplateId: BuiltInSkinId =
    mode === 'create'
      ? draftBaseTemplateId
      : editingCustom?.baseTemplateId ??
        (skin.id in RECEIVER_SKINS ? (skin.id as BuiltInSkinId) : 'retro');

  const shippedBaseSkin = useMemo(
    () => resolveSkinForMode(RECEIVER_SKINS[effectiveBaseTemplateId], resolvedMode),
    [effectiveBaseTemplateId, resolvedMode]
  );
  const shippedDefaults = useMemo(
    () => getDefaultThemeSettings(shippedBaseSkin, resolvedMode),
    [shippedBaseSkin, resolvedMode]
  );

  // Active payload being edited right now
  const activePayload: ThemeOverridePayload = useMemo(() => {
    if (mode === 'create') {
      return draftPayload;
    }
    return buildPayloadFromSkin(skin.id, resolvedMode, customThemes, themeOverrides).payload;
  }, [customThemes, draftPayload, mode, resolvedMode, skin.id, themeOverrides]);

  // Live preview skin object for Create mode preview strip (or active skin in Edit mode)
  const previewSkin: ReceiverSkin = useMemo(() => {
    if (mode === 'edit') return skin;
    return applyThemeOverrideToSkin(shippedBaseSkin, resolvedMode, draftPayload, {
      id: 'preview_custom',
      name: draftThemeName.trim() || tr('settings.theme.customEra'),
      baseTemplateId: draftBaseTemplateId,
    });
  }, [draftBaseTemplateId, draftPayload, draftThemeName, mode, resolvedMode, shippedBaseSkin, skin, tr]);

  const previewTheme: ThemeSettings = previewSkin.theme ?? shippedDefaults;

  const commitPatch = (patch: Partial<ThemeOverridePayload>) => {
    if (mode === 'create') {
      setDraftPayload((prev) => ({
        ...prev,
        ...patch,
        contentTypeColors: patch.contentTypeColors
          ? { ...(prev.contentTypeColors ?? shippedDefaults.contentTypeColors), ...patch.contentTypeColors }
          : prev.contentTypeColors,
        overlayColors: patch.overlayColors
          ? { ...(prev.overlayColors ?? shippedDefaults.overlayColors), ...patch.overlayColors }
          : prev.overlayColors,
      }));
      return;
    }

    if (editingCustom) {
      const nextCustom: CustomThemeDefinition = {
        ...editingCustom,
        ...patch,
        contentTypeColors: patch.contentTypeColors
          ? {
              ...(editingCustom.contentTypeColors ?? shippedDefaults.contentTypeColors),
              ...patch.contentTypeColors,
            }
          : editingCustom.contentTypeColors,
        overlayColors: patch.overlayColors
          ? {
              ...(editingCustom.overlayColors ?? shippedDefaults.overlayColors),
              ...patch.overlayColors,
            }
          : editingCustom.overlayColors,
        updatedAt: Date.now(),
      };
      onUpdateCustomTheme(nextCustom);
      return;
    }

    const currentOverride = themeOverrides[effectiveBaseTemplateId] ?? {};
    onUpdateBuiltInOverride(effectiveBaseTemplateId, {
      ...currentOverride,
      ...patch,
      contentTypeColors: patch.contentTypeColors
        ? {
            ...(currentOverride.contentTypeColors ?? shippedDefaults.contentTypeColors),
            ...patch.contentTypeColors,
          }
        : currentOverride.contentTypeColors,
      overlayColors: patch.overlayColors
        ? {
            ...(currentOverride.overlayColors ?? shippedDefaults.overlayColors),
            ...patch.overlayColors,
          }
        : currentOverride.overlayColors,
    });
  };

  const handleSelectTemplateInCreate = (nextTemplateId: SkinId) => {
    const prevTemplateName =
      customThemes.find((c) => c.id === templateChoiceId)?.name ??
      RECEIVER_SKINS[templateChoiceId as BuiltInSkinId]?.name ??
      '';
    const nextTemplateName =
      customThemes.find((c) => c.id === nextTemplateId)?.name ??
      RECEIVER_SKINS[nextTemplateId as BuiltInSkinId]?.name ??
      'Theme';

    setTemplateChoiceId(nextTemplateId);
    const cloned = buildPayloadFromSkin(nextTemplateId, resolvedMode, customThemes, themeOverrides);
    setDraftBaseTemplateId(cloned.baseTemplateId);
    setDraftPayload(cloned.payload);

    if (!draftThemeName.trim() || draftThemeName === `${prevTemplateName} Custom`) {
      setDraftThemeName(`${nextTemplateName} Custom`);
    }
  };

  const handleCreateSubmit = () => {
    const cleanName = draftThemeName.trim();
    if (!cleanName) {
      setNameError(tr('settings.fb.errThemeNameRequired'));
      return;
    }
    setNameError(null);
    const now = Date.now();
    const newCustom: CustomThemeDefinition = {
      ...draftPayload,
      id: `custom_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      baseTemplateId: draftBaseTemplateId,
      createdAt: now,
      updatedAt: now,
    };
    onCreateCustomTheme(newCustom);
  };

  const overlayCols: ThemeOverlayColors = {
    ...shippedDefaults.overlayColors,
    ...(activePayload.overlayColors ?? {}),
  };

  const ctCols: ContentTypeColors = {
    ...shippedDefaults.contentTypeColors,
    ...(activePayload.contentTypeColors ?? {}),
  };

  const updateOverlayColor = (key: keyof ThemeOverlayColors, hex: string) => {
    commitPatch({ overlayColors: { ...overlayCols, [key]: hex } });
  };

  const updateContentTypeColor = (key: keyof ContentTypeColors, hex: string) => {
    commitPatch({ contentTypeColors: { ...ctCols, [key]: hex } });
  };

  const previewDepthShadow = buildDepthBevelShadow(previewTheme.depthEffect);
  const previewEpisodeExample = formatEpisodeInfoForDisplay(
    'S01E05 · Live Broadcast Showcase',
    previewTheme.episodeCodeFormat
  );
  const handleUploadFontFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFontUploading(true);
    setFontFeedback(null);
    const result = await saveCustomFont(file);
    setFontUploading(false);
    if (result.ok) {
      setFontFeedback({
        type: 'ok',
        msg: tr('settings.theme.customFontUploaded', { name: result.font.name }),
      });
      return;
    }
    const errKeyMap = {
      invalid_type: 'settings.theme.customFontErrType',
      too_large: 'settings.theme.customFontErrSize',
      limit_reached: 'settings.theme.customFontErrLimit',
      invalid_font: 'settings.theme.customFontErrInvalid',
      storage_error: 'settings.theme.customFontErrStorage',
    } as const;
    setFontFeedback({ type: 'err', msg: tr(errKeyMap[result.error]) });
  };

  const handleDeleteCustomFont = async (fontId: string, fontName: string) => {
    const customToken = toCustomFontId(fontId);
    await deleteCustomFont(fontId);
    const patch: ThemeOverridePayload = {};
    if (activePayload.guideFont === customToken) patch.guideFont = 'default';
    if (activePayload.overlayFont === customToken) patch.overlayFont = 'default';
    if (Object.keys(patch).length > 0) {
      commitPatch(patch);
    }
    setFontFeedback({
      type: 'ok',
      msg: tr('settings.theme.customFontRemoved', { name: fontName }),
    });
  };

  const previewTitleFontFamily = resolveFontFamily(
    previewTheme.guideFont,
    previewSkin.defaultTitleFont,
    customFonts
  );
  const previewBodyFontFamily = resolveFontFamily(
    previewTheme.guideFont,
    previewSkin.defaultBodyFont,
    customFonts
  );
  const previewBoldChannelName =
    previewTheme.guideFont === 'sans_serif' ||
    (previewTheme.guideFont === 'default' && previewSkin.defaultTitleFont === 'sans_serif');

  const tabs: { id: ThemeEditorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'colours', label: tr('settings.theme.tabColours'), icon: Palette },
    { id: 'font_size', label: tr('settings.theme.tabFontSize'), icon: Type },
    { id: 'contrast', label: tr('settings.theme.tabContrast'), icon: Sliders },
    { id: 'guide_layout', label: tr('settings.theme.tabGuideLayout'), icon: Layers },
  ];

  return (
    <div className="p-4 space-y-4">
      {/* Top Identity / Template Section */}
      <div
        className="p-3.5 border-2 space-y-3"
        style={{
          backgroundColor: skin.cellBg,
          borderColor: skin.border,
          boxShadow: previewDepthShadow,
        }}
      >
        {mode === 'create' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-data text-xs font-semibold mb-1" style={{ color: skin.textMuted }}>
                {tr('settings.theme.templateLabel')}
              </label>
              <select
                value={templateChoiceId}
                onChange={(e) => handleSelectTemplateInCreate(e.target.value as SkinId)}
                className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                {BUILT_IN_SKIN_IDS.map((id) => (
                  <option key={id} value={id}>
                    {RECEIVER_SKINS[id].name}
                  </option>
                ))}
                {customThemes.map((ct) => (
                  <option key={ct.id} value={ct.id}>
                    {ct.name} ({tr('settings.theme.customBadge')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-data text-xs font-semibold mb-1" style={{ color: skin.textMuted }}>
                {tr('settings.theme.themeNameLabel')}
              </label>
              <input
                type="text"
                value={draftThemeName}
                onChange={(e) => {
                  setDraftThemeName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder={tr('settings.theme.themeNamePlaceholder')}
                className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: nameError ? '#EF4444' : skin.border,
                  color: skin.textPrimary,
                }}
              />
              {nameError && (
                <p className="font-data text-[11px] mt-1" style={{ color: '#FDA4AF' }}>
                  {nameError}
                </p>
              )}
            </div>
          </div>
        ) : editingCustom ? (
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1">
              <label className="block font-data text-xs font-semibold mb-1" style={{ color: skin.textMuted }}>
                {tr('settings.theme.themeNameLabel')}
              </label>
              <input
                type="text"
                value={editingCustom.name}
                onChange={(e) =>
                  onUpdateCustomTheme({
                    ...editingCustom,
                    name: e.target.value,
                    updatedAt: Date.now(),
                  })
                }
                placeholder={tr('settings.theme.themeNamePlaceholder')}
                className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => onRequestDeleteCustom(editingCustom.id, editingCustom.name)}
              className="min-h-[44px] px-4 border-2 stb-bevel font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
              style={{
                backgroundColor: '#7F1D1D',
                borderColor: '#EF4444',
                color: '#FFFFFF',
              }}
            >
              <Trash2 className="w-4 h-4" />
              <span>{tr('settings.theme.deleteAction')}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-pixel text-xs" style={{ color: skin.accent }}>
                {shippedBaseSkin.name}
              </div>
              <div className="font-data text-[11px] mt-0.5" style={{ color: skin.textMuted }}>
                {tr('settings.theme.editThemeDesc', { name: shippedBaseSkin.name })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onRequestResetBuiltIn(effectiveBaseTemplateId, shippedBaseSkin.name)}
              className="min-h-[44px] px-4 border-2 stb-bevel font-pixel text-xs flex items-center gap-2 cursor-pointer shrink-0"
              style={{
                backgroundColor: skin.headerBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              <RotateCcw className="w-4 h-4" style={{ color: skin.accent }} />
              <span>{tr('settings.theme.defaultAction')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Live Preview Strip */}
      <div
        className={`p-3 border-2 overflow-hidden relative ${
          previewTheme.roundedProgramCells ? 'rounded-xl' : ''
        } ${previewTheme.glassEffect ? 'skin-glass' : ''}`}
        style={{
          backgroundColor: previewSkin.appBg,
          borderColor: previewSkin.border,
          boxShadow: previewDepthShadow,
        }}
      >
        <div
          className={`flex items-stretch ${previewTheme.programCellGaps ? 'gap-2' : ''}`}
          style={{ fontFamily: previewBodyFontFamily }}
        >
          <div
            className={`px-3 py-2 border flex flex-col justify-center shrink-0 ${
              previewTheme.roundedProgramCells ? 'rounded-lg' : ''
            }`}
            style={{
              backgroundColor: previewTheme.guideChannelBg,
              borderColor: previewSkin.border,
              color: previewSkin.textPrimary,
              fontFamily: previewTitleFontFamily,
            }}
          >
            <span className="text-xs tabular-nums" style={{ color: previewSkin.accent }}>
              012
            </span>
            <span className={`text-[11px] ${previewBoldChannelName ? 'font-bold' : ''}`}>
              PREVUE
            </span>
          </div>

          <div
            className={`flex-1 px-3 py-2 border relative overflow-hidden ${
              previewTheme.roundedProgramCells ? 'rounded-lg' : ''
            }`}
            style={{
              backgroundColor: previewTheme.guideActiveProgramBg,
              borderColor: previewSkin.accent,
              color: previewSkin.accentText,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="font-bold truncate"
                style={{ fontSize: `${Math.round((12 * previewTheme.guideFontSize) / 100)}px` }}
              >
                {previewSkin.name}
              </span>
              <span
                className="px-1.5 py-0.5 text-[9px] font-bold shrink-0"
                style={{
                  backgroundColor: previewTheme.statusLive,
                  color: '#041208',
                }}
              >
                LIVE
              </span>
            </div>
            {previewEpisodeExample && (
              <div className="text-[11px] opacity-90 truncate mt-0.5">{previewEpisodeExample}</div>
            )}
          </div>

          <div
            className={`hidden sm:flex flex-1 px-3 py-2 border flex-col justify-center ${
              previewTheme.roundedProgramCells ? 'rounded-lg' : ''
            }`}
            style={{
              backgroundColor: previewTheme.guideProgramBg,
              borderColor: previewSkin.border,
              color: previewSkin.textPrimary,
            }}
          >
            <span
              className="font-semibold truncate"
              style={{ fontSize: `${Math.round((12 * previewTheme.guideFontSize) / 100)}px` }}
            >
              Up Next · Evening Feed
            </span>
            <span
              className="text-[11px] truncate"
              style={{
                color: previewSkin.textMuted,
                opacity: previewTheme.timeIndicatorOpacity / 100,
              }}
            >
              20:00 – 21:00
            </span>
          </div>
        </div>
      </div>

      {/* Editor Group Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={active}
              className="min-h-[44px] px-3 border-2 stb-bevel flex items-center justify-center gap-2 font-pixel text-[11px] whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: active ? skin.accent : skin.cellBg,
                borderColor: active ? skin.accent : skin.border,
                color: active ? skin.accentText : skin.textPrimary,
              }}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: COLOURS */}
      {activeTab === 'colours' && (
        <div className="space-y-5">
          {/* Core */}
          <div className="space-y-2">
            <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
              {tr('settings.theme.groupCore')}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              <HexColorRow
                label={tr('settings.theme.colorAppBg')}
                value={activePayload.appBg ?? shippedBaseSkin.appBg}
                defaultValue={shippedBaseSkin.appBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ appBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorSurface')}
                value={activePayload.panelBg ?? shippedBaseSkin.panelBg}
                defaultValue={shippedBaseSkin.panelBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ panelBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorElevatedSurface')}
                value={activePayload.headerBg ?? shippedBaseSkin.headerBg}
                defaultValue={shippedBaseSkin.headerBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ headerBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorSelectedSurface')}
                value={activePayload.selectedSurface ?? shippedDefaults.selectedSurface}
                defaultValue={shippedDefaults.selectedSurface}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ selectedSurface: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorCellBg')}
                value={activePayload.cellBg ?? shippedBaseSkin.cellBg}
                defaultValue={shippedBaseSkin.cellBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ cellBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorCellAltBg')}
                value={activePayload.cellAltBg ?? shippedBaseSkin.cellAltBg}
                defaultValue={shippedBaseSkin.cellAltBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ cellAltBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorBorder')}
                value={activePayload.border ?? shippedBaseSkin.border}
                defaultValue={shippedBaseSkin.border}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ border: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorAccent')}
                value={activePayload.accent ?? shippedBaseSkin.accent}
                defaultValue={shippedBaseSkin.accent}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ accent: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorAccentText')}
                value={activePayload.accentText ?? shippedBaseSkin.accentText}
                defaultValue={shippedBaseSkin.accentText}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ accentText: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorSecondary')}
                value={activePayload.secondary ?? shippedBaseSkin.secondary}
                defaultValue={shippedBaseSkin.secondary}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ secondary: hex })}
              />
            </div>
          </div>

          {/* Guide & Content Type Colors */}
          <div className="space-y-2 pt-3 border-t" style={{ borderColor: skin.border }}>
            <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
              {tr('settings.theme.groupGuide')}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              <HexColorRow
                label={tr('settings.theme.colorGuideChannelBg')}
                value={activePayload.guideChannelBg ?? shippedDefaults.guideChannelBg}
                defaultValue={shippedDefaults.guideChannelBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ guideChannelBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorGuideProgramBg')}
                value={activePayload.guideProgramBg ?? shippedDefaults.guideProgramBg}
                defaultValue={shippedDefaults.guideProgramBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ guideProgramBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorGuideActiveProgramBg')}
                value={
                  activePayload.guideActiveProgramBg ?? shippedDefaults.guideActiveProgramBg
                }
                defaultValue={shippedDefaults.guideActiveProgramBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ guideActiveProgramBg: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorGuidePlayhead')}
                value={activePayload.guidePlayheadColor ?? shippedDefaults.guidePlayheadColor}
                defaultValue={shippedDefaults.guidePlayheadColor}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ guidePlayheadColor: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorInfoPanelBg')}
                value={
                  activePayload.infoPanelBg ??
                  shippedBaseSkin.infoPanelBg ??
                  shippedBaseSkin.panelBg
                }
                defaultValue={shippedBaseSkin.infoPanelBg ?? shippedBaseSkin.panelBg}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ infoPanelBg: hex })}
              />
            </div>

            <div className="pt-2 space-y-2">
              <EditorToggleRow
                label={tr('settings.theme.contentTypeColors')}
                description={tr('settings.theme.contentTypeColorsDesc')}
                checked={
                  activePayload.contentTypeColorsEnabled ??
                  shippedDefaults.contentTypeColorsEnabled
                }
                onChange={(next) => commitPatch({ contentTypeColorsEnabled: next })}
                skin={skin}
                onLabel={tr('common.on')}
                offLabel={tr('common.off')}
              />

              {(activePayload.contentTypeColorsEnabled ??
                shippedDefaults.contentTypeColorsEnabled) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                  <HexColorRow
                    label={tr('settings.theme.ctMovie')}
                    value={ctCols.movie}
                    defaultValue={shippedDefaults.contentTypeColors.movie}
                    skin={skin}
                    resetLabel={tr('settings.theme.resetColor')}
                    onChange={(hex) => updateContentTypeColor('movie', hex)}
                  />
                  <HexColorRow
                    label={tr('settings.theme.ctNews')}
                    value={ctCols.news}
                    defaultValue={shippedDefaults.contentTypeColors.news}
                    skin={skin}
                    resetLabel={tr('settings.theme.resetColor')}
                    onChange={(hex) => updateContentTypeColor('news', hex)}
                  />
                  <HexColorRow
                    label={tr('settings.theme.ctSports')}
                    value={ctCols.sports}
                    defaultValue={shippedDefaults.contentTypeColors.sports}
                    skin={skin}
                    resetLabel={tr('settings.theme.resetColor')}
                    onChange={(hex) => updateContentTypeColor('sports', hex)}
                  />
                  <HexColorRow
                    label={tr('settings.theme.ctKids')}
                    value={ctCols.kids}
                    defaultValue={shippedDefaults.contentTypeColors.kids}
                    skin={skin}
                    resetLabel={tr('settings.theme.resetColor')}
                    onChange={(hex) => updateContentTypeColor('kids', hex)}
                  />
                  <HexColorRow
                    label={tr('settings.theme.ctDocumentary')}
                    value={ctCols.documentary}
                    defaultValue={shippedDefaults.contentTypeColors.documentary}
                    skin={skin}
                    resetLabel={tr('settings.theme.resetColor')}
                    onChange={(hex) => updateContentTypeColor('documentary', hex)}
                  />
                  <HexColorRow
                    label={tr('settings.theme.ctEntertainment')}
                    value={ctCols.entertainment}
                    defaultValue={shippedDefaults.contentTypeColors.entertainment}
                    skin={skin}
                    resetLabel={tr('settings.theme.resetColor')}
                    onChange={(hex) => updateContentTypeColor('entertainment', hex)}
                  />
                  <HexColorRow
                    label={tr('settings.theme.ctWeather')}
                    value={ctCols.weather}
                    defaultValue={shippedDefaults.contentTypeColors.weather}
                    skin={skin}
                    resetLabel={tr('settings.theme.resetColor')}
                    onChange={(hex) => updateContentTypeColor('weather', hex)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Text */}
          <div className="space-y-2 pt-3 border-t" style={{ borderColor: skin.border }}>
            <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
              {tr('settings.theme.groupText')}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              <HexColorRow
                label={tr('settings.theme.colorPrimaryText')}
                value={activePayload.textPrimary ?? shippedBaseSkin.textPrimary}
                defaultValue={shippedBaseSkin.textPrimary}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ textPrimary: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorMutedText')}
                value={activePayload.textMuted ?? shippedBaseSkin.textMuted}
                defaultValue={shippedBaseSkin.textMuted}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ textMuted: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorOsdText')}
                value={activePayload.osdColor ?? shippedBaseSkin.osdColor}
                defaultValue={shippedBaseSkin.osdColor}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ osdColor: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorInfoPanelText')}
                value={
                  activePayload.infoPanelText ??
                  shippedBaseSkin.infoPanelText ??
                  shippedBaseSkin.textPrimary
                }
                defaultValue={shippedBaseSkin.infoPanelText ?? shippedBaseSkin.textPrimary}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ infoPanelText: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorInfoPanelMuted')}
                value={
                  activePayload.infoPanelMuted ??
                  shippedBaseSkin.infoPanelMuted ??
                  shippedBaseSkin.textMuted
                }
                defaultValue={shippedBaseSkin.infoPanelMuted ?? shippedBaseSkin.textMuted}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ infoPanelMuted: hex })}
              />
            </div>
          </div>

          {/* Status */}
          <div className="space-y-2 pt-3 border-t" style={{ borderColor: skin.border }}>
            <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
              {tr('settings.theme.groupStatus')}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              <HexColorRow
                label={tr('settings.theme.colorStatusLive')}
                value={activePayload.statusLive ?? shippedDefaults.statusLive}
                defaultValue={shippedDefaults.statusLive}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ statusLive: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorStatusWarning')}
                value={activePayload.statusWarning ?? shippedDefaults.statusWarning}
                defaultValue={shippedDefaults.statusWarning}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ statusWarning: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorStatusError')}
                value={activePayload.statusError ?? shippedDefaults.statusError}
                defaultValue={shippedDefaults.statusError}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ statusError: hex })}
              />
              <HexColorRow
                label={tr('settings.theme.colorStatusInfo')}
                value={activePayload.statusInfo ?? shippedDefaults.statusInfo}
                defaultValue={shippedDefaults.statusInfo}
                skin={skin}
                resetLabel={tr('settings.theme.resetColor')}
                onChange={(hex) => commitPatch({ statusInfo: hex })}
              />
            </div>
          </div>

          {/* Overlay Style Headings (All 6 OSD Styles) */}
          <div className="space-y-4 pt-3 border-t" style={{ borderColor: skin.border }}>
            {/* Classic Overlay */}
            <div className="space-y-2">
              <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.theme.groupClassicOverlay')}
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <HexColorRow
                  label={tr('settings.theme.colorClassicBg')}
                  value={overlayCols.classicOverlayBg}
                  defaultValue={shippedDefaults.overlayColors.classicOverlayBg}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('classicOverlayBg', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorClassicShadow')}
                  value={overlayCols.classicChannelShadow}
                  defaultValue={shippedDefaults.overlayColors.classicChannelShadow}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('classicChannelShadow', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorClassicText')}
                  value={overlayCols.classicOsdText}
                  defaultValue={shippedDefaults.overlayColors.classicOsdText}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('classicOsdText', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorClassicProgress')}
                  value={overlayCols.classicProgressFill}
                  defaultValue={shippedDefaults.overlayColors.classicProgressFill}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('classicProgressFill', hex)}
                />
              </div>
            </div>

            {/* Satellite Overlay */}
            <div className="space-y-2">
              <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.theme.groupSatelliteOverlay')}
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <HexColorRow
                  label={tr('settings.theme.colorSatBg')}
                  value={overlayCols.satelliteOverlayBg}
                  defaultValue={shippedDefaults.overlayColors.satelliteOverlayBg}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('satelliteOverlayBg', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorSatBorder')}
                  value={overlayCols.satelliteOverlayBorder}
                  defaultValue={shippedDefaults.overlayColors.satelliteOverlayBorder}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('satelliteOverlayBorder', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorSatAccent')}
                  value={overlayCols.satelliteOverlayAccent}
                  defaultValue={shippedDefaults.overlayColors.satelliteOverlayAccent}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('satelliteOverlayAccent', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorSatText')}
                  value={overlayCols.satelliteOverlayText}
                  defaultValue={shippedDefaults.overlayColors.satelliteOverlayText}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('satelliteOverlayText', hex)}
                />
              </div>
            </div>

            {/* Lineup Overlay */}
            <div className="space-y-2">
              <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.theme.groupLineupOverlay')}
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <HexColorRow
                  label={tr('settings.theme.colorLineupBg')}
                  value={overlayCols.lineupOverlayBg}
                  defaultValue={shippedDefaults.overlayColors.lineupOverlayBg}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('lineupOverlayBg', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorLineupBorder')}
                  value={overlayCols.lineupOverlayBorder}
                  defaultValue={shippedDefaults.overlayColors.lineupOverlayBorder}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('lineupOverlayBorder', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorLineupNow')}
                  value={overlayCols.lineupOverlayNow}
                  defaultValue={shippedDefaults.overlayColors.lineupOverlayNow}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('lineupOverlayNow', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorLineupText')}
                  value={overlayCols.lineupOverlayText}
                  defaultValue={shippedDefaults.overlayColors.lineupOverlayText}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('lineupOverlayText', hex)}
                />
              </div>
            </div>

            {/* Receiver Overlay */}
            <div className="space-y-2">
              <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.theme.groupReceiverOverlay')}
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <HexColorRow
                  label={tr('settings.theme.colorReceiverBg')}
                  value={overlayCols.receiverOverlayBg}
                  defaultValue={shippedDefaults.overlayColors.receiverOverlayBg}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('receiverOverlayBg', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorReceiverInfoBg')}
                  value={overlayCols.receiverInfoBg}
                  defaultValue={shippedDefaults.overlayColors.receiverInfoBg}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('receiverInfoBg', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorReceiverBorder')}
                  value={overlayCols.receiverOverlayBorder}
                  defaultValue={shippedDefaults.overlayColors.receiverOverlayBorder}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('receiverOverlayBorder', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorReceiverAccent')}
                  value={overlayCols.receiverOverlayAccent}
                  defaultValue={shippedDefaults.overlayColors.receiverOverlayAccent}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('receiverOverlayAccent', hex)}
                />
              </div>
            </div>

            {/* CRT Overlay */}
            <div className="space-y-2">
              <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.theme.groupCrtOverlay')}
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <HexColorRow
                  label={tr('settings.theme.colorCrtText')}
                  value={overlayCols.crtOverlayColor}
                  defaultValue={shippedDefaults.overlayColors.crtOverlayColor}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('crtOverlayColor', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorCrtShadow')}
                  value={overlayCols.crtOverlayShadow}
                  defaultValue={shippedDefaults.overlayColors.crtOverlayShadow}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('crtOverlayShadow', hex)}
                />
              </div>
            </div>

            {/* Basic Cable Overlay */}
            <div className="space-y-2">
              <h4 className="font-pixel text-xs" style={{ color: skin.accent }}>
                {tr('settings.theme.groupBasicCableOverlay')}
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <HexColorRow
                  label={tr('settings.theme.colorCableBadgeBg')}
                  value={overlayCols.basicCableBadgeBg}
                  defaultValue={shippedDefaults.overlayColors.basicCableBadgeBg}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('basicCableBadgeBg', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorCableBadgeText')}
                  value={overlayCols.basicCableBadgeText}
                  defaultValue={shippedDefaults.overlayColors.basicCableBadgeText}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('basicCableBadgeText', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorCableBandBg')}
                  value={overlayCols.basicCableBandBg}
                  defaultValue={shippedDefaults.overlayColors.basicCableBandBg}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('basicCableBandBg', hex)}
                />
                <HexColorRow
                  label={tr('settings.theme.colorCableText')}
                  value={overlayCols.basicCableText}
                  defaultValue={shippedDefaults.overlayColors.basicCableText}
                  skin={skin}
                  resetLabel={tr('settings.theme.resetColor')}
                  onChange={(hex) => updateOverlayColor('basicCableText', hex)}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FONT & SIZE */}
      {activeTab === 'font_size' && (
        <div className="space-y-3 max-w-2xl">
          {/* Custom Fonts */}
          <div
            className="px-3 py-3 border space-y-2.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
                  {tr('settings.theme.customFonts')}
                </span>
                <span
                  className="font-data text-[10px] font-bold px-1.5 py-0.5 tabular-nums"
                  style={{
                    backgroundColor: skin.appBg,
                    color: skin.textMuted,
                    border: `1px solid ${skin.border}`,
                  }}
                >
                  {customFonts.length} / {MAX_CUSTOM_FONTS_PER_PROFILE}
                </span>
              </div>

              <input
                ref={fontFileInputRef}
                type="file"
                accept=".ttf,.otf,font/ttf,font/otf,application/x-font-ttf,application/x-font-opentype"
                className="sr-only"
                onChange={handleUploadFontFile}
              />
              <button
                type="button"
                disabled={fontUploading || customFonts.length >= MAX_CUSTOM_FONTS_PER_PROFILE}
                onClick={() => fontFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 border font-data text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: skin.accent,
                  borderColor: skin.accent,
                  color: skin.accentText,
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{tr('settings.theme.uploadFont')}</span>
              </button>
            </div>

            <p className="font-data text-[11px] leading-snug" style={{ color: skin.textMuted }}>
              {tr('settings.theme.customFontsDesc')}
            </p>

            {fontFeedback && (
              <div
                className="px-2.5 py-1.5 border font-data text-[11px]"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: fontFeedback.type === 'ok' ? '#22C55E' : '#EF4444',
                  color: fontFeedback.type === 'ok' ? '#86EFAC' : '#FCA5A5',
                }}
              >
                {fontFeedback.msg}
              </div>
            )}

            {customFonts.length === 0 ? (
              <div
                className="px-2.5 py-2 border border-dashed font-data text-[11px]"
                style={{
                  borderColor: skin.border,
                  color: skin.textMuted,
                }}
              >
                {tr('settings.theme.customFontsEmpty')}
              </div>
            ) : (
              <div className="space-y-1.5">
                {customFonts.map((font) => (
                  <div
                    key={font.id}
                    className="flex items-center justify-between gap-2.5 px-2.5 py-2 border"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-sm leading-tight truncate"
                        style={{
                          color: skin.textPrimary,
                          fontFamily: `"${font.familyName}", ui-sans-serif, system-ui, sans-serif`,
                        }}
                      >
                        {font.name}
                      </div>
                      <div
                        className="flex items-center gap-2 font-data text-[10px] mt-0.5"
                        style={{ color: skin.textMuted }}
                      >
                        <span className="uppercase font-semibold">{font.format}</span>
                        <span>·</span>
                        <span className="tabular-nums">{formatFontBytes(font.sizeBytes)}</span>
                        <span>·</span>
                        <span
                          style={{
                            fontFamily: `"${font.familyName}", ui-sans-serif, system-ui, sans-serif`,
                          }}
                        >
                          Aa Bb 123
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteCustomFont(font.id, font.name)}
                      className="w-8 h-8 flex items-center justify-center border cursor-pointer shrink-0 hover:opacity-85"
                      style={{
                        backgroundColor: skin.cellAltBg,
                        borderColor: skin.border,
                        color: skin.textMuted,
                      }}
                      title={tr('settings.theme.customFontsDelete')}
                      aria-label={tr('settings.theme.customFontsDelete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            className="px-3 py-2.5 border space-y-1.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <label className="block font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
              {tr('settings.theme.guideFont')}
            </label>
            <select
              value={activePayload.guideFont ?? shippedDefaults.guideFont}
              onChange={(e) => commitPatch({ guideFont: e.target.value as FontPresetId })}
              className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none cursor-pointer"
              style={{
                backgroundColor: skin.appBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              {FONT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} — {preset.stackLabel}
                </option>
              ))}
              {customFonts.length > 0 && (
                <optgroup label={tr('settings.theme.customFonts')}>
                  {customFonts.map((font) => (
                    <option key={font.id} value={toCustomFontId(font.id)}>
                      {font.name} ({font.format.toUpperCase()})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <EditorSliderRow
            label={tr('settings.theme.guideFontSize')}
            value={activePayload.guideFontSize ?? shippedDefaults.guideFontSize}
            min={75}
            max={140}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ guideFontSize: v })}
            skin={skin}
          />

          <EditorSliderRow
            label={tr('settings.theme.infoPanelFontSize')}
            value={activePayload.infoPanelFontSize ?? shippedDefaults.infoPanelFontSize}
            min={75}
            max={140}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ infoPanelFontSize: v })}
            skin={skin}
          />

          <div
            className="px-3 py-2.5 border space-y-1.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <label className="block font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
              {tr('settings.theme.overlayFont')}
            </label>
            <select
              value={activePayload.overlayFont ?? shippedDefaults.overlayFont}
              onChange={(e) => commitPatch({ overlayFont: e.target.value as FontPresetId })}
              className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none cursor-pointer"
              style={{
                backgroundColor: skin.appBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              {FONT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} — {preset.stackLabel}
                </option>
              ))}
              {customFonts.length > 0 && (
                <optgroup label={tr('settings.theme.customFonts')}>
                  {customFonts.map((font) => (
                    <option key={font.id} value={toCustomFontId(font.id)}>
                      {font.name} ({font.format.toUpperCase()})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <EditorSliderRow
            label={tr('settings.theme.overlayBandOpacity')}
            value={activePayload.overlayBandOpacity ?? shippedDefaults.overlayBandOpacity}
            min={0}
            max={100}
            step={2}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ overlayBandOpacity: v })}
            skin={skin}
          />

          <EditorSliderRow
            label={tr('settings.theme.overlaySize')}
            value={activePayload.overlaySize ?? shippedDefaults.overlaySize}
            min={75}
            max={140}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ overlaySize: v })}
            skin={skin}
          />

          <HexColorRow
            label={tr('settings.theme.classicOverlayBackground')}
            value={overlayCols.classicOverlayBg}
            defaultValue={shippedDefaults.overlayColors.classicOverlayBg}
            skin={skin}
            resetLabel={tr('settings.theme.resetColor')}
            onChange={(hex) => updateOverlayColor('classicOverlayBg', hex)}
          />

          <EditorToggleRow
            label={tr('settings.theme.classicChannelNumberShadow')}
            checked={
              activePayload.classicChannelNumberShadow ??
              shippedDefaults.classicChannelNumberShadow
            }
            onChange={(next) => commitPatch({ classicChannelNumberShadow: next })}
            skin={skin}
            onLabel={tr('common.on')}
            offLabel={tr('common.off')}
          />
        </div>
      )}

      {/* TAB 3: CONTRAST */}
      {activeTab === 'contrast' && (
        <div className="space-y-3 max-w-2xl">
          <EditorSliderRow
            label={tr('settings.theme.primaryColorContrast')}
            value={activePayload.primaryColorContrast ?? shippedDefaults.primaryColorContrast}
            min={50}
            max={150}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ primaryColorContrast: v })}
            skin={skin}
          />

          <EditorSliderRow
            label={tr('settings.theme.secondaryColorContrast')}
            value={activePayload.secondaryColorContrast ?? shippedDefaults.secondaryColorContrast}
            min={50}
            max={150}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ secondaryColorContrast: v })}
            skin={skin}
          />

          <EditorSliderRow
            label={tr('settings.theme.fontColorContrast')}
            value={activePayload.fontColorContrast ?? shippedDefaults.fontColorContrast}
            min={50}
            max={150}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ fontColorContrast: v })}
            skin={skin}
          />

          <EditorSliderRow
            label={tr('settings.theme.timeIndicatorOpacity')}
            value={activePayload.timeIndicatorOpacity ?? shippedDefaults.timeIndicatorOpacity}
            min={0}
            max={100}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => commitPatch({ timeIndicatorOpacity: v })}
            skin={skin}
          />
        </div>
      )}

      {/* TAB 4: GUIDE LAYOUT */}
      {activeTab === 'guide_layout' && (
        <div className="space-y-3 max-w-2xl">
          <div
            className="p-3 border space-y-3"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div>
              <div className="font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
                {tr('settings.theme.guideRows')}
              </div>
              <p className="font-data text-[11px] mt-0.5 leading-snug" style={{ color: skin.textMuted }}>
                {tr('settings.theme.guideRowsDesc')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                className="p-2.5 border space-y-2"
                style={{ backgroundColor: skin.panelBg, borderColor: skin.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-data text-xs" style={{ color: skin.textPrimary }}>
                    {tr('settings.theme.guideRowsTv')}
                  </span>
                  <span className="font-data text-xs font-bold tabular-nums" style={{ color: skin.accent }}>
                    {activePayload.guideRowsDesktop ?? shippedDefaults.guideRowsDesktop}
                  </span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={8}
                  step={1}
                  value={activePayload.guideRowsDesktop ?? shippedDefaults.guideRowsDesktop}
                  onChange={(e) => commitPatch({ guideRowsDesktop: Number(e.target.value) })}
                  className="w-full h-2 cursor-pointer accent-amber-400"
                />
              </div>

              <div
                className="p-2.5 border space-y-2"
                style={{ backgroundColor: skin.panelBg, borderColor: skin.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-data text-xs" style={{ color: skin.textPrimary }}>
                    {tr('settings.theme.guideRowsPhone')}
                  </span>
                  <span className="font-data text-xs font-bold tabular-nums" style={{ color: skin.accent }}>
                    {activePayload.guideRowsMobile ?? shippedDefaults.guideRowsMobile}
                  </span>
                </div>
                <input
                  type="range"
                  min={7}
                  max={12}
                  step={1}
                  value={activePayload.guideRowsMobile ?? shippedDefaults.guideRowsMobile}
                  onChange={(e) => commitPatch({ guideRowsMobile: Number(e.target.value) })}
                  className="w-full h-2 cursor-pointer accent-amber-400"
                />
              </div>
            </div>
          </div>

          <EditorToggleRow
            label={tr('settings.theme.programCellGaps')}
            description={tr('settings.theme.programCellGapsDesc')}
            checked={activePayload.programCellGaps ?? shippedDefaults.programCellGaps}
            onChange={(next) => commitPatch({ programCellGaps: next })}
            skin={skin}
            onLabel={tr('common.on')}
            offLabel={tr('common.off')}
          />

          <EditorToggleRow
            label={tr('settings.theme.roundedProgramCells')}
            description={tr('settings.theme.roundedProgramCellsDesc')}
            checked={activePayload.roundedProgramCells ?? shippedDefaults.roundedProgramCells}
            onChange={(next) => commitPatch({ roundedProgramCells: next })}
            skin={skin}
            onLabel={tr('common.on')}
            offLabel={tr('common.off')}
          />

          <EditorSliderRow
            label={tr('settings.theme.staticOverlay')}
            description={tr('settings.theme.staticOverlayDesc')}
            value={activePayload.staticOverlayOpacity ?? shippedDefaults.staticOverlayOpacity}
            min={0}
            max={50}
            step={5}
            formatValue={(v) => (v === 0 ? tr('common.off') : `${v}%`)}
            onChange={(v) => commitPatch({ staticOverlayOpacity: v })}
            skin={skin}
          />

          <EditorSliderRow
            label={tr('settings.theme.scanlines')}
            description={tr('settings.theme.scanlinesDesc')}
            value={activePayload.appScanlinesOpacity ?? shippedDefaults.appScanlinesOpacity}
            min={0}
            max={100}
            step={5}
            formatValue={(v) => (v === 0 ? tr('common.off') : `${v}%`)}
            onChange={(v) => commitPatch({ appScanlinesOpacity: v })}
            skin={skin}
          />

          <EditorToggleRow
            label={tr('settings.theme.glassEffect')}
            description={tr('settings.theme.glassEffectDesc')}
            checked={activePayload.glassEffect ?? shippedDefaults.glassEffect}
            onChange={(next) => commitPatch({ glassEffect: next })}
            skin={skin}
            onLabel={tr('common.on')}
            offLabel={tr('common.off')}
          />

          <EditorSliderRow
            label={tr('settings.theme.depthEffect')}
            description={tr('settings.theme.depthEffectDesc')}
            value={activePayload.depthEffect ?? shippedDefaults.depthEffect}
            min={0}
            max={150}
            step={10}
            formatValue={(v) => (v === 0 ? tr('common.off') : `${v}%`)}
            onChange={(v) => commitPatch({ depthEffect: v })}
            skin={skin}
          />

          <div
            className="px-3 py-2.5 border space-y-1.5"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <label className="block font-data text-xs font-semibold" style={{ color: skin.textPrimary }}>
              {tr('settings.theme.episodeCodeFormat')}
            </label>
            <select
              value={activePayload.episodeCodeFormat ?? shippedDefaults.episodeCodeFormat}
              onChange={(e) =>
                commitPatch({ episodeCodeFormat: e.target.value as EpisodeCodeFormat })
              }
              className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none cursor-pointer"
              style={{
                backgroundColor: skin.appBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              {EPISODE_CODE_FORMAT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({opt.example})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div
        className="pt-3 border-t flex flex-wrap items-center justify-end gap-2.5"
        style={{ borderColor: skin.border }}
      >
        {mode === 'create' ? (
          <>
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-4 border stb-bevel font-pixel text-xs cursor-pointer"
              style={{
                backgroundColor: skin.cellAltBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              {tr('common.back')}
            </button>
            <button
              type="button"
              onClick={handleCreateSubmit}
              className="min-h-[44px] px-5 border stb-bevel font-pixel text-xs flex items-center gap-2 cursor-pointer"
              style={{
                backgroundColor: skin.accent,
                borderColor: skin.accent,
                color: skin.accentText,
              }}
            >
              <Check className="w-4 h-4" />
              <span>{tr('settings.theme.createAction')}</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-5 border stb-bevel font-pixel text-xs flex items-center gap-2 cursor-pointer"
            style={{
              backgroundColor: skin.accent,
              borderColor: skin.accent,
              color: skin.accentText,
            }}
          >
            <Eye className="w-4 h-4" />
            <span>{tr('common.ok')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
