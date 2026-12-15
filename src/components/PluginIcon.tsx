import React from "react";
import {
  BatteryPayload,
  MediaPayload,
  NetworkPayload,
  PluginId,
  PomodoroState,
  SysMonPayload,
  VolumePayload,
  WeatherPayload,
} from "../types/plugins";

interface PluginIconProps {
  id: PluginId;
  media: MediaPayload | null;
  volume: VolumePayload | null;
  pomodoro: PomodoroState;
  weather: WeatherPayload | null;
  sysmon: SysMonPayload | null;
  network: NetworkPayload | null;
  battery: BatteryPayload | null;
  calendarHasUpcoming: boolean;
  screenshotCount?: number;
  clipboardCount?: number;
  pendingNotesCount?: number;
}

export const PluginIcon: React.FC<PluginIconProps> = ({
  id,
  media,
  volume,
  pomodoro,
  weather,
  sysmon,
  network,
  battery,
  calendarHasUpcoming,
  screenshotCount = 0,
  clipboardCount = 0,
  pendingNotesCount = 0,
}) => {
  switch (id) {
    case "media": {
      const playing = Boolean(media?.isPlaying);
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors ${
              playing
                ? "text-emerald-500 dark:text-emerald-400"
                : "text-zinc-700 dark:text-zinc-200"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
            />
          </svg>
          {playing && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 animate-ping rounded-full bg-emerald-400" />
          )}
        </div>
      );
    }

    case "volume": {
      const muted = volume ? volume.isMuted || volume.volumePercent === 0 : false;
      const low = volume ? volume.volumePercent < 50 : false;
      return (
        <div className="relative flex items-center justify-center">
          {muted ? (
            <svg
              className="h-4 w-4 text-rose-500"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"
              />
            </svg>
          ) : low ? (
            <svg
              className="h-4 w-4 text-sky-500 dark:text-sky-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07"
              />
            </svg>
          ) : (
            <svg
              className="h-4 w-4 text-sky-500 dark:text-sky-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"
              />
            </svg>
          )}
        </div>
      );
    }

    case "calendar":
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className="h-4 w-4 text-indigo-500 dark:text-indigo-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <rect x="3" y="4" width="18" height="18" rx="3" />
            <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          {calendarHasUpcoming && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-indigo-400" />
          )}
        </div>
      );

    case "drive":
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className="h-4 w-4 text-violet-500 dark:text-violet-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
            />
          </svg>
        </div>
      );

    case "screenshot":
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className="h-4 w-4 text-cyan-600 dark:text-cyan-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
            />
            <circle cx="12" cy="13" r="4" />
          </svg>
          {screenshotCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-cyan-400" />
          )}
        </div>
      );

    case "clipboard":
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className="h-4 w-4 text-orange-500 dark:text-orange-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"
            />
            <rect x="8" y="2" width="8" height="4" rx="1" />
            <path strokeLinecap="round" d="M8 12h8M8 16h5" />
          </svg>
          {clipboardCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-orange-400" />
          )}
        </div>
      );

    case "notes":
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className="h-4 w-4 text-yellow-600 dark:text-yellow-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 11l3 3L22 4"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"
            />
          </svg>
          {pendingNotesCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-yellow-400" />
          )}
        </div>
      );

    case "network": {
      const online = network?.isConnected ?? true;
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 ${
              online ? "text-blue-500 dark:text-blue-400" : "text-rose-500"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"
            />
          </svg>
        </div>
      );
    }

    case "battery": {
      const pct = battery?.percent ?? 100;
      const charging = battery?.isCharging ?? false;
      const color = charging
        ? "text-emerald-500 dark:text-emerald-400"
        : pct <= 20
        ? "text-rose-500"
        : "text-lime-600 dark:text-lime-400";
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 ${color}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <rect x="2" y="7" width="18" height="10" rx="2" />
            <path strokeLinecap="round" d="M22 11v2" />
            {charging && (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 9.5L9.5 12h3L11 14.5"
              />
            )}
          </svg>
        </div>
      );
    }

    case "weather": {
      const cond = weather?.condition ?? "partly-cloudy";
      const isDay = weather?.isDay ?? true;
      if (cond === "clear") {
        return isDay ? (
          <svg
            className="h-4 w-4 text-amber-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="4" />
            <path
              strokeLinecap="round"
              d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
            />
          </svg>
        ) : (
          <svg
            className="h-4 w-4 text-indigo-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
            />
          </svg>
        );
      }
      if (cond === "rain" || cond === "storm") {
        return (
          <svg
            className="h-4 w-4 text-sky-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M17.5 15H9a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 20.5 9a4 4 0 0 1-3 6zM9 18l-1 3m4-3-1 3m4-3-1 3"
            />
          </svg>
        );
      }
      return (
        <svg
          className="h-4 w-4 text-amber-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17.5 19H9a5 5 0 1 1 .9-9.9A6 6 0 0 1 21 12a4.5 4.5 0 0 1-3.5 7z"
          />
        </svg>
      );
    }

    case "pomodoro":
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors ${
              pomodoro.isRunning
                ? "text-rose-500"
                : "text-rose-500/85 dark:text-rose-400"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="13" r="8" />
            <path strokeLinecap="round" d="M12 9v4l2.5 2.5M9 2h6" />
          </svg>
          {pomodoro.isRunning && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 animate-ping rounded-full bg-rose-500" />
          )}
        </div>
      );

    case "sysmon": {
      const cpu = sysmon?.cpuPercent ?? 0;
      const strokeColor =
        cpu >= 85
          ? "text-rose-500"
          : cpu >= 60
          ? "text-amber-400"
          : "text-teal-500 dark:text-teal-400";
      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 ${strokeColor}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <rect x="5" y="5" width="14" height="14" rx="2" />
            <rect x="9" y="9" width="6" height="6" rx="1" />
            <path
              strokeLinecap="round"
              d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"
            />
          </svg>
        </div>
      );
    }
  }
};
