import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { VolumePayload, VolumeSpectrumPayload } from "../types/plugins";

const EMPTY_SPECTRUM: VolumeSpectrumPayload = {
  bands: new Array(16).fill(0),
  peakPercent: 0,
  isActive: false,
};

export function useVolume() {
  const [volume, setVolume] = useState<VolumePayload | null>(null);
  const [spectrum, setSpectrum] =
    useState<VolumeSpectrumPayload>(EMPTY_SPECTRUM);

  useEffect(() => {
    let unlistenVol: (() => void) | undefined;
    let unlistenSpec: (() => void) | undefined;

    invoke<VolumePayload | null>("get_volume_state")
      .then(setVolume)
      .catch(console.error);

    invoke<VolumeSpectrumPayload>("get_volume_spectrum")
      .then(setSpectrum)
      .catch(console.error);

    listen<VolumePayload | null>("volume:update", (event) => {
      setVolume(event.payload);
    }).then((fn) => {
      unlistenVol = fn;
    });

    listen<VolumeSpectrumPayload>("volume:spectrum", (event) => {
      setSpectrum(event.payload);
    }).then((fn) => {
      unlistenSpec = fn;
    });

    return () => {
      if (unlistenVol) unlistenVol();
      if (unlistenSpec) unlistenSpec();
    };
  }, []);

  const setVolumePercent = useCallback((percent: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    setVolume((prev) =>
      prev ? { ...prev, volumePercent: clamped, isMuted: clamped === 0 } : prev
    );
    invoke("set_volume_level", { percent: clamped }).catch(console.error);
  }, []);

  const toggleMute = useCallback(() => {
    invoke("toggle_volume_mute").catch(console.error);
  }, []);

  const selectOutputDevice = useCallback((deviceId: string) => {
    if (!deviceId) return;
    setVolume((prev) =>
      prev
        ? {
            ...prev,
            activeDeviceId: deviceId,
            outputDevices: prev.outputDevices.map((d) => ({
              ...d,
              isDefault: d.id === deviceId,
            })),
          }
        : prev
    );
    invoke("set_audio_output_device", { deviceId }).catch(console.error);
  }, []);

  const setAppVolumePercent = useCallback((pid: number, percent: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    setVolume((prev) =>
      prev
        ? {
            ...prev,
            appSessions: prev.appSessions.map((s) =>
              s.pid === pid
                ? { ...s, volumePercent: clamped, isMuted: clamped === 0 }
                : s
            ),
          }
        : prev
    );
    invoke("set_app_audio_volume", { pid, percent: clamped }).catch(
      console.error
    );
  }, []);

  const toggleAppMute = useCallback((pid: number) => {
    invoke("toggle_app_audio_mute", { pid }).catch(console.error);
  }, []);

  return {
    volume,
    spectrum,
    setVolumePercent,
    toggleMute,
    selectOutputDevice,
    setAppVolumePercent,
    toggleAppMute,
  };
}
