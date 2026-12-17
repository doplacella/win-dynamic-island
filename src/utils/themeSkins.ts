import { AccentColorId, BarSurfaceTheme } from "../types/plugins";

export interface BarSurfaceThemeMeta {
  id: BarSurfaceTheme;
  label: string;
  description: string;
  forceTone: "light" | "dark" | null;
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
];

export const ACCENT_COLOR_PRESETS: AccentColorMeta[] = [
  {
    id: "sky",
    label: "Blu Cielo",
    hex: "#0ea5e9",
    softHex: "rgba(14, 165, 233, 0.16)",
    strongHex: "#0284c7",
  },
  {
    id: "indigo",
    label: "Indaco",
    hex: "#6366f1",
    softHex: "rgba(99, 102, 241, 0.16)",
    strongHex: "#4f46e5",
  },
  {
    id: "graphite",
    label: "Grafite",
    hex: "#64748b",
    softHex: "rgba(100, 116, 139, 0.18)",
    strongHex: "#475569",
  },
  {
    id: "emerald",
    label: "Smeraldo",
    hex: "#10b981",
    softHex: "rgba(16, 185, 129, 0.16)",
    strongHex: "#059669",
  },
  {
    id: "amber",
    label: "Ambra",
    hex: "#f59e0b",
    softHex: "rgba(245, 158, 11, 0.18)",
    strongHex: "#d97706",
  },
  {
    id: "rose",
    label: "Corallo",
    hex: "#f43f5e",
    softHex: "rgba(244, 63, 94, 0.16)",
    strongHex: "#e11d48",
  },
];

export function getAccentMeta(id: AccentColorId | undefined): AccentColorMeta {
  return (
    ACCENT_COLOR_PRESETS.find((a) => a.id === id) ?? ACCENT_COLOR_PRESETS[0]
  );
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

export interface ResolvedSurfaceVisuals {
  isDarkSurface: boolean;
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeOpacity: number;
  specularColor: string | null;
  innerRimTopColor: string;
  innerRimBottomColor: string;
  scrollTrackColor: string;
  scrollTrackBorderColor: string;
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

export function resolveSurfaceVisuals(
  surfaceTheme: BarSurfaceTheme | undefined,
  effectiveTheme: "light" | "dark",
  barOpacity: number
): ResolvedSurfaceVisuals {
  const skin = surfaceTheme ?? "adaptive";
  const baseOpacity = Math.min(1, Math.max(0.25, barOpacity / 100));

  switch (skin) {
    case "notch-oled":
      return {
        isDarkSurface: true,
        fillColor: "#000000",
        fillOpacity: Math.max(0.88, baseOpacity),
        strokeColor: "rgba(255, 255, 255, 0.24)",
        strokeOpacity: 1,
        specularColor: "rgba(255, 255, 255, 0.16)",
        innerRimTopColor: "rgba(255, 255, 255, 0.18)",
        innerRimBottomColor: "rgba(255, 255, 255, 0.04)",
        scrollTrackColor: "rgba(255, 255, 255, 0.10)",
        scrollTrackBorderColor: "rgba(255, 255, 255, 0.14)",
      };

    case "frosted-glass": {
      const dark = effectiveTheme === "dark";
      const glassOpacity = Math.min(0.88, Math.max(0.45, baseOpacity * 0.78));
      return {
        isDarkSurface: dark,
        fillColor: dark ? "#141821" : "#f8fafc",
        fillOpacity: glassOpacity,
        strokeColor: dark
          ? "rgba(255, 255, 255, 0.28)"
          : "rgba(255, 255, 255, 0.85)",
        strokeOpacity: 1,
        specularColor: dark
          ? "rgba(255, 255, 255, 0.24)"
          : "rgba(255, 255, 255, 0.95)",
        innerRimTopColor: dark
          ? "rgba(255, 255, 255, 0.26)"
          : "rgba(255, 255, 255, 0.95)",
        innerRimBottomColor: dark
          ? "rgba(255, 255, 255, 0.06)"
          : "rgba(148, 163, 184, 0.28)",
        scrollTrackColor: dark
          ? "rgba(255, 255, 255, 0.12)"
          : "rgba(15, 23, 42, 0.10)",
        scrollTrackBorderColor: dark
          ? "rgba(255, 255, 255, 0.16)"
          : "rgba(15, 23, 42, 0.12)",
      };
    }

    case "space-titanium":
      return {
        isDarkSurface: true,
        fillColor: "#1b1c20",
        fillOpacity: Math.max(0.82, baseOpacity),
        strokeColor: "rgba(212, 212, 216, 0.28)",
        strokeOpacity: 1,
        specularColor: "rgba(228, 228, 231, 0.20)",
        innerRimTopColor: "rgba(244, 244, 245, 0.20)",
        innerRimBottomColor: "rgba(161, 161, 170, 0.05)",
        scrollTrackColor: "rgba(212, 212, 216, 0.12)",
        scrollTrackBorderColor: "rgba(212, 212, 216, 0.16)",
      };

    case "midnight":
      return {
        isDarkSurface: true,
        fillColor: "#081022",
        fillOpacity: Math.max(0.84, baseOpacity),
        strokeColor: "rgba(129, 140, 248, 0.34)",
        strokeOpacity: 1,
        specularColor: "rgba(165, 180, 252, 0.22)",
        innerRimTopColor: "rgba(165, 180, 252, 0.24)",
        innerRimBottomColor: "rgba(99, 102, 241, 0.06)",
        scrollTrackColor: "rgba(129, 140, 248, 0.16)",
        scrollTrackBorderColor: "rgba(129, 140, 248, 0.22)",
      };

    case "silver-aqua":
      return {
        isDarkSurface: false,
        fillColor: "#eef2f6",
        fillOpacity: Math.max(0.84, baseOpacity),
        strokeColor: "rgba(148, 163, 184, 0.55)",
        strokeOpacity: 1,
        specularColor: "rgba(255, 255, 255, 0.88)",
        innerRimTopColor: "rgba(255, 255, 255, 0.92)",
        innerRimBottomColor: "rgba(148, 163, 184, 0.22)",
        scrollTrackColor: "rgba(100, 116, 139, 0.16)",
        scrollTrackBorderColor: "rgba(100, 116, 139, 0.18)",
      };

    case "adaptive":
    default: {
      const dark = effectiveTheme === "dark";
      return {
        isDarkSurface: dark,
        fillColor: dark ? "#09090b" : "#ffffff",
        fillOpacity: baseOpacity,
        strokeColor: dark
          ? "rgba(255, 255, 255, 0.15)"
          : "rgba(212, 212, 216, 0.90)",
        strokeOpacity: Math.min(1, Math.max(0.35, baseOpacity)),
        specularColor: null,
        innerRimTopColor: dark
          ? "rgba(255, 255, 255, 0.12)"
          : "rgba(255, 255, 255, 0.85)",
        innerRimBottomColor: dark
          ? "rgba(255, 255, 255, 0.02)"
          : "rgba(212, 212, 216, 0.18)",
        scrollTrackColor: dark
          ? "rgba(255, 255, 255, 0.10)"
          : "rgba(15, 23, 42, 0.09)",
        scrollTrackBorderColor: dark
          ? "rgba(255, 255, 255, 0.10)"
          : "rgba(15, 23, 42, 0.10)",
      };
    }
  }
}
