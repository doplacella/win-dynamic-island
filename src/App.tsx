import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useWindowsTheme } from "./hooks/useWindowsTheme";
import { DynamicIsland } from "./components/DynamicIsland";
import { SettingsWindow } from "./components/SettingsWindow";

type WindowRoute = "main" | "settings";

function resolveWindowRoute(): WindowRoute {
  try {
    const label = getCurrentWindow().label;
    if (label === "settings") return "settings";
  } catch {
    // Fallback to query params
  }
  const params = new URLSearchParams(window.location.search);
  return params.get("window") === "settings" ? "settings" : "main";
}

export function App() {
  const { effectiveTheme } = useWindowsTheme();
  const [route] = useState<WindowRoute>(resolveWindowRoute);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("window-settings", route === "settings");
    html.classList.toggle("window-main", route === "main");
  }, [route]);

  if (route === "settings") {
    return <SettingsWindow />;
  }

  return <DynamicIsland effectiveTheme={effectiveTheme} />;
}

export default App;
