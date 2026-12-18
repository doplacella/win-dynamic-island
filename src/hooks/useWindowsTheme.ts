import { useCallback, useEffect, useState } from "react";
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
import { getAccentMeta, resolveScrollbarVars } from "../utils/themeSkins";

export type AppTheme = "light" | "dark";

export function useWindowsTheme() {
  const [osTheme, setOsTheme] = useState<AppTheme>("dark");
  const [appearance, setAppearance] = useState<AppearancePreferences>(() =>
    loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );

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
      if (!event.payload?.key || event.payload.key === APPEARANCE_PREFS_KEY || event.payload.key === "wdi_backup_restored") {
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
    const html = document.documentElement;
    html.classList.toggle("dark", effectiveTheme === "dark");
    html.classList.toggle("compact-typo", Boolean(appearance.compactTypography));
    html.classList.toggle("no-animations", !appearance.animationsEnabled);
    html.classList.toggle("wdi-glass-enabled", appearance.glassEffects ?? true);
    html.classList.toggle("wdi-no-glass-effects", !(appearance.glassEffects ?? true));
    html.style.colorScheme = effectiveTheme;

    const accent = getAccentMeta(appearance.accentColor);
    html.style.setProperty("--wdi-accent", accent.hex);
    html.style.setProperty("--wdi-accent-soft", accent.softHex);
    html.style.setProperty("--wdi-accent-strong", accent.strongHex);

    const scrollVars = resolveScrollbarVars(
      appearance.surfaceTheme,
      effectiveTheme,
      appearance.accentColor,
      "window"
    );
    html.style.setProperty("--wdi-scroll-track", scrollVars.track);
    html.style.setProperty("--wdi-scroll-track-border", scrollVars.trackBorder);
    html.style.setProperty("--wdi-scroll-thumb", scrollVars.thumb);
    html.style.setProperty("--wdi-scroll-thumb-hover", scrollVars.thumbHover);
    html.style.setProperty("--wdi-scroll-thumb-active", scrollVars.thumbActive);

    try {
      const appWindow = getCurrentWindow();
      appWindow
        .setTheme(appearance.themeMode === "system" ? null : appearance.themeMode)
        .catch(() => {});

      const isSettingsWin =
        appWindow.label === "settings" ||
        window.location.search.includes("window=settings");
      if (isSettingsWin) {
        invoke<boolean>("set_settings_window_vibrancy", {
          isDark: effectiveTheme === "dark",
          mode: appearance.settingsVibrancy ?? "mica",
        })
          .then((applied) => {
            html.classList.toggle("wdi-native-vibrancy", Boolean(applied));
          })
          .catch(() => {
            html.classList.remove("wdi-native-vibrancy");
          });
      }
    } catch {
      // Ignora se non supportato
    }
  }, [
    effectiveTheme,
    appearance.themeMode,
    appearance.surfaceTheme,
    appearance.accentColor,
    appearance.compactTypography,
    appearance.animationsEnabled,
    appearance.glassEffects,
    appearance.settingsVibrancy,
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
