import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useWindowsTheme } from "./hooks/useWindowsTheme";
import { DynamicIsland } from "./components/DynamicIsland";
import { SettingsWindow } from "./components/SettingsWindow";
import { DetachedWidgetWindow } from "./components/DetachedWidgetWindow";
import { PluginId } from "./types/plugins";

type WindowRoute =
  | { kind: "main" }
  | { kind: "settings" }
  | { kind: "widget"; pluginId: PluginId };

function resolveWindowRoute(): WindowRoute {
  try {
    const label = getCurrentWindow().label;
    if (label === "settings") return { kind: "settings" };
    if (label.startsWith("widget-")) {
      const id = label.slice("widget-".length) as PluginId;
      if (id) return { kind: "widget", pluginId: id };
    }
  } catch {
    // Fallback to query params
  }
  const params = new URLSearchParams(window.location.search);
  const w = params.get("window");
  if (w === "settings") return { kind: "settings" };
  if (w === "widget") {
    const id = (params.get("id") || "weather") as PluginId;
    return { kind: "widget", pluginId: id };
  }
  return { kind: "main" };
}

export function App() {
  useWindowsTheme();
  const [route] = useState<WindowRoute>(resolveWindowRoute);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("window-settings", route.kind === "settings");
    html.classList.toggle("window-main", route.kind === "main");
    html.classList.toggle("window-widget", route.kind === "widget");
  }, [route]);

  if (route.kind === "settings") {
    return <SettingsWindow />;
  }

  if (route.kind === "widget") {
    return <DetachedWidgetWindow pluginId={route.pluginId} />;
  }

  return <DynamicIsland />;
}

export default App;
