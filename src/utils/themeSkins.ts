import { AccentColorId, BarSurfaceTheme } from "../types/plugins";

export interface BarSurfaceThemeMeta {
  id: BarSurfaceTheme;
  label: string;
  description: string;
  forceTone: "light" | "dark" | null;
  featured?: boolean;
  swatchBackground: string;
  swatchBorder: string;
  swatchText: string;
}

export interface AccentColorMeta {
  id: AccentColorId;
  label: string;
  hex: string;
  softHex: string;
  strongHex: string;
  textLightHex: string;
  textDarkHex: string;
  iconLightHex: string;
  iconDarkHex: string;
  onSolidHex: string;
  solidHoverHex: string;
}

export const BAR_SURFACE_THEMES: BarSurfaceThemeMeta[] = [
  {
    id: "adaptive",
    label: "Adattivo",
    description: "Segue tema chiaro o scuro",
    forceTone: null,
    swatchBackground: "linear-gradient(135deg, #f4f4f5 50%, #09090b 50%)",
    swatchBorder: "#a1a1aa",
    swatchText: "#71717a",
  },
  {
    id: "notch-oled",
    label: "Notch OLED",
    description: "Nero assoluto ad alto contrasto",
    forceTone: "dark",
    swatchBackground: "#000000",
    swatchBorder: "rgba(255,255,255,0.28)",
    swatchText: "#ffffff",
  },
  {
    id: "frosted-glass",
    label: "Vetro Satinato",
    description: "Superficie traslucida con riflesso",
    forceTone: null,
    swatchBackground:
      "linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(148,163,184,0.38) 100%)",
    swatchBorder: "rgba(255,255,255,0.55)",
    swatchText: "#0f172a",
  },
  {
    id: "space-titanium",
    label: "Titanio Grafite",
    description: "Finitura metallica scura satinata",
    forceTone: "dark",
    swatchBackground: "linear-gradient(180deg, #27272d 0%, #16161a 100%)",
    swatchBorder: "rgba(212,212,216,0.32)",
    swatchText: "#f4f4f5",
  },
  {
    id: "midnight",
    label: "Blu Notte",
    description: "Tonalità abisso con sfumatura indaco",
    forceTone: "dark",
    swatchBackground: "linear-gradient(180deg, #0c1730 0%, #060b18 100%)",
    swatchBorder: "rgba(129,140,248,0.38)",
    swatchText: "#e0e7ff",
  },
  {
    id: "silver-aqua",
    label: "Argento Perla",
    description: "Alluminio chiaro satinato perlaceo",
    forceTone: "light",
    swatchBackground: "linear-gradient(180deg, #f8fafc 0%, #e2e8f0 100%)",
    swatchBorder: "rgba(148,163,184,0.55)",
    swatchText: "#0f172a",
  },
  {
    id: "liquid-glass",
    label: "Vetro Liquido",
    description: "Bordo prismatico Fresnel, riflesso menisco e capsule di vetro spesso",
    forceTone: null,
    featured: true,
    swatchBackground:
      "linear-gradient(135deg, rgba(255,255,255,0.78) 0%, rgba(56,189,248,0.34) 48%, rgba(129,140,248,0.40) 100%)",
    swatchBorder: "rgba(186,230,253,0.92)",
    swatchText: "#0f172a",
  },
];

export const ACCENT_COLOR_PRESETS: AccentColorMeta[] = [
  {
    id: "sky",
    label: "Blu Cielo",
    hex: "#0ea5e9",
    softHex: "rgba(14, 165, 233, 0.16)",
    strongHex: "#0284c7",
    textLightHex: "#0369a1",
    textDarkHex: "#7dd3fc",
    iconLightHex: "#0284c7",
    iconDarkHex: "#38bdf8",
    onSolidHex: "#09090b",
    solidHoverHex: "#38bdf8",
  },
  {
    id: "indigo",
    label: "Indaco",
    hex: "#6366f1",
    softHex: "rgba(99, 102, 241, 0.16)",
    strongHex: "#4f46e5",
    textLightHex: "#4338ca",
    textDarkHex: "#a5b4fc",
    iconLightHex: "#4f46e5",
    iconDarkHex: "#818cf8",
    onSolidHex: "#ffffff",
    solidHoverHex: "#4f46e5",
  },
  {
    id: "graphite",
    label: "Grafite",
    hex: "#64748b",
    softHex: "rgba(100, 116, 139, 0.18)",
    strongHex: "#475569",
    textLightHex: "#334155",
    textDarkHex: "#cbd5e1",
    iconLightHex: "#475569",
    iconDarkHex: "#cbd5e1",
    onSolidHex: "#ffffff",
    solidHoverHex: "#475569",
  },
  {
    id: "emerald",
    label: "Smeraldo",
    hex: "#10b981",
    softHex: "rgba(16, 185, 129, 0.16)",
    strongHex: "#059669",
    textLightHex: "#047857",
    textDarkHex: "#6ee7b7",
    iconLightHex: "#059669",
    iconDarkHex: "#34d399",
    onSolidHex: "#09090b",
    solidHoverHex: "#34d399",
  },
  {
    id: "amber",
    label: "Ambra",
    hex: "#f59e0b",
    softHex: "rgba(245, 158, 11, 0.18)",
    strongHex: "#d97706",
    textLightHex: "#b45309",
    textDarkHex: "#fcd34d",
    iconLightHex: "#d97706",
    iconDarkHex: "#fbbf24",
    onSolidHex: "#09090b",
    solidHoverHex: "#fbbf24",
  },
  {
    id: "rose",
    label: "Corallo",
    hex: "#f43f5e",
    softHex: "rgba(244, 63, 94, 0.16)",
    strongHex: "#e11d48",
    textLightHex: "#be123c",
    textDarkHex: "#fda4af",
    iconLightHex: "#e11d48",
    iconDarkHex: "#fb7185",
    onSolidHex: "#09090b",
    solidHoverHex: "#fb7185",
  },
];

export function getAccentMeta(id: AccentColorId | undefined): AccentColorMeta {
  return (
    ACCENT_COLOR_PRESETS.find((a) => a.id === id) ?? ACCENT_COLOR_PRESETS[0]
  );
}

export interface AccentCssVars {
  "--wdi-accent": string;
  "--wdi-accent-soft": string;
  "--wdi-accent-strong": string;
  "--wdi-accent-text-light": string;
  "--wdi-accent-text-dark": string;
  "--wdi-accent-icon-light": string;
  "--wdi-accent-icon-dark": string;
  "--wdi-accent-surface-light": string;
  "--wdi-accent-surface-dark": string;
  "--wdi-accent-surface-strong-light": string;
  "--wdi-accent-surface-strong-dark": string;
  "--wdi-accent-surface-hover-light": string;
  "--wdi-accent-surface-hover-dark": string;
  "--wdi-accent-border-light": string;
  "--wdi-accent-border-dark": string;
  "--wdi-accent-border-strong-light": string;
  "--wdi-accent-border-strong-dark": string;
  "--wdi-accent-on-solid": string;
  "--wdi-accent-on-solid-soft": string;
  "--wdi-accent-solid-hover": string;
}

export function resolveAccentCssVars(id: AccentColorId | undefined): AccentCssVars {
  const accent = getAccentMeta(id);
  const darkOnSolid = accent.onSolidHex.toLowerCase() === "#09090b";
  return {
    "--wdi-accent": accent.hex,
    "--wdi-accent-soft": accent.softHex,
    "--wdi-accent-strong": accent.strongHex,
    "--wdi-accent-text-light": accent.textLightHex,
    "--wdi-accent-text-dark": accent.textDarkHex,
    "--wdi-accent-icon-light": accent.iconLightHex,
    "--wdi-accent-icon-dark": accent.iconDarkHex,
    "--wdi-accent-surface-light": hexToRgba(accent.hex, 0.06),
    "--wdi-accent-surface-dark": hexToRgba(accent.hex, 0.09),
    "--wdi-accent-surface-strong-light": hexToRgba(accent.hex, 0.14),
    "--wdi-accent-surface-strong-dark": hexToRgba(accent.hex, 0.2),
    "--wdi-accent-surface-hover-light": hexToRgba(accent.hex, 0.22),
    "--wdi-accent-surface-hover-dark": hexToRgba(accent.hex, 0.28),
    "--wdi-accent-border-light": hexToRgba(accent.hex, 0.2),
    "--wdi-accent-border-dark": hexToRgba(accent.hex, 0.26),
    "--wdi-accent-border-strong-light": hexToRgba(accent.hex, 0.44),
    "--wdi-accent-border-strong-dark": hexToRgba(accent.hex, 0.5),
    "--wdi-accent-on-solid": accent.onSolidHex,
    "--wdi-accent-on-solid-soft": darkOnSolid
      ? "rgba(9, 9, 11, 0.14)"
      : "rgba(255, 255, 255, 0.24)",
    "--wdi-accent-solid-hover": accent.solidHoverHex,
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(14, 165, 233, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface LiquidGlassRimColors {
  start: string;
  mid: string;
  end: string;
  highlight: string;
}

export interface ResolvedSurfaceVisuals {
  isDarkSurface: boolean;
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeOpacity: number;
  innerRimTopColor: string;
  innerRimBottomColor: string;
  spotlightColor: string;
  topSheenColor: string;
  noiseOpacity: number;
  scrollTrackColor: string;
  scrollTrackBorderColor: string;
  isLiquidGlass?: boolean;
  liquidRimColors?: LiquidGlassRimColors;
  liquidMeniscusColor?: string;
  liquidInnerGlowColor?: string;
  liquidOuterRimColor?: string;
}

export interface ScrollbarCssVars {
  track: string;
  trackBorder: string;
  thumb: string;
  thumbHover: string;
  thumbActive: string;
}

export function resolveScrollbarVars(
  surfaceTheme: BarSurfaceTheme | undefined,
  effectiveTheme: "light" | "dark",
  accentColor: AccentColorId | undefined,
  scope: "surface" | "window" = "surface"
): ScrollbarCssVars {
  const accent = getAccentMeta(accentColor);
  const surface = resolveSurfaceVisuals(surfaceTheme, effectiveTheme, 100);
  const useDark =
    scope === "window" ? effectiveTheme === "dark" : surface.isDarkSurface;

  let track: string;
  let trackBorder: string;
  if (scope === "surface" || surface.isDarkSurface === useDark) {
    track = surface.scrollTrackColor;
    trackBorder = surface.scrollTrackBorderColor;
  } else if (useDark) {
    track = "rgba(255, 255, 255, 0.10)";
    trackBorder = "rgba(255, 255, 255, 0.10)";
  } else {
    track = "rgba(15, 23, 42, 0.09)";
    trackBorder = "rgba(15, 23, 42, 0.10)";
  }

  return {
    track,
    trackBorder,
    thumb: hexToRgba(accent.hex, useDark ? 0.68 : 0.62),
    thumbHover: hexToRgba(accent.hex, useDark ? 0.90 : 0.86),
    thumbActive: accent.strongHex,
  };
}

export interface TransparencyPreset {
  name: string;
  label: string;
  transparency: number;
}

export const BAR_TRANSPARENCY_PRESETS: TransparencyPreset[] = [
  { name: "Opaca", label: "Opaca (0%)", transparency: 0 },
  { name: "Leggera", label: "Leggera (25%)", transparency: 25 },
  { name: "Media", label: "Media (50%)", transparency: 50 },
  { name: "Alta", label: "Alta (75%)", transparency: 75 },
  { name: "Trasparente", label: "Trasparente (100%)", transparency: 100 },
];

export function opacityToTransparencyPercent(barOpacity: number): number {
  const safe = Number.isFinite(barOpacity) ? barOpacity : 100;
  return Math.min(100, Math.max(0, Math.round(100 - safe)));
}

export function transparencyPercentToOpacity(transparencyPercent: number): number {
  const safe = Number.isFinite(transparencyPercent) ? transparencyPercent : 0;
  return Math.min(100, Math.max(0, Math.round(100 - safe)));
}

/**
 * Sorgente unica per la soglia di attivazione della sfocatura Acrylic nativa
 * (DWM Win32): attiva per `barOpacity` in `[5, 98]` (trasparenza 2%–95%).
 */
export function isNativeAcrylicOpacityActive(barOpacity: number): boolean {
  const safe = Number.isFinite(barOpacity) ? Math.round(barOpacity) : 100;
  return safe >= 5 && safe <= 98;
}

export const BAR_ZOOM_MIN = 0.75;
export const BAR_ZOOM_MAX = 1.5;
export const BAR_ZOOM_DEFAULT = 1.0;
export const BAR_ZOOM_AUTO_MIN_HIDPI = 0.85;
export const BAR_ZOOM_AUTO_MIN_STD = 1.0;
export const BAR_ZOOM_AUTO_MAX = 1.35;

export interface ZoomPreset {
  value: number;
  label: string;
}

export const BAR_ZOOM_PRESETS: ZoomPreset[] = [
  { value: 0.8, label: "80%" },
  { value: 0.9, label: "90%" },
  { value: 1.0, label: "100%" },
  { value: 1.15, label: "115%" },
  { value: 1.25, label: "125%" },
  { value: 1.5, label: "150%" },
];

export function clampBarZoom(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw)) {
    return BAR_ZOOM_DEFAULT;
  }
  const clamped = Math.min(BAR_ZOOM_MAX, Math.max(BAR_ZOOM_MIN, raw));
  return Math.round(clamped * 100) / 100;
}

export function resolveBarZoomPercent(barZoom: number | undefined): number {
  return Math.round(clampBarZoom(barZoom) * 100);
}

/**
 * Calcola lo zoom automatico della barra specchiato sul backend Rust (`src-tauri/src/lib.rs`).
 * Sui display standard (< 125% DPI) non scende sotto il 100% per preservare i font >= 10px;
 * sui portatili/schermi HiDPI (>= 125% DPI) scala fino a 85%–95%.
 */
export function computeAutoBarZoom(
  widthPx: number,
  heightPx: number,
  scaleFactor: number
): number {
  const sf =
    Number.isFinite(scaleFactor) && scaleFactor > 0
      ? Math.max(0.5, scaleFactor)
      : 1.0;
  const lw = widthPx / sf;
  const lh = heightPx / sf;
  if (!Number.isFinite(lw) || !Number.isFinite(lh) || lw <= 0 || lh <= 0) {
    return BAR_ZOOM_DEFAULT;
  }
  const raw = Math.min(Math.sqrt(lw / 1920), Math.sqrt(lh / 1080));
  const minAuto = sf >= 1.25 ? BAR_ZOOM_AUTO_MIN_HIDPI : BAR_ZOOM_AUTO_MIN_STD;
  const stepped = Math.round(raw * 20) / 20;
  return Math.round(Math.min(BAR_ZOOM_AUTO_MAX, Math.max(minAuto, stepped)) * 100) / 100;
}

export interface ShadowPreset {
  id: string;
  name: string;
  intensity: number;
  blur: number;
}

export const BAR_SHADOW_PRESETS: ShadowPreset[] = [
  { id: "none", name: "Nessuna", intensity: 0, blur: 10 },
  { id: "subtle", name: "Leggera", intensity: 25, blur: 10 },
  { id: "medium", name: "Media", intensity: 50, blur: 16 },
  { id: "deep", name: "Profonda", intensity: 85, blur: 24 },
];

export function resolveBarShadowFilter(
  barShadowIntensity: number | undefined,
  barShadowBlur: number | undefined,
  fillOpacity: number,
  variant: "main" | "ultra" | "preview" = "main"
): string | undefined {
  const rawIntensity =
    barShadowIntensity !== undefined && Number.isFinite(barShadowIntensity)
      ? Math.min(100, Math.max(0, Math.round(barShadowIntensity)))
      : 35;
  if (rawIntensity <= 0 || fillOpacity < 0.05) {
    return undefined;
  }
  const rawBlur =
    barShadowBlur !== undefined && Number.isFinite(barShadowBlur)
      ? Math.min(36, Math.max(2, Math.round(barShadowBlur)))
      : 12;

  const scale = variant === "ultra" ? 0.78 : variant === "preview" ? 0.85 : 1;
  const alpha = Number(((rawIntensity / 100) * 0.62).toFixed(3));
  const blurPx = Math.max(1, Math.round(rawBlur * scale));
  const offsetY = Math.max(1, Math.round((2 + (rawIntensity / 100) * 6) * scale));
  return `drop-shadow(0 ${offsetY}px ${blurPx}px rgba(0, 0, 0, ${alpha}))`;
}

export interface ResolvedIconVisibility {
  /** 0 = barra opaca o quasi, 1 = barra completamente trasparente */
  boost: number;
  /** Spessore tratto SVG per icone principali da 1.75px (1.75 → 2.15) */
  strokeWidth: number;
  /** Spessore tratto SVG per icone utilità da 2px (2.00 → 2.35) */
  strokeWidthBold: number;
  /** Spessore tratto SVG per icona espandi pillola da 2.2px (2.20 → 2.50) */
  strokeWidthHeavy: number;
  /** Riempimento duotone interno (undefined sotto soglia per preservare gli stati attivi/riposo) */
  duotoneFillOpacity: number | undefined;
  /** Alone drop-shadow opposto al colore delle icone per staccare dallo sfondo desktop */
  dropShadow: string | undefined;
  /** Sfondo micro-capsula discreta dietro la singola icona ad alta trasparenza */
  chipBg: string | undefined;
  /** Bordo sottile della micro-capsula */
  chipBorder: string | undefined;
  /** Colore separatore verticale potenziato */
  dividerColor: string | undefined;
}

/**
 * Calcola il rinforzo automatico di visibilità delle icone all'aumentare della trasparenza.
 * Nota: barOpacity è 100 = opaca e 0 = trasparente (usa opacityToTransparencyPercent).
 * isLightForeground: true se la barra usa icone chiare (surfaceVisuals.isDarkSurface === true).
 */
export function resolveIconVisibility(
  barOpacity: number,
  isLightForeground: boolean,
  enabled = true
): ResolvedIconVisibility {
  if (!enabled) {
    return {
      boost: 0,
      strokeWidth: 1.75,
      strokeWidthBold: 2.0,
      strokeWidthHeavy: 2.2,
      duotoneFillOpacity: undefined,
      dropShadow: undefined,
      chipBg: undefined,
      chipBorder: undefined,
      dividerColor: undefined,
    };
  }

  const transparencyPercent = opacityToTransparencyPercent(barOpacity);
  // Attivazione morbida oltre il 20% di trasparenza, picco pieno tra 95% e 100%
  const raw = Math.max(0, Math.min(1, (transparencyPercent - 20) / 75));
  const boost = raw * raw * (3 - 2 * raw); // smoothstep

  const strokeWidth = Number((1.75 + boost * 0.4).toFixed(2));
  const strokeWidthBold = Number((2.0 + boost * 0.35).toFixed(2));
  const strokeWidthHeavy = Number((2.2 + boost * 0.3).toFixed(2));

  if (boost <= 0.01) {
    return {
      boost: 0,
      strokeWidth: 1.75,
      strokeWidthBold: 2.0,
      strokeWidthHeavy: 2.2,
      duotoneFillOpacity: undefined,
      dropShadow: undefined,
      chipBg: undefined,
      chipBorder: undefined,
      dividerColor: undefined,
    };
  }

  const duotoneFillOpacity =
    boost >= 0.2 ? Number((0.18 + ((boost - 0.2) / 0.8) * 0.22).toFixed(3)) : undefined;

  const primaryAlpha = Number((boost * (isLightForeground ? 0.72 : 0.78)).toFixed(3));
  const haloAlpha = Number((boost * (isLightForeground ? 0.34 : 0.38)).toFixed(3));
  const dropShadow = isLightForeground
    ? `drop-shadow(0 1px 1px rgba(0, 0, 0, ${primaryAlpha})) drop-shadow(0 0 2.5px rgba(0, 0, 0, ${haloAlpha}))`
    : `drop-shadow(0 1px 1px rgba(255, 255, 255, ${primaryAlpha})) drop-shadow(0 0 2.5px rgba(255, 255, 255, ${haloAlpha}))`;

  // Micro-capsula progressiva oltre ~35% di trasparenza (mantiene trasparente il resto della barra)
  const chipFactor = Math.max(0, Math.min(1, (boost - 0.14) / 0.86));
  const chipAlpha = Number((chipFactor * (isLightForeground ? 0.42 : 0.56)).toFixed(3));
  const borderAlpha = Number((Math.max(0, boost - 0.22) * (isLightForeground ? 0.24 : 0.22)).toFixed(3));
  const dividerAlpha = Number((0.18 + boost * (isLightForeground ? 0.34 : 0.32)).toFixed(3));

  return {
    boost,
    strokeWidth,
    strokeWidthBold,
    strokeWidthHeavy,
    duotoneFillOpacity,
    dropShadow,
    chipBg:
      chipAlpha > 0.01
        ? isLightForeground
          ? `rgba(10, 10, 14, ${chipAlpha})`
          : `rgba(255, 255, 255, ${chipAlpha})`
        : undefined,
    chipBorder:
      borderAlpha > 0.01
        ? isLightForeground
          ? `rgba(255, 255, 255, ${borderAlpha})`
          : `rgba(15, 23, 42, ${borderAlpha})`
        : undefined,
    dividerColor: isLightForeground
      ? `rgba(255, 255, 255, ${dividerAlpha})`
      : `rgba(15, 23, 42, ${dividerAlpha})`,
  };
}

export function resolveSurfaceVisuals(
  surfaceTheme: BarSurfaceTheme | undefined,
  effectiveTheme: "light" | "dark",
  barOpacity: number
): ResolvedSurfaceVisuals {
  const skin = surfaceTheme ?? "adaptive";
  const clampedOpacity = Number.isFinite(barOpacity)
    ? Math.min(100, Math.max(0, Math.round(barOpacity)))
    : 100;
  // Rapporto 1:1 esatto: Trasparenza 0% -> fillOpacity 1.00, 25% -> 0.75, 50% -> 0.50, 75% -> 0.25, 100% -> 0.00
  const fillOpacity = clampedOpacity / 100;
  // Il bordo esterno resta leggermente visibile anche al 100% di trasparenza per individuare sempre la barra
  const strokeOpacity = Number((0.4 + fillOpacity * 0.6).toFixed(2));

  switch (skin) {
    case "notch-oled":
      return {
        isDarkSurface: true,
        fillColor: "#000000",
        fillOpacity,
        strokeColor: "rgba(255, 255, 255, 0.28)",
        strokeOpacity,
        innerRimTopColor: "rgba(255, 255, 255, 0.24)",
        innerRimBottomColor: "rgba(255, 255, 255, 0.05)",
        spotlightColor: "rgba(255, 255, 255, 0.11)",
        topSheenColor: "rgba(255, 255, 255, 0.07)",
        noiseOpacity: Number((fillOpacity * 0.045).toFixed(3)),
        scrollTrackColor: "rgba(255, 255, 255, 0.12)",
        scrollTrackBorderColor: "rgba(255, 255, 255, 0.16)",
      };

    case "frosted-glass": {
      const dark = effectiveTheme === "dark";
      return {
        isDarkSurface: dark,
        fillColor: dark ? "#141821" : "#f8fafc",
        fillOpacity,
        strokeColor: dark
          ? "rgba(255, 255, 255, 0.30)"
          : "rgba(100, 116, 139, 0.45)",
        strokeOpacity,
        innerRimTopColor: dark
          ? "rgba(255, 255, 255, 0.26)"
          : "rgba(255, 255, 255, 0.95)",
        innerRimBottomColor: dark
          ? "rgba(255, 255, 255, 0.07)"
          : "rgba(148, 163, 184, 0.32)",
        spotlightColor: dark
          ? "rgba(255, 255, 255, 0.16)"
          : "rgba(255, 255, 255, 0.72)",
        topSheenColor: dark
          ? "rgba(255, 255, 255, 0.12)"
          : "rgba(255, 255, 255, 0.52)",
        noiseOpacity: Number((fillOpacity * 0.07).toFixed(3)),
        scrollTrackColor: dark
          ? "rgba(255, 255, 255, 0.12)"
          : "rgba(15, 23, 42, 0.10)",
        scrollTrackBorderColor: dark
          ? "rgba(255, 255, 255, 0.16)"
          : "rgba(15, 23, 42, 0.14)",
      };
    }

    case "space-titanium":
      return {
        isDarkSurface: true,
        fillColor: "#1b1c20",
        fillOpacity,
        strokeColor: "rgba(212, 212, 216, 0.32)",
        strokeOpacity,
        innerRimTopColor: "rgba(244, 244, 245, 0.25)",
        innerRimBottomColor: "rgba(161, 161, 170, 0.07)",
        spotlightColor: "rgba(228, 228, 231, 0.14)",
        topSheenColor: "rgba(255, 255, 255, 0.09)",
        noiseOpacity: Number((fillOpacity * 0.068).toFixed(3)),
        scrollTrackColor: "rgba(212, 212, 216, 0.12)",
        scrollTrackBorderColor: "rgba(212, 212, 216, 0.18)",
      };

    case "midnight":
      return {
        isDarkSurface: true,
        fillColor: "#081022",
        fillOpacity,
        strokeColor: "rgba(129, 140, 248, 0.38)",
        strokeOpacity,
        innerRimTopColor: "rgba(165, 180, 252, 0.28)",
        innerRimBottomColor: "rgba(99, 102, 241, 0.09)",
        spotlightColor: "rgba(165, 180, 252, 0.16)",
        topSheenColor: "rgba(129, 140, 248, 0.10)",
        noiseOpacity: Number((fillOpacity * 0.055).toFixed(3)),
        scrollTrackColor: "rgba(129, 140, 248, 0.16)",
        scrollTrackBorderColor: "rgba(129, 140, 248, 0.22)",
      };

    case "silver-aqua":
      return {
        isDarkSurface: false,
        fillColor: "#eef2f6",
        fillOpacity,
        strokeColor: "rgba(100, 116, 139, 0.55)",
        strokeOpacity,
        innerRimTopColor: "rgba(255, 255, 255, 0.96)",
        innerRimBottomColor: "rgba(148, 163, 184, 0.28)",
        spotlightColor: "rgba(255, 255, 255, 0.85)",
        topSheenColor: "rgba(255, 255, 255, 0.62)",
        noiseOpacity: Number((fillOpacity * 0.06).toFixed(3)),
        scrollTrackColor: "rgba(100, 116, 139, 0.16)",
        scrollTrackBorderColor: "rgba(100, 116, 139, 0.20)",
      };

    case "liquid-glass": {
      const dark = effectiveTheme === "dark";
      const liquidStrokeOpacity = Number((0.58 + fillOpacity * 0.42).toFixed(2));
      return {
        isDarkSurface: dark,
        fillColor: dark ? "#0f172a" : "#f4f8fc",
        fillOpacity,
        strokeColor: dark
          ? "rgba(224, 242, 254, 0.58)"
          : "rgba(255, 255, 255, 0.92)",
        strokeOpacity: liquidStrokeOpacity,
        innerRimTopColor: dark
          ? "rgba(224, 242, 254, 0.48)"
          : "rgba(255, 255, 255, 0.98)",
        innerRimBottomColor: dark
          ? "rgba(129, 140, 248, 0.28)"
          : "rgba(56, 189, 248, 0.36)",
        spotlightColor: dark
          ? "rgba(186, 230, 253, 0.28)"
          : "rgba(255, 255, 255, 0.9)",
        topSheenColor: dark
          ? "rgba(224, 242, 254, 0.2)"
          : "rgba(255, 255, 255, 0.72)",
        noiseOpacity: Number((fillOpacity * 0.032).toFixed(3)),
        scrollTrackColor: dark
          ? "rgba(224, 242, 254, 0.14)"
          : "rgba(15, 23, 42, 0.09)",
        scrollTrackBorderColor: dark
          ? "rgba(186, 230, 253, 0.22)"
          : "rgba(14, 165, 233, 0.16)",
        isLiquidGlass: true,
        liquidRimColors: dark
          ? {
              start: "rgba(186, 230, 253, 0.8)",
              mid: "rgba(255, 255, 255, 0.92)",
              end: "rgba(165, 180, 252, 0.72)",
              highlight: "rgba(255, 255, 255, 0.98)",
            }
          : {
              start: "rgba(255, 255, 255, 0.98)",
              mid: "rgba(56, 189, 248, 0.64)",
              end: "rgba(129, 140, 248, 0.58)",
              highlight: "rgba(255, 255, 255, 1)",
            },
        liquidMeniscusColor: dark
          ? "rgba(224, 242, 254, 0.18)"
          : "rgba(255, 255, 255, 0.68)",
        liquidInnerGlowColor: dark
          ? "rgba(56, 189, 248, 0.18)"
          : "rgba(14, 165, 233, 0.12)",
        liquidOuterRimColor: dark
          ? "rgba(129, 140, 248, 0.36)"
          : "rgba(14, 165, 233, 0.24)",
      };
    }

    case "adaptive":
    default: {
      const dark = effectiveTheme === "dark";
      return {
        isDarkSurface: dark,
        fillColor: dark ? "#09090b" : "#ffffff",
        fillOpacity,
        strokeColor: dark
          ? "rgba(255, 255, 255, 0.22)"
          : "rgba(161, 161, 170, 0.85)",
        strokeOpacity,
        innerRimTopColor: dark
          ? "rgba(255, 255, 255, 0.14)"
          : "rgba(255, 255, 255, 0.88)",
        innerRimBottomColor: dark
          ? "rgba(255, 255, 255, 0.05)"
          : "rgba(212, 212, 216, 0.24)",
        spotlightColor: dark
          ? "rgba(255, 255, 255, 0.12)"
          : "rgba(255, 255, 255, 0.65)",
        topSheenColor: dark
          ? "rgba(255, 255, 255, 0.08)"
          : "rgba(255, 255, 255, 0.45)",
        noiseOpacity: Number((fillOpacity * 0.05).toFixed(3)),
        scrollTrackColor: dark
          ? "rgba(255, 255, 255, 0.12)"
          : "rgba(15, 23, 42, 0.09)",
        scrollTrackBorderColor: dark
          ? "rgba(255, 255, 255, 0.14)"
          : "rgba(15, 23, 42, 0.12)",
      };
    }
  }
}
