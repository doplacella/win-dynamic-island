import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { VolumePayload } from "../types/plugins";

export function useVolume() {
  const [volume, setVolume] = useState<VolumePayload | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<VolumePayload | null>("get_volume_state")
      .then(setVolume)
      .catch(console.error);

    listen<VolumePayload | null>("volume:update", (event) => {
      setVolume(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const setVolumePercent = useCallback((percent: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    setVolume((prev) =>
      prev ? { ...prev, volumePercent: clamped, isMuted: clamped === 0 ? true : false } : prev
    );
    invoke("set_volume_level", { percent: clamped }).catch(console.error);
  }, []);

  const toggleMute = useCallback(() => {
    invoke("toggle_volume_mute").catch(console.error);
  }, []);

  return { volume, setVolumePercent, toggleMute };
}
