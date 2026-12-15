import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AppearancePreferences,
  DesktopAccentPayload,
} from "../types/plugins";
import {
  APPEARANCE_PREFS_KEY,
  DEFAULT_APPEARANCE_PREFS,
  loadSavedJson,
  savePrefJson,
} from "../utils/preferences";

export type AppTheme = "light" | "dark";

const DEFAULT_DESKTOP_ACCENT: DesktopAccentPayload = {
  wallpaperAccent: "#0ea5e9",
  systemAccent: "#0078d4",
  palette: ["#0ea5e9"],
  sourceLabel: "Sfondo desktop",
};

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) {
    return { r: 14, g: 165, b: 233 };
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return { r: 14, g: 165, b: 233 };
  }
  return { r, g, b };
}

function getContrastHex(hex: string): string {
  const { r, g, b } = parseHexRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#09090b" : "#ffffff";
}

export function useWindowsTheme() {
  const [osTheme, setOsTheme] = useState<AppTheme>("dark");
  const [appearance, setAppearance] = useState<AppearancePreferences>(() =>
    loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );
  const [desktopAccent, setDesktopAccent] = useState<DesktopAccentPayload>(
    DEFAULT_DESKTOP_ACCENT
  );

  // Ascolta tema del sistema operativo Windows
  useEffect(() => {
    const appWindow = getCurrentWindow();
    let unlisten: (() => void) | undefined;

    const handleOsTheme = (t: "light" | "dark" | null) => {
      if (t === "light" || t === "dark") {
        setOsTheme(t);
      } else {
        const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
        setOsTheme(prefersDark ? "dark" : "light");
      }
    };

    appWindow.theme().then(handleOsTheme).catch(() => handleOsTheme(null));

    appWindow
      .onThemeChanged(({ payload }) => {
        handleOsTheme(payload);
      })
      .then((fn) => {
        unlisten = fn;
      });

    const mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onMediaChange = (e: MediaQueryListEvent) => {
      setOsTheme(e.matches ? "dark" : "light");
    };
    mediaQuery?.addEventListener?.("change", onMediaChange);

    return () => {
      if (unlisten) unlisten();
      mediaQuery?.removeEventListener?.("change", onMediaChange);
    };
  }, []);

  // Ascolta colore accento dallo sfondo desktop / Windows
  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<DesktopAccentPayload>("get_desktop_accent_state")
      .then(setDesktopAccent)
      .catch(console.error);

    listen<DesktopAccentPayload>("theme:accent-update", (event) => {
      setDesktopAccent(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  // Sincronizza preferenze tema/accento tra finestra main e finestra settings
  useEffect(() => {
    const reload = () => {
      setAppearance(loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS));
    };

    let unlisten: (() => void) | undefined;
    listen<{ key?: string }>("settings:prefs-updated", (event) => {
      if (!event.payload?.key || event.payload.key === APPEARANCE_PREFS_KEY) {
        reload();
      }
    }).then((fn) => {
      unlisten = fn;
    });

    window.addEventListener("storage", reload);
    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("storage", reload);
    };
  }, []);

  const effectiveTheme: AppTheme =
    appearance.themeMode === "system" ? osTheme : appearance.themeMode;

  const resolvedAccentHex: string =
    appearance.accentSource === "wallpaper"
      ? desktopAccent.wallpaperAccent
      : appearance.accentSource === "system"
      ? desktopAccent.systemAccent
      : appearance.customAccentHex || "#0ea5e9";

  // Applica classe dark, tema finestra nativa e variabili CSS --accent
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("dark", effectiveTheme === "dark");
    html.style.colorScheme = effectiveTheme;

    const { r, g, b } = parseHexRgb(resolvedAccentHex);
    html.style.setProperty("--accent", resolvedAccentHex);
    html.style.setProperty("--accent-rgb", `${r}, ${g}, ${b}`);
    html.style.setProperty("--accent-contrast", getContrastHex(resolvedAccentHex));

    try {
      const appWindow = getCurrentWindow();
      appWindow
        .setTheme(appearance.themeMode === "system" ? null : appearance.themeMode)
        .catch(() => {});
    } catch {
      // Ignora se non supportato
    }
  }, [effectiveTheme, appearance.themeMode, resolvedAccentHex]);

  const updateAppearance = useCallback((patch: Partial<AppearancePreferences>) => {
    setAppearance((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(APPEARANCE_PREFS_KEY, next);
      return next;
    });
  }, []);

  const refreshDesktopAccent = useCallback(() => {
    invoke<DesktopAccentPayload>("refresh_desktop_accent")
      .then(setDesktopAccent)
      .catch(console.error);
  }, []);

  return {
    effectiveTheme,
    osTheme,
    appearance,
    desktopAccent,
    resolvedAccentHex,
    updateAppearance,
    refreshDesktopAccent,
  };
}
