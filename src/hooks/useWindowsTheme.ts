import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

export type AppTheme = "light" | "dark";

export function useWindowsTheme(): AppTheme {
  const [theme, setTheme] = useState<AppTheme>("dark");

  useEffect(() => {
    const appWindow = getCurrentWindow();
    let unlisten: (() => void) | undefined;

    const applyTheme = (t: "light" | "dark" | null) => {
      const resolved: AppTheme = t === "light" ? "light" : "dark";
      setTheme(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
    };

    appWindow.theme().then(applyTheme).catch(() => applyTheme("dark"));

    appWindow
      .onThemeChanged(({ payload }) => {
        applyTheme(payload);
      })
      .then((fn) => {
        unlisten = fn;
      });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return theme;
}
