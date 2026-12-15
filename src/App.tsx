import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useWindowsTheme } from "./hooks/useWindowsTheme";
import { DynamicIsland } from "./components/DynamicIsland";
import { SettingsWindow } from "./components/SettingsWindow";

function resolveWindowMode(): "main" | "settings" {
  try {
    const label = getCurrentWindow().label;
    if (label === "settings") return "settings";
  } catch {
    // Fallback to query param
  }
  const params = new URLSearchParams(window.location.search);
  return params.get("window") === "settings" ? "settings" : "main";
}

export function App() {
  useWindowsTheme();
  const [mode] = useState<"main" | "settings">(resolveWindowMode);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("window-settings", mode === "settings");
    html.classList.toggle("window-main", mode === "main");
  }, [mode]);

  if (mode === "settings") {
    return <SettingsWindow />;
  }

  return <DynamicIsland />;
}

export default App;
