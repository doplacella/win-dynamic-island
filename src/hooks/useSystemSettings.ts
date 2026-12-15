import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export interface MonitorItem {
  id: string;
  label: string;
  isPrimary: boolean;
  width: number;
  height: number;
}

export interface SystemSettingsPayload {
  autostart: boolean;
  activeMonitorId: string;
  monitors: MonitorItem[];
}

export function useSystemSettings() {
  const [settings, setSettings] = useState<SystemSettingsPayload>({
    autostart: false,
    activeMonitorId: "",
    monitors: [],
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

  const selectMonitor = useCallback((monitorId: string) => {
    invoke<SystemSettingsPayload>("set_target_monitor", { monitorId })
      .then(setSettings)
      .catch(console.error);
  }, []);

  return { settings, setAutostart, selectMonitor, refreshSettings };
}
