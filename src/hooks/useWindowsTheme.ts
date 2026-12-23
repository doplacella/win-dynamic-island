import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AppearancePreferences } from "../types/plugins";
import {
  APPEARANCE_PREFS_KEY,
  DEFAULT_APPEARANCE_PREFS,
  loadSavedJson,
  savePrefJson,
} from "../utils/preferences";
import { clampBarZoom, resolveAccentCssVars, resolveScrollbarVars } from "../utils/themeSkins";

export type AppTheme = "light" | "dark";

function detectInitialOsTheme(): AppTheme {
  try {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
  } catch {
    // Fallback chiaro predefinito di Windows
  }
  return "light";
}

function detectIsSettingsWindow(): boolean {
  try {
    if (typeof window !== "undefined" && window.location.search.includes("window=settings")) {
      return true;
    }
    return getCurrentWindow().label === "settings";
  } catch {
    return false;
  }
}

export function useWindowsTheme() {
  const [osTheme, setOsTheme] = useState<AppTheme>(detectInitialOsTheme);
  const [appearance, setAppearance] = useState<AppearancePreferences>(() =>
    loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );
  const lastAppliedZoomKeyRef = useRef<string | null>(null);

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

  useEffect(() => {
    const reload = () => {
      setAppearance(loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS));
    };

    let unlisten: (() => void) | undefined;
    listen<{ key?: string }>("settings:prefs-updated", (event) => {
      if (
        !event.payload?.key ||
        event.payload.key === APPEARANCE_PREFS_KEY ||
        event.payload.key === "wdi_backup_restored"
      ) {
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

  useEffect(() => {
    const isSettingsWin = detectIsSettingsWindow();
    const documentTheme: AppTheme = isSettingsWin ? osTheme : effectiveTheme;
    const html = document.documentElement;

    html.classList.toggle("dark", documentTheme === "dark");
    html.classList.toggle("light", documentTheme === "light");
    html.classList.toggle("compact-typo", Boolean(appearance.compactTypography));
    html.classList.toggle("no-animations", !appearance.animationsEnabled);
    html.classList.toggle("wdi-glass-enabled", appearance.glassEffects ?? true);
    html.classList.toggle("wdi-no-glass-effects", !(appearance.glassEffects ?? true));
    html.classList.remove("wdi-native-vibrancy");
    if (isSettingsWin) {
      html.style.colorScheme = documentTheme;
    } else {
      html.style.removeProperty("color-scheme");
    }

    // Finestra Impostazioni e barra condividono in modo armonico lo stesso colore d'accento
    const appliedAccentId = appearance.accentColor;
    const appliedSurface = isSettingsWin ? "adaptive" : appearance.surfaceTheme;

    const accentVars = resolveAccentCssVars(appliedAccentId);
    for (const [key, value] of Object.entries(accentVars)) {
      html.style.setProperty(key, value);
    }

    const scrollVars = resolveScrollbarVars(
      appliedSurface,
      documentTheme,
      appliedAccentId,
      "window"
    );
    html.style.setProperty("--wdi-scroll-track", scrollVars.track);
    html.style.setProperty("--wdi-scroll-track-border", scrollVars.trackBorder);
    html.style.setProperty("--wdi-scroll-thumb", scrollVars.thumb);
    html.style.setProperty("--wdi-scroll-thumb-hover", scrollVars.thumbHover);
    html.style.setProperty("--wdi-scroll-thumb-active", scrollVars.thumbActive);

    try {
      if (isSettingsWin) {
        const appWindow = getCurrentWindow();
        // Evita setTheme sulla finestra main frameless/trasparente (su Win10 22H2 può ridisegnare SM_CYCAPTION)
        appWindow.setTheme(null).catch(() => {});
        invoke<boolean>("set_settings_window_vibrancy", {
          isDark: osTheme === "dark",
          mode: "solid",
        }).catch(() => {});
      } else {
        const isAutoZoom = Boolean(appearance.barZoomAuto);
        const nextZoom = clampBarZoom(appearance.barZoom);
        const nextKey = isAutoZoom ? "auto" : `manual:${nextZoom.toFixed(2)}`;
        if (lastAppliedZoomKeyRef.current !== nextKey) {
          lastAppliedZoomKeyRef.current = nextKey;
          invoke("set_bar_zoom", { zoom: nextZoom, autoMode: isAutoZoom }).catch(
            () => {}
          );
        }
      }
    } catch {
      // Ignora se non supportato
    }
  }, [
    effectiveTheme,
    osTheme,
    appearance.surfaceTheme,
    appearance.accentColor,
    appearance.compactTypography,
    appearance.animationsEnabled,
    appearance.glassEffects,
    appearance.barZoom,
    appearance.barZoomAuto,
  ]);

  const updateAppearance = useCallback((patch: Partial<AppearancePreferences>) => {
    setAppearance((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(APPEARANCE_PREFS_KEY, next);
      return next;
    });
  }, []);

  return {
    effectiveTheme,
    osTheme,
    appearance,
    updateAppearance,
  };
}
