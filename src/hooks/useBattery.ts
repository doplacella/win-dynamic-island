import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { BatteryPayload, PowerProfileId } from "../types/plugins";

export function useBattery() {
  const [battery, setBattery] = useState<BatteryPayload | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [brightnessError, setBrightnessError] = useState<string | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<BatteryPayload | null>("get_battery_state")
      .then(setBattery)
      .catch(console.error);

    listen<BatteryPayload>("battery:update", (event) => {
      setBattery(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const selectPowerProfile = useCallback(async (profile: PowerProfileId) => {
    try {
      setProfileError(null);
      const updated = await invoke<BatteryPayload | null>("set_power_profile", {
        profile,
      });
      if (updated) {
        setBattery(updated);
      }
    } catch (err) {
      setProfileError(String(err));
    }
  }, []);

  const setBrightnessPercent = useCallback(async (percent: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    setBattery((prev) =>
      prev ? { ...prev, brightnessPercent: clamped } : prev
    );
    try {
      setBrightnessError(null);
      const updated = await invoke<BatteryPayload | null>(
        "set_monitor_brightness",
        { percent: clamped }
      );
      if (updated) {
        setBattery(updated);
      }
    } catch (err) {
      setBrightnessError(String(err));
    }
  }, []);

  return {
    battery,
    profileError,
    brightnessError,
    selectPowerProfile,
    setBrightnessPercent,
  };
}
