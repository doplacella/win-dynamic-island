import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { HotkeyBindings } from "../types/plugins";

export interface MonitorItem {
  id: string;
  label: string;
  isPrimary: boolean;
  width: number;
  height: number;
}

export interface SystemSettingsPayload {
  autostart: boolean;
  startInUltraCompact: boolean;
  ultraCompactActive: boolean;
  hideInFullscreen: boolean;
  globalHotkeysEnabled: boolean;
  hotkeyBindings: HotkeyBindings;
  activeMonitorId: string;
  monitors: MonitorItem[];
  barZoom?: number;
}

export const DEFAULT_HOTKEY_BINDINGS: HotkeyBindings = {
  spotlight: "Alt+Space",
  clipboard: "Alt+V",
  notes: "Alt+N",
  screenshot: "Alt+Shift+S",
  ultraCompact: "Alt+I",
};

export function useSystemSettings() {
  const [settings, setSettings] = useState<SystemSettingsPayload>({
    autostart: false,
    startInUltraCompact: false,
    ultraCompactActive: false,
    hideInFullscreen: true,
    globalHotkeysEnabled: true,
    hotkeyBindings: DEFAULT_HOTKEY_BINDINGS,
    activeMonitorId: "",
    monitors: [],
    barZoom: 1.0,
  });

  const refreshSettings = useCallback(() => {
    invoke<SystemSettingsPayload>("get_system_settings")
      .then(setSettings)
      .catch(console.error);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    refreshSettings();

    listen<SystemSettingsPayload>("system:settings", (event) => {
      setSettings(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [refreshSettings]);

  const setAutostart = useCallback((enabled: boolean) => {
    invoke<SystemSettingsPayload>("toggle_autostart", { enabled })
      .then(setSettings)
      .catch(console.error);
  }, []);

  const setStartInUltraCompact = useCallback((enabled: boolean) => {
    invoke<SystemSettingsPayload>("set_start_in_ultra_compact", { enabled })
      .then(setSettings)
      .catch(console.error);
  }, []);

  const setUltraCompactMode = useCallback((enabled: boolean) => {
    invoke<SystemSettingsPayload>("set_ultra_compact_mode", { enabled })
      .then(setSettings)
      .catch(console.error);
  }, []);

  const setHideInFullscreen = useCallback((enabled: boolean) => {
    invoke<SystemSettingsPayload>("set_hide_in_fullscreen_mode", { enabled })
      .then(setSettings)
      .catch(console.error);
  }, []);

  const setGlobalHotkeys = useCallback((enabled: boolean) => {
    invoke<SystemSettingsPayload>("set_global_hotkeys_mode", { enabled })
      .then(setSettings)
      .catch(console.error);
  }, []);

  const updateHotkeyBindings = useCallback((bindings: HotkeyBindings) => {
    invoke<SystemSettingsPayload>("update_hotkey_bindings", { bindings })
      .then(setSettings)
      .catch(console.error);
  }, []);

  const selectMonitor = useCallback((monitorId: string) => {
    invoke<SystemSettingsPayload>("set_target_monitor", { monitorId })
      .then(setSettings)
      .catch(console.error);
  }, []);

  return {
    settings,
    setAutostart,
    setStartInUltraCompact,
    setUltraCompactMode,
    setHideInFullscreen,
    setGlobalHotkeys,
    updateHotkeyBindings,
    selectMonitor,
    refreshSettings,
  };
}
