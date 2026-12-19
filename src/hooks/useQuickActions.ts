import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { QuickActionsPayload } from "../types/plugins";

const EMPTY_QA: QuickActionsPayload = {
  bluetoothAvailable: false,
  bluetoothEnabled: false,
  wifiAvailable: false,
  wifiEnabled: false,
  airplaneModeActive: false,
  airplaneRestoreHint: null,
  recycleBinItems: 0,
  recycleBinSizeMb: 0,
};

export function useQuickActions() {
  const [quickActions, setQuickActions] =
    useState<QuickActionsPayload>(EMPTY_QA);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<QuickActionsPayload>("get_quickactions_state")
      .then(setQuickActions)
      .catch(console.error);

    listen<QuickActionsPayload>("quickactions:update", (event) => {
      setQuickActions(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const toggleBluetooth = useCallback(async () => {
    try {
      setActionError(null);
      setBusyAction("bluetooth");
      const next = await invoke<QuickActionsPayload>("toggle_bluetooth_radio");
      setQuickActions(next);
    } catch (err) {
      setActionError(String(err));
    } finally {
      setBusyAction(null);
    }
  }, []);

  const emptyRecycleBin = useCallback(async () => {
    try {
      setActionError(null);
      setBusyAction("recycle");
      const next = await invoke<QuickActionsPayload>(
        "empty_system_recycle_bin"
      );
      setQuickActions(next);
    } catch (err) {
      setActionError(String(err));
    } finally {
      setBusyAction(null);
    }
  }, []);

  const runSystemAction = useCallback(async (action: string) => {
    try {
      setActionError(null);
      setBusyAction(action);
      await invoke("trigger_quick_system_action", { action });
    } catch (err) {
      setActionError(String(err));
    } finally {
      setBusyAction(null);
    }
  }, []);

  const refreshQuickActions = useCallback(() => {
    invoke<QuickActionsPayload>("refresh_quickactions")
      .then(setQuickActions)
      .catch(() => {});
  }, []);

  const toggleWifi = useCallback(async () => {
    try {
      setActionError(null);
      setBusyAction("wifi");
      const next = await invoke<QuickActionsPayload>("toggle_wifi_radio");
      setQuickActions(next);
    } catch (err) {
      setActionError(String(err));
    } finally {
      setBusyAction(null);
    }
  }, []);

  const toggleAirplaneMode = useCallback(async () => {
    try {
      setActionError(null);
      setBusyAction("airplane");
      const next = await invoke<QuickActionsPayload>("toggle_airplane_mode");
      setQuickActions(next);
    } catch (err) {
      setActionError(String(err));
    } finally {
      setBusyAction(null);
    }
  }, []);

  return {
    quickActions,
    actionError,
    busyAction,
    refreshQuickActions,
    toggleBluetooth,
    toggleWifi,
    toggleAirplaneMode,
    emptyRecycleBin,
    runSystemAction,
  };
}
