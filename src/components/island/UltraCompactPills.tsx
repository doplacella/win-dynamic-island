import React, { useCallback, useState } from "react";
import type {
  AppearancePreferences,
  PomodoroState,
  WeatherPreferences,
} from "../../types/plugins";
import { WeatherConditionGraphic } from "../WeatherConditionGraphic";
import { useSmtcMedia } from "../../hooks/useSmtcMedia";
import { useWeather } from "../../hooks/useWeather";
import { useMeetings } from "../../hooks/useMeetings";
import { useWhatsApp } from "../../hooks/useWhatsApp";
import { useGoogleWorkspace } from "../../hooks/useGoogleWorkspace";
import { useBattery } from "../../hooks/useBattery";
import { useCoverAccent, useIsDarkSurface } from "../../hooks/useCoverAccent";
import type { UltraSlotRefFn } from "./constants";

const COMPACT_WAVEFORM_BARS: { hClass: string; delay: number }[] = [
  { hClass: "h-1.5", delay: 0 },
  { hClass: "h-2", delay: 0.14 },
  { hClass: "h-2.5", delay: 0.28 },
  { hClass: "h-2", delay: 0.42 },
  { hClass: "h-1.5", delay: 0.2 },
];

// Sotto-pillole modulari in modalità Ultra-compatta: ogni hook si attiva SOLO se la relativa pillola è abilitata
export const UltraPrivacyPill: React.FC<{
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToMeetings: () => void;
}> = ({ slotRef, slotStyle, onWakeToMeetings }) => {
  const { meetings, toggleMicMute } = useMeetings();
  if (!meetings.micInUse && !meetings.cameraInUse) return null;

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (e.shiftKey) {
          toggleMicMute();
          return;
        }
        onWakeToMeetings();
      }}
      title={`${
        meetings.cameraInUse
          ? `Fotocamera attiva (${meetings.cameraApps.join(", ")}) · `
          : ""
      }${
        meetings.micInUse
          ? `Microfono ${meetings.micMuted ? "muto" : "attivo"} (${meetings.micApps.join(", ")})`
          : ""
      } · Clicca per aprire Riunioni & Privacy (Shift+Clic per mute)`}
      className="mx-[3px] flex h-4.5 shrink-0 items-center gap-1 rounded-full bg-black/8 px-1.5 transition hover:bg-black/15 dark:bg-white/10 dark:hover:bg-white/20 cursor-pointer"
    >
      {meetings.micInUse && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            meetings.micMuted ? "bg-rose-500" : "animate-pulse bg-amber-500"
          }`}
        />
      )}
      {meetings.cameraInUse && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
      )}
    </button>
  );
};

export const UltraMediaPill: React.FC<{
  radioName: string | null;
  radioPlaying: boolean;
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToMedia: () => void;
}> = ({ radioName, radioPlaying, slotRef, slotStyle, onWakeToMedia }) => {
  const { media } = useSmtcMedia({
    positionTickMs: 0,
    skipApps: true,
  });
  const [btnNode, setBtnNode] = useState<HTMLButtonElement | null>(null);
  const isDarkSurface = useIsDarkSurface(btnNode);
  const coverAccentPair = useCoverAccent(
    radioPlaying ? null : media?.thumbnail
  );
  const smtcBarColor = coverAccentPair
    ? isDarkSurface
      ? coverAccentPair.dark
      : coverAccentPair.light
    : "#10b981";
  const setCombinedRef = useCallback(
    (el: HTMLButtonElement | null) => {
      setBtnNode(el);
      if (typeof slotRef === "function") {
        slotRef(el);
      }
    },
    [slotRef]
  );

  if (radioPlaying && radioName) {
    return (
      <button
        ref={setCombinedRef}
        style={slotStyle}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onWakeToMedia();
        }}
        title={`${radioName} · In diretta · Clicca per aprire Media Player`}
        className="mx-[3px] flex h-4.5 max-w-36 shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-1.5 text-[10px] text-rose-700 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
        <span className="min-w-0 truncate font-semibold leading-none">
          {radioName}
        </span>
        <span
          aria-hidden="true"
          className="flex h-2.5 shrink-0 items-end gap-[1.5px]"
        >
          {COMPACT_WAVEFORM_BARS.map((bar, idx) => (
            <span
              key={idx}
              style={{
                animationDelay: `${bar.delay}s`,
                backgroundColor: "#f43f5e",
              }}
              className={`wdi-eq-active ${bar.hClass} w-[1.5px] rounded-full`}
            />
          ))}
        </span>
      </button>
    );
  }

  if (!media || !media.isPlaying) return null;
  const normMediaTitle = media.title.trim().toLowerCase();
  const normMediaArtist = media.artist.trim().toLowerCase();
  if (
    (normMediaTitle === "lembo" || normMediaTitle === "dynamic island") &&
    (!normMediaArtist ||
      normMediaArtist === "lembo" ||
      normMediaArtist.includes("win dynamic island"))
  ) {
    return null;
  }

  return (
    <button
      ref={setCombinedRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToMedia();
      }}
      title={`${media.title}${media.artist ? ` · ${media.artist}` : ""} · Clicca per aprire Media Player`}
      className="mx-[3px] flex h-4.5 max-w-34 shrink-0 items-center gap-1 rounded-full bg-black/6 px-1.5 text-[10px] transition hover:bg-black/12 dark:bg-white/9 dark:hover:bg-white/15 cursor-pointer"
    >
      {media.thumbnail ? (
        <img
          src={media.thumbnail}
          alt=""
          className="h-3 w-3 shrink-0 rounded-sm object-cover ring-1 ring-black/10 dark:ring-white/15"
        />
      ) : (
        <span
          style={{ backgroundColor: smtcBarColor }}
          className="h-1.5 w-1.5 shrink-0 rounded-full"
        />
      )}
      <span className="min-w-0 truncate font-semibold leading-none">
        {media.title}
      </span>
      <span
        aria-hidden="true"
        className="flex h-2.5 shrink-0 items-end gap-[1.5px]"
      >
        {COMPACT_WAVEFORM_BARS.map((bar, idx) => (
          <span
            key={idx}
            style={{
              animationDelay: `${bar.delay}s`,
              backgroundColor: smtcBarColor,
            }}
            className={`wdi-eq-active ${bar.hClass} w-[1.5px] rounded-full`}
          />
        ))}
      </span>
    </button>
  );
};

export const UltraPomodoroPill: React.FC<{
  pomodoro: PomodoroState;
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToPomodoro: () => void;
}> = ({ pomodoro, slotRef, slotStyle, onWakeToPomodoro }) => {
  if (!pomodoro.isRunning) return null;

  const ratio =
    pomodoro.totalSeconds > 0
      ? Math.max(0, Math.min(1, pomodoro.secondsLeft / pomodoro.totalSeconds))
      : 0;
  const ringR = 4.5;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - ratio);

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToPomodoro();
      }}
      title="Timer Pomodoro attivo · Clicca per aprire"
      className="mx-[3px] flex h-4.5 shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-1.5 text-[10px] font-bold tabular-nums text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
    >
      <svg className="h-3 w-3 -rotate-90 shrink-0" viewBox="0 0 12 12">
        <circle
          cx="6"
          cy="6"
          r={ringR}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1.8"
        />
        <circle
          cx="6"
          cy="6"
          r={ringR}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray={ringC}
          strokeDashoffset={ringOffset}
        />
      </svg>
      <span className="leading-none">
        {String(Math.floor(pomodoro.secondsLeft / 60)).padStart(2, "0")}:
        {String(pomodoro.secondsLeft % 60).padStart(2, "0")}
      </span>
    </button>
  );
};

export const UltraWeatherPill: React.FC<{
  weatherPrefs: WeatherPreferences;
  weatherIconStyle: AppearancePreferences["weatherIconStyle"];
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToWeather: () => void;
}> = ({ weatherPrefs, weatherIconStyle, slotRef, slotStyle, onWakeToWeather }) => {
  const { weather } = useWeather(weatherPrefs.city);
  if (!weather) return null;

  const tempVal = Math.round(
    weatherPrefs.unit === "F" ? (weather.tempC * 9) / 5 + 32 : weather.tempC
  );

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToWeather();
      }}
      title={`${weather.city}: ${weather.conditionLabel} · Clicca per aprire Meteo`}
      className="mx-[3px] flex h-4.5 shrink-0 items-center gap-1 rounded-full bg-black/6 px-1.5 text-[10px] font-bold tabular-nums transition hover:bg-black/12 dark:bg-white/9 dark:hover:bg-white/15 cursor-pointer"
    >
      <WeatherConditionGraphic
        condition={weather.condition}
        isDay={weather.isDay}
        style={weatherIconStyle}
        animated={false}
        className="h-3 w-3 shrink-0"
      />
      <span className="leading-none">{tempVal}°</span>
    </button>
  );
};

export const UltraGooglePills: React.FC<{
  showUnreadMail: boolean;
  showCalendarEvent: boolean;
  mailSlotRef?: UltraSlotRefFn;
  mailSlotStyle?: React.CSSProperties;
  calendarSlotRef?: UltraSlotRefFn;
  calendarSlotStyle?: React.CSSProperties;
  onWakeToCalendar: () => void;
}> = ({
  showUnreadMail,
  showCalendarEvent,
  mailSlotRef,
  mailSlotStyle,
  calendarSlotRef,
  calendarSlotStyle,
  onWakeToCalendar,
}) => {
  const { google, openUrl } = useGoogleWorkspace();
  if (!google.authenticated) return null;

  const unreadCount = google.unreadMailCount ?? 0;
  const d = new Date();
  const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
  const nextEvent = showCalendarEvent
    ? google.events.find((e) => !e.isPast && e.dateIso === todayIso) ?? null
    : null;

  const renderMail = showUnreadMail && google.hasGmailAccess && unreadCount > 0;
  if (!renderMail && !nextEvent) return null;

  return (
    <>
      {renderMail && (
        <button
          ref={mailSlotRef}
          style={mailSlotStyle}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openUrl("https://mail.google.com");
          }}
          title={`${unreadCount} email non lette in Gmail · Clicca per aprire la casella`}
          className="mx-[3px] flex h-4.5 shrink-0 items-center gap-1 rounded-full bg-black/8 px-1.5 text-[10px] font-bold tabular-nums text-zinc-900 transition hover:bg-black/14 dark:bg-white/12 dark:text-zinc-100 dark:hover:bg-white/18 cursor-pointer"
        >
          <svg
            className="h-2.5 w-2.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            viewBox="0 0 24 24"
          >
            <rect x="2" y="4" width="20" height="16" rx="2" />
            <path strokeLinecap="round" strokeLinejoin="round" d="m22 7-10 6L2 7" />
          </svg>
          <span className="leading-none">{unreadCount > 99 ? "99+" : unreadCount}</span>
        </button>
      )}
      {nextEvent && (
        <button
          ref={calendarSlotRef}
          style={calendarSlotStyle}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onWakeToCalendar();
          }}
          title={`${nextEvent.title} (${nextEvent.timeRange}) · Clicca per aprire Calendar`}
          className="wdi-accent-chip wdi-accent-chip-hover mx-[3px] flex h-4.5 max-w-35 shrink-0 items-center gap-1 rounded-full px-1.5 text-[10px] font-bold transition cursor-pointer"
        >
          <svg
            className="h-2.5 w-2.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            viewBox="0 0 24 24"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span className="truncate leading-none">
            {nextEvent.isAllDay ? nextEvent.title : `${nextEvent.timeRange.split(" - ")[0]} ${nextEvent.title}`}
          </span>
        </button>
      )}
    </>
  );
};

export const UltraWhatsAppPill: React.FC<{
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToWhatsApp: () => void;
}> = ({ slotRef, slotStyle, onWakeToWhatsApp }) => {
  const { whatsapp } = useWhatsApp();
  if (whatsapp.unreadCount <= 0) return null;

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToWhatsApp();
      }}
      title={`${whatsapp.unreadCount} messaggi WhatsApp non letti · Clicca per aprire`}
      className="mx-[3px] flex h-4.5 shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 text-[10px] font-bold tabular-nums text-emerald-800 transition hover:bg-emerald-500/30 dark:text-emerald-200 cursor-pointer"
    >
      <svg
        className="h-2.5 w-2.5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
        />
      </svg>
      <span className="leading-none">{whatsapp.unreadCount}</span>
    </button>
  );
};

export const UltraBatteryPill: React.FC<{
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToBattery: () => void;
}> = ({ slotRef, slotStyle, onWakeToBattery }) => {
  const { battery } = useBattery();
  if (!battery || !battery.hasBattery) return null;

  const isLow = battery.percent <= 20 && !battery.isCharging;
  const toneClass = battery.isCharging
    ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200"
    : isLow
    ? "bg-rose-500/25 text-rose-800 dark:text-rose-200"
    : "wdi-accent-chip";

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToBattery();
      }}
      title={`Batteria ${battery.percent}%${battery.isCharging ? " (In carica)" : ""} · Clicca per aprire Batteria`}
      className={`mx-[3px] flex h-4.5 shrink-0 items-center gap-1 rounded-full px-1.5 text-[10px] font-bold tabular-nums transition hover:opacity-85 cursor-pointer ${toneClass}`}
    >
      <svg
        className="h-2.5 w-3 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
      >
        <rect x="2" y="7" width="18" height="10" rx="2" />
        <path strokeLinecap="round" d="M22 10v4" />
      </svg>
      <span className="leading-none">
        {battery.percent}%{battery.isCharging ? "⚡" : ""}
      </span>
    </button>
  );
};
