import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { MediaPayload } from "../types/plugins";

export function useSmtcMedia() {
  const [media, setMedia] = useState<MediaPayload | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<MediaPayload | null>("get_media_state")
      .then(setMedia)
      .catch(console.error);

    listen<MediaPayload | null>("smtc:update", (event) => {
      setMedia(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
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

  return { media, togglePlayPause, nextTrack, prevTrack };
}
