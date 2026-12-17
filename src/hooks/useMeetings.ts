import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { MeetingsStatePayload } from "../types/plugins";

const EMPTY_MEETINGS_STATE: MeetingsStatePayload = {
  micInUse: false,
  micApps: [],
  cameraInUse: false,
  cameraApps: [],
  micAvailable: false,
  micMuted: false,
  micVolumePercent: 100,
};

export function useMeetings() {
  const [meetings, setMeetings] =
    useState<MeetingsStatePayload>(EMPTY_MEETINGS_STATE);

  const refreshMeetings = useCallback(() => {
    invoke("refresh_meetings_state").catch(console.error);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<MeetingsStatePayload>("get_meetings_state")
      .then(setMeetings)
      .catch(console.error);

    listen<MeetingsStatePayload>("meetings:update", (event) => {
      setMeetings(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const toggleMicMute = useCallback(() => {
    setMeetings((prev) => ({ ...prev, micMuted: !prev.micMuted }));
    invoke("toggle_microphone_mute").catch(console.error);
  }, []);

  const setMicVolume = useCallback((percent: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    setMeetings((prev) => ({
      ...prev,
      micVolumePercent: clamped,
      micMuted: clamped === 0,
    }));
    invoke("set_microphone_volume", { percent: clamped }).catch(console.error);
  }, []);

  const launchPlatform = useCallback(
    (platform: "zoom" | "meet" | "teams", customUrl: string | null = null) => {
      invoke("launch_meeting_platform", { platform, customUrl }).catch(
        console.error
      );
    },
    []
  );

  return {
    meetings,
    refreshMeetings,
    toggleMicMute,
    setMicVolume,
    launchPlatform,
  };
}
