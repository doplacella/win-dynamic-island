import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { DetectedMediaApp, MediaPayload } from "../types/plugins";

export function useSmtcMedia() {
  const [media, setMedia] = useState<MediaPayload | null>(null);
  const [detectedApps, setDetectedApps] = useState<DetectedMediaApp[]>([]);

  const refreshDetectedApps = useCallback(() => {
    invoke<DetectedMediaApp[]>("scan_media_apps")
      .then(setDetectedApps)
      .catch(console.error);
  }, []);

  useEffect(() => {
    let unlistenMedia: (() => void) | undefined;
    let unlistenApps: (() => void) | undefined;

    invoke<MediaPayload | null>("get_media_state")
      .then(setMedia)
      .catch(console.error);

    invoke<DetectedMediaApp[]>("get_detected_media_apps")
      .then(setDetectedApps)
      .catch(console.error);

    listen<MediaPayload | null>("smtc:update", (event) => {
      setMedia(event.payload);
    }).then((fn) => {
      unlistenMedia = fn;
    });

    listen<DetectedMediaApp[]>("smtc:apps", (event) => {
      setDetectedApps(event.payload);
    }).then((fn) => {
      unlistenApps = fn;
    });

    return () => {
      if (unlistenMedia) unlistenMedia();
      if (unlistenApps) unlistenApps();
    };
  }, []);

  const toggleAppAllowed = useCallback((appId: string, enabled: boolean) => {
    invoke<DetectedMediaApp[]>("set_media_app_enabled", { appId, enabled })
      .then(setDetectedApps)
      .catch(console.error);
  }, []);

  const togglePlayPause = useCallback(() => {
    invoke("media_toggle_play_pause").catch(console.error);
  }, []);

  const nextTrack = useCallback(() => {
    invoke("media_next_track").catch(console.error);
  }, []);

  const prevTrack = useCallback(() => {
    invoke("media_prev_track").catch(console.error);
  }, []);

  return {
    media,
    detectedApps,
    refreshDetectedApps,
    toggleAppAllowed,
    togglePlayPause,
    nextTrack,
    prevTrack,
  };
}
