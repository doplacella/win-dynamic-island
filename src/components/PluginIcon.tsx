import React from "react";
import {
  BatteryPayload,
  MediaPayload,
  NetworkPayload,
  PluginId,
  PomodoroState,
  SysMonPayload,
  VolumePayload,
  WeatherIconStyle,
  WeatherPayload,
} from "../types/plugins";
import { WeatherConditionGraphic } from "./WeatherConditionGraphic";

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
  isHighlighted?: boolean;
  screenshotCount?: number;
  clipboardCount?: number;
  pendingNotesCount?: number;
  whatsappUnreadCount?: number;
  dropshelfCount?: number;
  isDropTargetOver?: boolean;
  micInUse?: boolean;
  cameraInUse?: boolean;
  micMuted?: boolean;
  weatherIconStyle?: WeatherIconStyle;
  radioIsPlaying?: boolean;
  radioIsBuffering?: boolean;
}

const MONO_BASE = "text-zinc-900 dark:text-white";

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
  isHighlighted = false,
  screenshotCount = 0,
  clipboardCount = 0,
  pendingNotesCount = 0,
  whatsappUnreadCount = 0,
  dropshelfCount = 0,
  isDropTargetOver = false,
  micInUse = false,
  cameraInUse = false,
  micMuted = false,
  weatherIconStyle = "classic",
  radioIsPlaying = false,
  radioIsBuffering = false,
}) => {

  switch (id) {
    case "dashboard": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="currentColor"
              fillOpacity={isHighlighted ? "0.24" : "0.10"}
              d="M3.34 19a10 10 0 1 1 17.32 0"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m12 14 4-4"
            />
            <circle cx="12" cy="14" r="1.5" fill="currentColor" stroke="none" />
          </svg>
        </div>
      );
    }

    case "translator": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            viewBox="0 0 24 24"
          >
            <path
              fill="currentColor"
              fillOpacity={isHighlighted ? "0.22" : "0.09"}
              d="M4 19.25V4.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V17H6.25A2.25 2.25 0 0 0 4 19.25Z"
            />
            <path d="M4 19.25A2.25 2.25 0 0 0 6.25 21.5H20Q18.4 19.25 20 17" />
            <path d="M8 2.5V17" />
            <path d="M11.1 13.6 14 5.9l2.9 7.7M12 11.4h4" />
          </svg>
        </div>
      );
    }

    case "news": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            viewBox="0 0 24 24"
          >
            <path
              fill="currentColor"
              fillOpacity={isHighlighted ? "0.22" : "0.09"}
              d="M4 5.5A1.5 1.5 0 0 1 5.5 4h11A1.5 1.5 0 0 1 18 5.5V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19V5.5Z"
            />
            <path d="M18 8h1.5A1.5 1.5 0 0 1 21 9.5v8.5a2.5 2.5 0 0 1-2.5 2.5H16" />
            <path d="M7.5 8.5h7M7.5 12h7M7.5 15.5h4.5" />
          </svg>
        </div>
      );
    }

    case "spotlight": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <circle cx="11" cy="11" r="7" fill="currentColor" fillOpacity={isHighlighted ? "0.20" : "0.08"} />
            <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
          </svg>
        </div>
      );
    }

    case "quickactions": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="currentColor" fillOpacity={isHighlighted ? "0.26" : "0.10"} d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"
            />
          </svg>
        </div>
      );
    }

    case "media": {
      const mediaPlaying = Boolean(media?.isPlaying);
      const radioLive = Boolean(radioIsPlaying);
      const radioWait = Boolean(radioIsBuffering);
      const colorClass =
        mediaPlaying || radioLive || radioWait || isHighlighted
          ? "wdi-accent-icon"
          : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
            />
          </svg>
          {radioLive ? (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-rose-500 ring-1 ring-rose-500/40"
            />
          ) : radioWait ? (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400 ring-1 ring-amber-500/40"
            />
          ) : mediaPlaying ? (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 ring-1 ring-emerald-500/40"
            />
          ) : null}
        </div>
      );
    }

    case "volume": {
      const muted = volume ? volume.isMuted || volume.volumePercent === 0 : false;
      const low = volume ? volume.volumePercent < 50 : false;
      const colorClass = muted
        ? "text-rose-500"
        : isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          {muted ? (
            <svg
              className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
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
              className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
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
              className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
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

    case "meetings": {
      const anyActive = micInUse || cameraInUse;
      const colorClass = cameraInUse
        ? "text-emerald-500 dark:text-emerald-400"
        : micInUse
        ? "text-amber-500 dark:text-amber-400"
        : isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14v-4z"
            />
            <rect x="3" y="6" width="12" height="12" rx="2.5" fill="currentColor" fillOpacity={anyActive || isHighlighted ? "0.24" : "0.09"} />
          </svg>
          {cameraInUse && (
            <span
              title="Fotocamera attiva"
              className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500"
            />
          )}
          {micInUse && (
            <span
              title={micMuted ? "Microfono muto" : "Microfono attivo"}
              className={`absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full ${
                micMuted ? "bg-rose-500" : "bg-amber-500"
              }`}
            />
          )}
          {!anyActive && micMuted && (
            <span
              title="Microfono silenziato"
              className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-rose-500"
            />
          )}
        </div>
      );
    }

    case "calendar": {
      const colorClass =
        calendarHasUpcoming || isHighlighted
          ? "wdi-accent-icon"
          : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <rect x="3" y="4" width="18" height="18" rx="3" fill="currentColor" fillOpacity={calendarHasUpcoming || isHighlighted ? "0.22" : "0.08"} />
            <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          {calendarHasUpcoming && (
            <span className="wdi-accent-bg absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full" />
          )}
        </div>
      );
    }

    case "filetools": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor" fillOpacity={isHighlighted ? "0.24" : "0.10"} />
            <rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" fillOpacity={isHighlighted ? "0.24" : "0.10"} />
            <rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" fillOpacity={isHighlighted ? "0.24" : "0.10"} />
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 13v8M13 17h8" />
          </svg>
        </div>
      );
    }

    case "drive": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="currentColor" fillOpacity={isHighlighted ? "0.22" : "0.09"} d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
            />
          </svg>
        </div>
      );
    }

    case "screenshot": {
      const colorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
            />
            <circle cx="12" cy="13" r="4" fill="currentColor" fillOpacity={isHighlighted ? "0.24" : "0.10"} />
          </svg>
          {screenshotCount > 0 && isHighlighted && (
            <span className="wdi-accent-bg absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full" />
          )}
        </div>
      );
    }

    case "clipboard": {
      const hasShelfFiles = dropshelfCount > 0;
      const colorClass =
        isDropTargetOver || isHighlighted || hasShelfFiles
          ? "wdi-accent-icon"
          : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"
            />
            <rect x="8" y="2" width="8" height="4" rx="1" fill="currentColor" fillOpacity={isHighlighted || hasShelfFiles ? "0.30" : "0.12"} />
            <path strokeLinecap="round" d="M8 12h8M8 16h5" />
          </svg>
          {(hasShelfFiles || isDropTargetOver) ? (
            <span className="wdi-accent-bg absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full" />
          ) : (
            clipboardCount > 0 && isHighlighted && (
              <span className="wdi-accent-bg absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full" />
            )
          )}
        </div>
      );
    }

    case "notes": {
      const hasPending = pendingNotesCount > 0;
      const running = pomodoro.isRunning;
      const isBreak = running && pomodoro.phase !== "focus";
      const colorClass = running
        ? isBreak
          ? "text-emerald-500 dark:text-emerald-400"
          : "text-rose-500 dark:text-rose-400"
        : hasPending || isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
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
          {running ? (
            <span
              className={`absolute -top-0.5 -right-0.5 h-1.5 w-1.5 animate-pulse rounded-full ${
                isBreak ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
          ) : (
            hasPending && (
              <span className="wdi-accent-bg absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full" />
            )
          )}
        </div>
      );
    }

    case "weather": {
      const cond = weather?.condition ?? "partly-cloudy";
      const isDay = weather?.isDay ?? true;

      if (
        weatherIconStyle === "meteocons" ||
        weatherIconStyle === "filled" ||
        weatherIconStyle === "duotone"
      ) {
        return (
          <WeatherConditionGraphic
            condition={cond}
            isDay={isDay}
            style={weatherIconStyle}
            animated={false}
            className="wdi-no-stroke-scale h-5 w-5"
          />
        );
      }

      const classicColorClass = isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <WeatherConditionGraphic
          condition={cond}
          isDay={isDay}
          style={weatherIconStyle === "minimal" ? "minimal" : "classic"}
          monoInherit
          animated={false}
          className={`${
            weatherIconStyle === "minimal" ? "wdi-no-stroke-scale " : ""
          }h-5 w-5 transition-colors duration-200 ${classicColorClass}`}
        />
      );
    }

    case "whatsapp": {
      const hasUnread = whatsappUnreadCount > 0;
      const colorClass = hasUnread
        ? "text-emerald-500 dark:text-emerald-400"
        : isHighlighted
        ? "wdi-accent-icon"
        : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
            />
            <circle cx="9" cy="7" r="4" fill="currentColor" fillOpacity={hasUnread || isHighlighted ? "0.26" : "0.10"} />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
            />
          </svg>
          {hasUnread && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
          )}
        </div>
      );
    }

    case "sysmon": {
      const cpu = sysmon?.cpuPercent ?? 0;
      const offline = network ? !network.isConnected : false;
      const lowBat = Boolean(battery && battery.hasBattery && battery.percent <= 20 && !battery.isCharging);
      const charging = Boolean(battery?.isCharging);
      const colorClass =
        cpu >= 85 || offline || lowBat
          ? "text-rose-500"
          : cpu >= 60
          ? "text-amber-500 dark:text-amber-400"
          : charging
          ? "text-emerald-500 dark:text-emerald-400"
          : isHighlighted
          ? "wdi-accent-icon"
          : `${MONO_BASE} wdi-group-hover-accent`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-5 w-5 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <rect x="5" y="5" width="14" height="14" rx="2" />
            <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" fillOpacity={isHighlighted || cpu >= 60 ? "0.28" : "0.12"} />
            <path
              strokeLinecap="round"
              d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"
            />
          </svg>
          {(offline || lowBat) ? (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-rose-500" />
          ) : charging ? (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
          ) : null}
        </div>
      );
    }
  }
};
