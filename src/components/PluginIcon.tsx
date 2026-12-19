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
  gmailUnreadCount?: number;
  dropshelfCount?: number;
  isDropTargetOver?: boolean;
  micInUse?: boolean;
  cameraInUse?: boolean;
  micMuted?: boolean;
  weatherIconStyle?: WeatherIconStyle;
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
  gmailUnreadCount = 0,
  dropshelfCount = 0,
  isDropTargetOver = false,
  micInUse = false,
  cameraInUse = false,
  micMuted = false,
  weatherIconStyle = "classic",
}) => {

  switch (id) {
    case "spotlight": {
      const colorClass = isHighlighted
        ? "text-sky-500 dark:text-sky-400"
        : `${MONO_BASE} group-hover:text-sky-500 dark:group-hover:text-sky-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
        ? "text-amber-500 dark:text-amber-400"
        : `${MONO_BASE} group-hover:text-amber-500 dark:group-hover:text-amber-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
      const playing = Boolean(media?.isPlaying);
      const colorClass =
        playing || isHighlighted
          ? "text-emerald-500 dark:text-emerald-400"
          : `${MONO_BASE} group-hover:text-emerald-500 dark:group-hover:text-emerald-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
          {playing && (
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 ring-1 ring-emerald-500/40" />
          )}
        </div>
      );
    }

    case "volume": {
      const muted = volume ? volume.isMuted || volume.volumePercent === 0 : false;
      const low = volume ? volume.volumePercent < 50 : false;
      const colorClass = muted
        ? "text-rose-500"
        : isHighlighted
        ? "text-sky-500 dark:text-sky-400"
        : `${MONO_BASE} group-hover:text-sky-500 dark:group-hover:text-sky-400`;

      return (
        <div className="relative flex items-center justify-center">
          {muted ? (
            <svg
              className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
              className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
              className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
        ? "text-violet-500 dark:text-violet-400"
        : `${MONO_BASE} group-hover:text-violet-500 dark:group-hover:text-violet-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
      const hasUnreadMail = gmailUnreadCount > 0;
      const colorClass =
        calendarHasUpcoming || isHighlighted
          ? "text-indigo-500 dark:text-indigo-400"
          : `${MONO_BASE} group-hover:text-indigo-500 dark:group-hover:text-indigo-400`;
      const mailBadgeLabel =
        gmailUnreadCount > 99 ? "99+" : gmailUnreadCount > 9 ? "9+" : String(gmailUnreadCount);

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
          >
            <rect x="3" y="4" width="18" height="18" rx="3" fill="currentColor" fillOpacity={calendarHasUpcoming || isHighlighted ? "0.22" : "0.08"} />
            <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          {hasUnreadMail ? (
            <span
              title={`${gmailUnreadCount} email non lette in Gmail`}
              className="absolute -top-1.5 -right-2 flex h-[13px] min-w-[13px] items-center justify-center rounded-full bg-rose-500 px-[2.5px] text-[7px] font-extrabold leading-none text-white ring-1 ring-white/85 dark:ring-zinc-900"
            >
              {mailBadgeLabel}
            </span>
          ) : (
            calendarHasUpcoming && (
              <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-indigo-400" />
            )
          )}
          {hasUnreadMail && calendarHasUpcoming && (
            <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-indigo-400 ring-1 ring-white/70 dark:ring-zinc-900" />
          )}
        </div>
      );
    }

    case "filetools": {
      const colorClass = isHighlighted
        ? "text-sky-500 dark:text-sky-400"
        : `${MONO_BASE} group-hover:text-sky-500 dark:group-hover:text-sky-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
        ? "text-violet-500 dark:text-violet-400"
        : `${MONO_BASE} group-hover:text-violet-500 dark:group-hover:text-violet-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
        ? "text-cyan-600 dark:text-cyan-400"
        : `${MONO_BASE} group-hover:text-cyan-600 dark:group-hover:text-cyan-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-cyan-400" />
          )}
        </div>
      );
    }

    case "clipboard": {
      const hasShelfFiles = dropshelfCount > 0;
      const colorClass = isDropTargetOver
        ? "text-cyan-500 dark:text-cyan-400"
        : isHighlighted
        ? "text-orange-500 dark:text-orange-400"
        : hasShelfFiles
        ? "text-cyan-500 dark:text-cyan-400"
        : `${MONO_BASE} group-hover:text-orange-500 dark:group-hover:text-orange-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-cyan-400" />
          ) : (
            clipboardCount > 0 && isHighlighted && (
              <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-orange-400" />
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
        ? "text-yellow-600 dark:text-yellow-400"
        : `${MONO_BASE} group-hover:text-yellow-600 dark:group-hover:text-yellow-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
              <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-yellow-400" />
            )
          )}
        </div>
      );
    }

    case "weather": {
      const cond = weather?.condition ?? "partly-cloudy";
      const isDay = weather?.isDay ?? true;

      if (weatherIconStyle === "meteocons") {
        return (
          <WeatherConditionGraphic
            condition={cond}
            isDay={isDay}
            style="meteocons"
            className="wdi-no-stroke-scale h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-105"
          />
        );
      }

      const classicColorClass =
        cond === "clear" && !isDay
          ? isHighlighted
            ? "text-indigo-500 dark:text-indigo-300"
            : `${MONO_BASE} group-hover:text-indigo-500 dark:group-hover:text-indigo-300`
          : cond === "rain" || cond === "storm"
          ? isHighlighted
            ? "text-sky-500 dark:text-sky-400"
            : `${MONO_BASE} group-hover:text-sky-500 dark:group-hover:text-sky-400`
          : isHighlighted
          ? "text-amber-500 dark:text-amber-400"
          : `${MONO_BASE} group-hover:text-amber-500 dark:group-hover:text-amber-400`;

      return (
        <WeatherConditionGraphic
          condition={cond}
          isDay={isDay}
          style="classic"
          monoInherit
          className={`h-4 w-4 transition-colors duration-200 ${classicColorClass}`}
        />
      );
    }

    case "whatsapp": {
      const hasUnread = whatsappUnreadCount > 0;
      const colorClass = hasUnread
        ? "text-emerald-500 dark:text-emerald-400"
        : isHighlighted
        ? "text-sky-500 dark:text-sky-400"
        : `${MONO_BASE} group-hover:text-sky-500 dark:group-hover:text-sky-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
          ? "text-teal-500 dark:text-teal-400"
          : `${MONO_BASE} group-hover:text-teal-500 dark:group-hover:text-teal-400`;

      return (
        <div className="relative flex items-center justify-center">
          <svg
            className={`h-4 w-4 transition-colors duration-200 ${colorClass}`}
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
