import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { BluetoothBatteryDevice } from "../types/plugins";

export function useBluetoothBattery() {
  const [devices, setDevices] = useState<BluetoothBatteryDevice[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsRefreshing(true);
    try {
      const list = await invoke<BluetoothBatteryDevice[]>(
        "get_bluetooth_battery_devices"
      );
      setDevices(Array.isArray(list) ? list : []);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      inFlightRef.current = false;
      setLoaded(true);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void refresh();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return {
    btDevices: devices,
    btLoaded: loaded,
    isRefreshingBt: isRefreshing,
    btErrorMsg: errorMsg,
    refreshBt: refresh,
  };
}
