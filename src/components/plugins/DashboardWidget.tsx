import React, { useEffect, useMemo, useState } from "react";
import type {
  DashboardPreferences,
  DashboardProfile,
  GoogleWorkspacePayload,
  MeetingsStatePayload,
  NotesStatePayload,
  PluginId,
  PomodoroPhase,
  PomodoroState,
  QuickActionsPayload,
  WeatherIconStyle,
  WeatherPayload,
  WeatherPreferences,
  WhatsAppStatePayload,
} from "../../types/plugins";
import {
  computeDayProgress,
  formatPomodoroClock,
  getLauncherShortcuts,
  normalizeDashboardPrefs,
  pickDashboardMeetings,
  pickDashboardMessages,
  pickDashboardTodos,
} from "../../utils/dashboardCore";
import { WeatherConditionGraphic } from "../WeatherConditionGraphic";
import { SidebarStaticPluginIcon } from "../settings/shared";

const PHASE_ORDER: PomodoroPhase[] = ["focus", "shortBreak", "longBreak"];
const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: "FOCUS",
  shortBreak: "PAUSA",
  longBreak: "LUNGA",
};

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTemp(tempC: number, unit: "C" | "F"): number {
  return unit === "F" ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
}

function formatShortDateHeader(d: Date): string {
  const raw = new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export interface DashboardExpandedCardProps {
  prefs: DashboardPreferences;
  onUpdatePrefs: (patch: Partial<DashboardPreferences>) => void;
  google: GoogleWorkspacePayload;
  notes: NotesStatePayload;
  weather: WeatherPayload | null;
  weatherPrefs: WeatherPreferences;
  weatherIconStyle?: WeatherIconStyle;
  whatsapp: WhatsAppStatePayload;
  meetings: MeetingsStatePayload;
  quickActions: QuickActionsPayload;
  pomodoro: PomodoroState;
  onOpenPlugin: (pluginId: PluginId) => void;
  onLaunchCustomTarget?: (targetPath: string) => void;
  onOpenUrl: (url: string | null) => void;
  onOpenSettings: (section?: string) => void;
  onToggleNoteDone: (id: string) => void;
  onMarkMessageRead: (id: string) => void;
  onOpenWhatsApp: (msgId?: string | null) => void;
  onToggleMicMute: () => void;
  onToggleWifi: () => void;
  onToggleBluetooth: () => void;
  onRunSystemAction: (action: string) => void;
  onPomodoroToggleRunning: () => void;
  onPomodoroReset: () => void;
  onPomodoroSwitchPhase: (phase: PomodoroPhase) => void;
  onRefreshWeather: () => void;
}

export const DashboardExpandedCard: React.FC<DashboardExpandedCardProps> = ({
  prefs,
  onUpdatePrefs,
  google,
  notes,
  weather,
  weatherPrefs,
  weatherIconStyle = "classic",
  whatsapp,
  meetings,
  quickActions,
  pomodoro,
  onOpenPlugin,
  onLaunchCustomTarget,
  onOpenUrl,
  onOpenSettings,
  onToggleNoteDone,
  onMarkMessageRead,
  onOpenWhatsApp,
  onToggleMicMute,
  onToggleWifi,
  onToggleBluetooth,
  onRunSystemAction,
  onPomodoroToggleRunning,
  onPomodoroReset,
  onPomodoroSwitchPhase,
  onRefreshWeather,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [launcherMode, setLauncherMode] = useState<"widgets" | "apps">("widgets");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const safePrefs = useMemo(
    () =>
      normalizeDashboardPrefs(prefs, {
        activeProfile: "work",
        workStartHour: 9,
        workEndHour: 18,
        personalStartHour: 8,
        personalEndHour: 23,
      }),
    [prefs]
  );

  const profile: DashboardProfile = safePrefs.activeProfile;
  const startHour =
    profile === "work" ? safePrefs.workStartHour : safePrefs.personalStartHour;
  const endHour =
    profile === "work" ? safePrefs.workEndHour : safePrefs.personalEndHour;

  const todayIso = toLocalIsoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const dayProgress = useMemo(
    () => computeDayProgress(nowMinutes, startHour, endHour),
    [nowMinutes, startHour, endHour]
  );

  const upcomingMeetings = useMemo(
    () => pickDashboardMeetings(google.events, todayIso, 2),
    [google.events, todayIso]
  );

  const topTodos = useMemo(
    () => pickDashboardTodos(notes.items, profile, 2),
    [notes.items, profile]
  );

  const recentMessages = useMemo(
    () => pickDashboardMessages(whatsapp.items, 2),
    [whatsapp.items]
  );

  const launcherItems = useMemo(
    () => getLauncherShortcuts(profile),
    [profile]
  );
  const customLauncherItems = safePrefs.customLauncherItems ?? [];

  const timeString = useMemo(
    () =>
      new Intl.DateTimeFormat("it-IT", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(now),
    [now]
  );

  const stepPhase = (delta: -1 | 1) => {
    const idx = PHASE_ORDER.indexOf(pomodoro.phase);
    const nextIdx = (idx + delta + PHASE_ORDER.length) % PHASE_ORDER.length;
    onPomodoroSwitchPhase(PHASE_ORDER[nextIdx]);
  };

  const pomodoroPct =
    pomodoro.totalSeconds > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((pomodoro.totalSeconds - pomodoro.secondsLeft) /
              pomodoro.totalSeconds) *
              100
          )
        )
      : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="wdi-accent-card flex flex-col rounded-2xl border p-3"
    >
      {/* Header compatto: Dashboard + profilo Work/Personal a sinistra, meteo/ora/azioni a destra */}
      <div className="mb-2.5 flex items-center justify-between gap-2 border-b wdi-accent-divider pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-[12.5px] font-extrabold tracking-tight text-zinc-950 dark:text-white">
            Dashboard
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdatePrefs({
                activeProfile: profile === "work" ? "personal" : "work",
              })
            }
            title="Cambia profilo contesto (Lavoro / Personale)"
            className="flex shrink-0 items-center gap-1 rounded-full bg-black/6 px-2 py-0.5 text-[9.5px] font-bold transition hover:bg-black/10 dark:bg-white/9 dark:hover:bg-white/15 cursor-pointer"
          >
            <span
              style={{
                backgroundColor:
                  profile === "work" ? "var(--wdi-accent)" : "#10b981",
              }}
              className="h-1.5 w-1.5 rounded-full"
            />
            <span>{profile === "work" ? "Lavoro" : "Personale"}</span>
            <span className="opacity-50">›</span>
          </button>
          <span className="truncate text-[9.5px] font-medium tabular-nums opacity-55">
            {formatShortDateHeader(now)} · {timeString}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {weather && (
            <button
              type="button"
              onClick={() => onOpenPlugin("weather")}
              title={`Apri Meteo Locale (${weather.city})`}
              className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums transition wdi-accent-row-hover cursor-pointer"
            >
              <WeatherConditionGraphic
                condition={weather.condition}
                isDay={weather.isDay}
                style={weatherIconStyle}
                animated={false}
                className="h-4 w-4 shrink-0"
              />
              <span>{formatTemp(weather.tempC, weatherPrefs.unit)}°</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenPlugin("spotlight")}
            title="Apri Ricerca Spotlight"
            aria-label="Apri Ricerca Spotlight"
            className="flex h-6 w-6 items-center justify-center rounded-full opacity-70 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => onOpenSettings("dashboard")}
            title="Configura Dashboard"
            aria-label="Configura Dashboard"
            className="flex h-6 w-6 items-center justify-center rounded-full opacity-70 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="3" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* BENTO GRID 3×2 borderless (solo linee divisorie hairline) */}
      <div className="grid grid-cols-3">
        {/* RIGA 1, COL 1: PROSSIME RIUNIONI */}
        <div className="flex min-w-0 flex-col justify-between border-r wdi-accent-divider pr-3 pb-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
              Riunioni
            </span>
            <button
              type="button"
              onClick={() => onOpenPlugin("calendar")}
              className="wdi-accent-text text-[8.5px] font-bold hover:underline cursor-pointer"
            >
              Agenda ›
            </button>
          </div>
          {!google.authenticated ? (
            <button
              type="button"
              onClick={() => onOpenPlugin("calendar")}
              className="my-auto rounded-lg bg-black/4 px-2 py-2 text-left text-[9.5px] opacity-70 transition hover:opacity-100 dark:bg-white/5 cursor-pointer"
            >
              Collega Google Calendar per vedere i prossimi impegni.
            </button>
          ) : upcomingMeetings.length === 0 ? (
            <div className="my-auto text-[9.5px] opacity-55">
              Nessun impegno in arrivo.
            </div>
          ) : (
            <div className="space-y-1.5">
              {upcomingMeetings.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => onOpenUrl(ev.meetLink || ev.htmlLink)}
                  className="group flex min-w-0 items-center justify-between gap-1.5 rounded-lg px-1 py-0.5 transition wdi-accent-row-hover cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      style={{
                        backgroundColor: ev.calendarColor || "var(--wdi-accent)",
                      }}
                      className="w-[2.5px] shrink-0 self-stretch rounded-full"
                    />
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-[10px] font-semibold wdi-group-hover-accent-text">
                        {ev.title}
                      </div>
                      <div className="truncate text-[8.5px] tabular-nums opacity-60">
                        {ev.isAllDay ? "Tutto il giorno" : ev.timeRange}
                      </div>
                    </div>
                  </div>
                  {ev.meetLink && (
                    <span className="shrink-0 rounded bg-emerald-500/20 px-1 py-0.2 text-[7.5px] font-bold text-emerald-700 dark:text-emerald-300">
                      Meet
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGA 1, COL 2: TO-DO RAPIDI */}
        <div className="flex min-w-0 flex-col justify-between border-r wdi-accent-divider px-3 pb-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
              To-Do
            </span>
            <button
              type="button"
              onClick={() => onOpenPlugin("notes")}
              className="wdi-accent-text text-[8.5px] font-bold hover:underline cursor-pointer"
            >
              Note ›
            </button>
          </div>
          {topTodos.length === 0 ? (
            <div className="my-auto text-[9.5px] opacity-55">
              Nessun To-Do aperto.
            </div>
          ) : (
            <div className="space-y-1.5">
              {topTodos.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleNoteDone(item.id)}
                  title="Segna come completato"
                  className="group flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-1 py-0.5 text-left transition wdi-accent-row-hover cursor-pointer"
                >
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-[10px] font-semibold">
                      {item.pinned ? "★ " : ""}
                      {item.text}
                    </div>
                    <div className="mt-0.5 truncate text-[8px] opacity-55">
                      {item.tag && item.tag !== "none"
                        ? item.tag.charAt(0).toUpperCase() + item.tag.slice(1)
                        : item.timeLabel}
                    </div>
                  </div>
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-zinc-400/70 transition group-hover:border-sky-500 group-hover:bg-sky-500/15 dark:border-white/35" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* RIGA 1, COL 3: METEO COMPATTO + DAY PROGRESS */}
        <div className="flex min-w-0 flex-col justify-between pl-3 pb-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenPlugin("weather")}
              className="flex min-w-0 items-center gap-1.5 text-left transition hover:opacity-90 cursor-pointer"
            >
              {weather ? (
                <WeatherConditionGraphic
                  condition={weather.condition}
                  isDay={weather.isDay}
                  style={weatherIconStyle}
                  animated={false}
                  className="h-6 w-6 shrink-0"
                />
              ) : (
                <span className="text-sm opacity-50">•</span>
              )}
              <div className="min-w-0 leading-tight">
                <div className="flex items-baseline gap-1">
                  <span className="text-[14px] font-extrabold tabular-nums">
                    {weather ? `${formatTemp(weather.tempC, weatherPrefs.unit)}°` : "--°"}
                  </span>
                  <span className="truncate text-[8.5px] opacity-65">
                    {weather?.city ?? "Meteo"}
                  </span>
                </div>
                <div className="truncate text-[8px] opacity-55">
                  {weather ? weather.conditionLabel : "Caricamento..."}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onRefreshWeather}
              title="Aggiorna meteo"
              aria-label="Aggiorna meteo"
              className="shrink-0 rounded-full p-1 opacity-55 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <svg
                className="h-3 w-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
                />
              </svg>
            </button>
          </div>

          <div className="mt-2">
            <div className="flex items-center justify-between text-[8px] font-semibold">
              <span className="uppercase tracking-wider opacity-60">
                Day Progress
              </span>
              <span className="tabular-nums opacity-60">
                {dayProgress.rangeLabel}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-1">
              <span className="truncate text-[11px] font-extrabold tabular-nums">
                {dayProgress.remainingLabel}
              </span>
              <span className="shrink-0 text-[8.5px] font-bold tabular-nums opacity-65">
                {dayProgress.percent}%
              </span>
            </div>
            <div className="mt-1 h-[3.5px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/14">
              <div
                style={{
                  width: `${dayProgress.percent}%`,
                  backgroundColor:
                    profile === "work" ? "var(--wdi-accent)" : "#10b981",
                }}
                className="h-full rounded-full transition-all duration-500"
              />
            </div>
            <div className="mt-1 truncate text-[8px] opacity-55">
              {dayProgress.hint}
            </div>
          </div>
        </div>
      </div>

      {/* Divisorio orizzontale centrale bento */}
      <div className="grid grid-cols-3 border-t wdi-accent-divider">
        {/* RIGA 2, COL 1: MESSAGGI RECENTI */}
        <div className="flex min-w-0 flex-col justify-between border-r wdi-accent-divider pr-3 pt-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
              Messaggi
              {whatsapp.unreadCount > 0 ? ` (${whatsapp.unreadCount})` : ""}
            </span>
            <button
              type="button"
              onClick={() => onOpenPlugin("whatsapp")}
              className="wdi-accent-text text-[8.5px] font-bold hover:underline cursor-pointer"
            >
              Contatti ›
            </button>
          </div>
          {recentMessages.length === 0 ? (
            <div className="my-auto text-[9.5px] opacity-55">
              Nessun messaggio recente.
            </div>
          ) : (
            <div className="space-y-1.5">
              {recentMessages.map((msg) => (
                <div
                  key={msg.id}
                  onClick={() => onOpenWhatsApp(msg.id)}
                  className="group flex min-w-0 items-start justify-between gap-1.5 rounded-lg px-1 py-0.5 transition wdi-accent-row-hover cursor-pointer"
                >
                  <div className="min-w-0 leading-tight">
                    <div className="flex items-center gap-1">
                      {msg.unread && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      )}
                      <span className="truncate text-[10px] font-semibold">
                        {msg.sender}
                      </span>
                      <span className="shrink-0 text-[7.5px] opacity-50">
                        {msg.timeLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[8.5px] opacity-65">
                      {msg.message}
                    </div>
                  </div>
                  {msg.unread && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkMessageRead(msg.id);
                      }}
                      title="Segna come letto"
                      className="shrink-0 rounded px-1 text-[9.5px] opacity-40 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/15 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGA 2, COL 2: LAUNCHER CONTESTUALE + 4 TOGGLE RAPIDI */}
        <div className="flex min-w-0 flex-col justify-between border-r wdi-accent-divider px-3 pt-2.5">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-1">
              <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
                Launcher
              </span>
              <div className="flex items-center gap-0.5 rounded-md bg-black/5 p-0.5 text-[7px] font-bold dark:bg-white/10">
                <button
                  type="button"
                  onClick={() => setLauncherMode("widgets")}
                  className={`rounded px-1 py-0.2 transition cursor-pointer ${
                    launcherMode === "widgets" ? "wdi-accent-solid" : "opacity-65 hover:opacity-100"
                  }`}
                >
                  Widget
                </button>
                <button
                  type="button"
                  onClick={() => setLauncherMode("apps")}
                  className={`rounded px-1 py-0.2 transition cursor-pointer ${
                    launcherMode === "apps" ? "wdi-accent-solid" : "opacity-65 hover:opacity-100"
                  }`}
                >
                  App
                </button>
              </div>
            </div>
            {launcherMode === "widgets" ? (
              <div className="grid grid-cols-5 gap-1.5">
                {launcherItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenPlugin(item.id)}
                    title={`Apri ${item.label}`}
                    className="group flex flex-col items-center gap-0.5 cursor-pointer"
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-[9px] transition group-hover:scale-105 ${item.accentBg}`}
                    >
                      <SidebarStaticPluginIcon
                        id={item.id}
                        className="h-3.5 w-3.5"
                      />
                    </span>
                    <span className="max-w-full truncate text-[7.5px] font-semibold opacity-65 group-hover:opacity-100">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            ) : customLauncherItems.length === 0 ? (
              <div className="flex h-10.5 items-center justify-between gap-2 rounded-lg border border-dashed wdi-accent-dashed px-2 text-[8.5px]">
                <span className="opacity-65">Nessuna app esterna</span>
                <button
                  type="button"
                  onClick={() => onOpenSettings("dashboard")}
                  className="shrink-0 font-bold wdi-accent-text hover:underline cursor-pointer"
                >
                  Configura →
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">
                {customLauncherItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      item.kind === "url"
                        ? onOpenUrl(item.path)
                        : onLaunchCustomTarget?.(item.path)
                    }
                    title={`${item.label} · ${item.path}`}
                    className="group flex flex-col items-center gap-0.5 cursor-pointer"
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-[9px] text-[9px] font-extrabold uppercase transition group-hover:scale-105 ${
                        item.kind === "folder"
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                          : item.kind === "url"
                          ? "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                          : "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300"
                      }`}
                    >
                      {item.label.slice(0, 2)}
                    </span>
                    <span className="max-w-full truncate text-[7.5px] font-semibold opacity-65 group-hover:opacity-100">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between border-t wdi-accent-divider pt-1.5">
            <button
              type="button"
              onClick={() => onRunSystemAction("settings_focus")}
              title="Apri impostazioni Non disturbare (Windows)"
              aria-label="Apri impostazioni Non disturbare"
              className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-black/6 opacity-80 transition hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15 cursor-pointer"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={onToggleMicMute}
              title={meetings.micMuted ? "Riattiva microfono" : "Silenzia microfono"}
              aria-label={meetings.micMuted ? "Riattiva microfono" : "Silenzia microfono"}
              className={`flex h-6.5 w-6.5 items-center justify-center rounded-full transition cursor-pointer ${
                meetings.micMuted
                  ? "bg-rose-500/25 text-rose-600 ring-1 ring-rose-500/40 dark:text-rose-300"
                  : "bg-black/6 opacity-80 hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15"
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path strokeLinecap="round" d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v3M8 21h8" />
                {meetings.micMuted && <path strokeLinecap="round" d="M4 4l16 16" />}
              </svg>
            </button>

            <button
              type="button"
              disabled={!quickActions.wifiAvailable}
              onClick={onToggleWifi}
              title={quickActions.wifiEnabled ? "Disattiva Wi-Fi" : "Attiva Wi-Fi"}
              aria-label="Attiva o disattiva Wi-Fi"
              className={`flex h-6.5 w-6.5 items-center justify-center rounded-full transition disabled:opacity-35 cursor-pointer ${
                quickActions.wifiEnabled
                  ? "wdi-accent-solid shadow-xs"
                  : "bg-black/6 opacity-80 hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15"
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  d="M5 12.55a11 11 0 0 1 14 0M8.5 16.05a6 6 0 0 1 7 0M12 20h.01M1.5 9a16 16 0 0 1 21 0"
                />
              </svg>
            </button>

            <button
              type="button"
              disabled={!quickActions.bluetoothAvailable}
              onClick={onToggleBluetooth}
              title={
                quickActions.bluetoothEnabled
                  ? "Disattiva Bluetooth"
                  : "Attiva Bluetooth"
              }
              aria-label="Attiva o disattiva Bluetooth"
              className={`flex h-6.5 w-6.5 items-center justify-center rounded-full transition disabled:opacity-35 cursor-pointer ${
                quickActions.bluetoothEnabled
                  ? "wdi-accent-solid shadow-xs"
                  : "bg-black/6 opacity-80 hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15"
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m6.5 6.5 11 11L12 22V2l5.5 4.5-11 11"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* RIGA 2, COL 3: MINI POMODORO */}
        <div className="flex min-w-0 flex-col justify-between pl-3 pt-2.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
              Pomodoro
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => stepPhase(-1)}
                title="Fase precedente"
                className="flex h-4 w-4 items-center justify-center rounded text-[10px] opacity-65 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/15 cursor-pointer"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => stepPhase(1)}
                title="Fase successiva"
                className="flex h-4 w-4 items-center justify-center rounded text-[10px] opacity-65 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/15 cursor-pointer"
              >
                ›
              </button>
            </div>
          </div>

          <div className="mt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[19px] font-extrabold leading-none tracking-tight tabular-nums text-zinc-950 dark:text-white">
                {formatPomodoroClock(pomodoro.secondsLeft)}
              </span>
              <span className="text-[8px] font-bold uppercase tracking-wider opacity-55">
                {PHASE_LABELS[pomodoro.phase]}
              </span>
            </div>
            <div className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/14">
              <div
                style={{
                  width: `${pomodoroPct}%`,
                  backgroundColor:
                    pomodoro.phase === "focus" ? "var(--wdi-accent)" : "#10b981",
                }}
                className="h-full rounded-full transition-all duration-300"
              />
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-1.5">
            <span className="text-[8.5px] font-medium opacity-55">
              {pomodoro.isRunning
                ? "In corso"
                : pomodoro.completedSessions > 0
                ? `${pomodoro.completedSessions} sess. oggi`
                : "In pausa"}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPomodoroReset}
                title="Azzera timer"
                aria-label="Azzera timer Pomodoro"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-black/6 opacity-75 transition hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15 cursor-pointer"
              >
                <svg
                  className="h-3 w-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={onPomodoroToggleRunning}
                title={pomodoro.isRunning ? "Metti in pausa" : "Avvia timer"}
                aria-label={pomodoro.isRunning ? "Metti in pausa Pomodoro" : "Avvia Pomodoro"}
                className="wdi-accent-solid flex h-6 w-6 items-center justify-center rounded-full shadow-xs transition hover:scale-105 cursor-pointer"
              >
                {pomodoro.isRunning ? (
                  <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                  </svg>
                ) : (
                  <svg
                    className="h-3 w-3 translate-x-[0.5px]"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
