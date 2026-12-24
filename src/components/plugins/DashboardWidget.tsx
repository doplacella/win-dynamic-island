import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  DashboardPreferences,
  DashboardProfile,
  GoogleWorkspacePayload,
  MeetingsStatePayload,
  NotesStatePayload,
  PluginId,
  QuickActionsPayload,
  WeatherIconStyle,
  WeatherPayload,
  WeatherPreferences,
  WhatsAppStatePayload,
} from "../../types/plugins";
import {
  LAUNCHER_CAROUSEL_VISIBLE,
  LAUNCHER_SINGLE_ROW_MAX,
  MAX_CUSTOM_LAUNCHER_ITEMS,
  computeDayProgress,
  computeLauncherFanMetrics,
  getLauncherFanTransform,
  normalizeDashboardPrefs,
  pickDashboardMeetings,
  pickDashboardMessages,
  pickDashboardTodos,
  sanitizeCustomLauncherItems,
  sliceLauncherCarousel,
  stepLauncherCarouselOffset,
} from "../../utils/dashboardCore";
import { useLauncherIcons } from "../../hooks/useLauncherIcons";
import { WeatherConditionGraphic } from "../WeatherConditionGraphic";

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
  onRefreshWeather,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [hoveredLauncherId, setHoveredLauncherId] = useState<string | null>(null);
  const [carouselOffset, setCarouselOffset] = useState<number>(0);
  const launcherCarouselRef = useRef<HTMLDivElement | null>(null);
  const carouselWheelAccumRef = useRef<number>(0);
  const carouselWheelResetTimerRef = useRef<number | null>(null);
  const carouselWheelCooldownRef = useRef<number>(0);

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

  const customLauncherItems = useMemo(
    () => sanitizeCustomLauncherItems(safePrefs.customLauncherItems ?? []),
    [safePrefs.customLauncherItems]
  );

  const launcherIconPaths = useMemo(
    () => customLauncherItems.map((item) => item.path),
    [customLauncherItems]
  );
  const launcherIcons = useLauncherIcons(launcherIconPaths);
  const isCarouselMode = customLauncherItems.length > LAUNCHER_SINGLE_ROW_MAX;
  const safeCarouselOffset = isCarouselMode
    ? stepLauncherCarouselOffset(carouselOffset, 0, customLauncherItems.length)
    : 0;

  useEffect(() => {
    if (!isCarouselMode) {
      if (carouselOffset !== 0) setCarouselOffset(0);
    } else if (carouselOffset >= customLauncherItems.length) {
      setCarouselOffset(0);
    }
  }, [isCarouselMode, carouselOffset, customLauncherItems.length]);

  const stepCarousel = useCallback(
    (delta: number) => {
      if (customLauncherItems.length <= LAUNCHER_SINGLE_ROW_MAX) return;
      setHoveredLauncherId(null);
      setCarouselOffset((prev) =>
        stepLauncherCarouselOffset(prev, delta, customLauncherItems.length)
      );
    },
    [customLauncherItems.length]
  );

  // Listener nativo non-passive per bloccare lo scroll/collapse della barra quando si usa la rotella sul carosello
  useEffect(() => {
    const el = launcherCarouselRef.current;
    if (!el || !isCarouselMode) return;

    const handleWheel = (e: WheelEvent) => {
      const rawDelta =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (rawDelta === 0) return;

      e.preventDefault();
      e.stopPropagation();

      // Normalizza delta in modalità riga (deltaMode === 1) / pagina (2)
      const scaled =
        e.deltaMode === 1
          ? rawDelta * 28
          : e.deltaMode === 2
          ? rawDelta * 120
          : rawDelta;

      if (
        (carouselWheelAccumRef.current > 0 && scaled < 0) ||
        (carouselWheelAccumRef.current < 0 && scaled > 0)
      ) {
        carouselWheelAccumRef.current = 0;
      }

      carouselWheelAccumRef.current += scaled;
      if (carouselWheelResetTimerRef.current !== null) {
        window.clearTimeout(carouselWheelResetTimerRef.current);
      }
      carouselWheelResetTimerRef.current = window.setTimeout(() => {
        carouselWheelAccumRef.current = 0;
        carouselWheelResetTimerRef.current = null;
      }, 180);

      const nowMs = Date.now();
      if (
        Math.abs(carouselWheelAccumRef.current) >= 24 &&
        nowMs >= carouselWheelCooldownRef.current
      ) {
        const dir = carouselWheelAccumRef.current > 0 ? 1 : -1;
        carouselWheelAccumRef.current = 0;
        carouselWheelCooldownRef.current = nowMs + 85;
        stepCarousel(dir);
      }
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", handleWheel);
      if (carouselWheelResetTimerRef.current !== null) {
        window.clearTimeout(carouselWheelResetTimerRef.current);
        carouselWheelResetTimerRef.current = null;
      }
      carouselWheelAccumRef.current = 0;
    };
  }, [isCarouselMode, stepCarousel]);

  const visibleLauncherItems = useMemo(
    () =>
      isCarouselMode
        ? sliceLauncherCarousel(
            customLauncherItems,
            safeCarouselOffset,
            LAUNCHER_CAROUSEL_VISIBLE
          )
        : customLauncherItems,
    [customLauncherItems, isCarouselMode, safeCarouselOffset]
  );
  const fanMetrics = useMemo(
    () =>
      computeLauncherFanMetrics(
        visibleLauncherItems.length,
        false,
        isCarouselMode ? 268 : 316
      ),
    [visibleLauncherItems.length, isCarouselMode]
  );
  const hoveredVisibleIdx = visibleLauncherItems.findIndex(
    (item) => item.id === hoveredLauncherId
  );
  const rowHasHover = hoveredVisibleIdx !== -1;
  const hoveredLauncherItem = useMemo(
    () => customLauncherItems.find((i) => i.id === hoveredLauncherId) ?? null,
    [customLauncherItems, hoveredLauncherId]
  );

  const timeString = useMemo(
    () =>
      new Intl.DateTimeFormat("it-IT", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(now),
    [now]
  );

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col px-0.5 py-0.5"
    >
      {/* Header compatto: Dashboard + profilo a sinistra; meteo e Spotlight a destra */}
      <div className="mb-2.5 flex items-center justify-between gap-2 border-b wdi-accent-divider pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-[13px] font-extrabold tracking-tight text-zinc-950 dark:text-white">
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
            className="flex shrink-0 items-center gap-1 rounded-full bg-black/6 px-2 py-0.5 text-[10px] font-bold transition hover:bg-black/10 dark:bg-white/9 dark:hover:bg-white/15 cursor-pointer"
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
          <span className="truncate text-[10px] font-medium tabular-nums opacity-55">
            {formatShortDateHeader(now)} · {timeString}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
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
            className="flex h-6 w-6 items-center justify-center rounded-full opacity-75 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
          >
            <svg
              aria-hidden="true"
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

        </div>
      </div>

      {/* RIGA 1 (3 colonne): Riunioni | To-Do | Meteo & Day Progress */}
      <div className="grid grid-cols-3">
        {/* RIGA 1, COL 1: PROSSIME RIUNIONI */}
        <div className="flex min-w-0 flex-col justify-between border-r wdi-accent-divider pr-3 pb-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-55">
              Riunioni
            </span>
            <button
              type="button"
              onClick={() => onOpenPlugin("calendar")}
              className="wdi-accent-text text-[10px] font-bold hover:underline cursor-pointer"
            >
              Agenda ›
            </button>
          </div>
          {!google.authenticated ? (
            <button
              type="button"
              onClick={() => onOpenPlugin("calendar")}
              className="my-auto rounded-lg bg-black/4 px-2 py-2 text-left text-[10px] opacity-70 transition hover:opacity-100 dark:bg-white/5 cursor-pointer"
            >
              Collega Google Calendar per vedere i prossimi impegni.
            </button>
          ) : upcomingMeetings.length === 0 ? (
            <div className="my-auto text-[10px] opacity-55">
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
                      className="w-0.5 shrink-0 self-stretch rounded-full"
                    />
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-[10px] font-semibold wdi-group-hover-accent-text">
                        {ev.title}
                      </div>
                      <div className="truncate text-[10px] tabular-nums opacity-60">
                        {ev.isAllDay ? "Tutto il giorno" : ev.timeRange}
                      </div>
                    </div>
                  </div>
                  {ev.meetLink && (
                    <span className="shrink-0 rounded bg-emerald-500/20 px-1 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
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
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-55">
              To-Do
            </span>
            <button
              type="button"
              onClick={() => onOpenPlugin("notes")}
              className="wdi-accent-text text-[10px] font-bold hover:underline cursor-pointer"
            >
              Note ›
            </button>
          </div>
          {topTodos.length === 0 ? (
            <div className="my-auto text-[10px] opacity-55">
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
                    <div className="mt-0.5 truncate text-[10px] opacity-55">
                      {item.tag && item.tag !== "none"
                        ? item.tag.charAt(0).toUpperCase() + item.tag.slice(1)
                        : item.timeLabel}
                    </div>
                  </div>
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-zinc-400/70 transition wdi-group-hover-accent-check dark:border-white/35" />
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
                  <span className="truncate text-[10px] opacity-65">
                    {weather?.city ?? "Meteo"}
                  </span>
                </div>
                <div className="truncate text-[10px] opacity-55">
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
                aria-hidden="true"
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
            <div className="flex items-center justify-between text-[10px] font-semibold">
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
              <span className="shrink-0 text-[10px] font-bold tabular-nums opacity-65">
                {dayProgress.percent}%
              </span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/14">
              <div
                style={{
                  width: `${dayProgress.percent}%`,
                  backgroundColor:
                    profile === "work" ? "var(--wdi-accent)" : "#10b981",
                }}
                className="h-full rounded-full transition-all duration-500"
              />
            </div>
            <div className="mt-1 truncate text-[10px] opacity-55">
              {dayProgress.hint}
            </div>
          </div>
        </div>
      </div>

      {/* RIGA 2 (1/3 Messaggi + 2/3 Launcher a ventaglio + colonna destra 4 toggle) */}
      <div className="grid grid-cols-3 border-t wdi-accent-divider">
        {/* RIGA 2, COL 1: MESSAGGI RECENTI */}
        <div className="flex min-w-0 flex-col justify-between border-r wdi-accent-divider pr-3 pt-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-55">
              Messaggi
              {whatsapp.unreadCount > 0 ? ` (${whatsapp.unreadCount})` : ""}
            </span>
            <button
              type="button"
              onClick={() => onOpenPlugin("whatsapp")}
              className="wdi-accent-text text-[10px] font-bold hover:underline cursor-pointer"
            >
              Contatti ›
            </button>
          </div>
          {recentMessages.length === 0 ? (
            <div className="my-auto text-[10px] opacity-55">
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
                      <span className="shrink-0 text-[10px] opacity-50">
                        {msg.timeLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] opacity-65">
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
                      className="shrink-0 rounded px-1 text-[10px] opacity-40 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/15 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGA 2, COL 2–3: LAUNCHER A VENTAGLIO (riga singola, carosello con rotella) + MINI-COLONNA DESTRA 4 TOGGLE (32 px) */}
        <div className="col-span-2 flex min-w-0 items-stretch gap-2.5 pl-3 pt-2.5">
          {/* Area Launcher principale */}
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 opacity-65"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <rect x="3" y="3" width="8" height="8" rx="2" />
                  <rect x="13" y="3" width="8" height="8" rx="2" />
                  <rect x="3" y="13" width="8" height="8" rx="2" />
                  <rect x="13" y="13" width="8" height="8" rx="2" />
                </svg>
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-65">
                  Launcher
                </span>
                {customLauncherItems.length > 0 && (
                  <span className="text-[10px] font-semibold tabular-nums opacity-45">
                    {customLauncherItems.length}/{MAX_CUSTOM_LAUNCHER_ITEMS}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenSettings("dashboard")}
                className="wdi-accent-text text-[10px] font-bold hover:underline cursor-pointer"
              >
                Configura ›
              </button>
            </div>

            {customLauncherItems.length === 0 ? (
              <div className="my-auto flex items-center justify-between gap-3 rounded-xl border border-dashed wdi-accent-dashed px-3 py-3 text-[10px]">
                <div className="min-w-0">
                  <div className="font-semibold opacity-85">
                    Nessun collegamento configurato
                  </div>
                  <div className="mt-0.5 opacity-60">
                    Aggiungi fino a {MAX_CUSTOM_LAUNCHER_ITEMS} app, file o cartelle dal tuo PC.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSettings("dashboard")}
                  className="wdi-accent-solid shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-bold shadow-xs cursor-pointer"
                >
                  Configura →
                </button>
              </div>
            ) : (
              <>
                <div
                  ref={launcherCarouselRef}
                  onMouseLeave={() => setHoveredLauncherId(null)}
                  className="flex flex-1 items-center justify-center gap-1 py-1"
                >
                  {isCarouselMode && (
                    <button
                      type="button"
                      onClick={() => stepCarousel(-1)}
                      title="Scorri indietro (o usa la rotella del mouse)"
                      aria-label="Elemento precedente nel Launcher"
                      className="flex h-6 w-5 shrink-0 items-center justify-center rounded-full bg-black/5 opacity-60 transition hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15 cursor-pointer"
                    >
                      <svg
                        aria-hidden="true"
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        viewBox="0 0 24 24"
                      >
                        <path d="m15 18-6-6 6-6" />
                      </svg>
                    </button>
                  )}

                  <div
                    className={`relative flex items-center justify-center ${
                      rowHasHover ? "z-30" : "z-20"
                    }`}
                  >
                    {visibleLauncherItems.map((item, idx) => {
                      const isHovered = hoveredLauncherId === item.id;
                      const tx = getLauncherFanTransform(
                        idx,
                        visibleLauncherItems.length,
                        rowHasHover ? hoveredVisibleIdx : null
                      );
                      const iconUrl = launcherIcons[item.path];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setHoveredLauncherId(item.id)}
                          onFocus={() => setHoveredLauncherId(item.id)}
                          onBlur={() =>
                            setHoveredLauncherId((cur) =>
                              cur === item.id ? null : cur
                            )
                          }
                          onClick={() =>
                            item.kind === "url"
                              ? onOpenUrl(item.path)
                              : onLaunchCustomTarget?.(item.path)
                          }
                          title={`${item.label} · ${item.path}`}
                          aria-label={`Apri ${item.label}`}
                          style={{
                            width: `${fanMetrics.tilePx}px`,
                            height: `${fanMetrics.tilePx}px`,
                            marginLeft:
                              idx === 0 ? "0px" : `-${fanMetrics.overlapPx}px`,
                            zIndex: tx.zIndex,
                            transform: `translate(${tx.translateX}px, ${tx.translateY}px) rotate(${tx.rotateDeg}deg) scale(${tx.scale})`,
                          }}
                          className={`relative flex shrink-0 items-center justify-center rounded-xl border transition-[transform,box-shadow,border-color] duration-150 ease-out cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-current/40 ${
                            isHovered
                              ? "border-black/25 bg-white shadow-[0_8px_18px_rgba(0,0,0,0.22)] dark:border-white/30 dark:bg-zinc-800 dark:shadow-[0_10px_22px_rgba(0,0,0,0.65)]"
                              : "border-black/12 bg-white/95 shadow-[0_4px_12px_rgba(0,0,0,0.14)] dark:border-white/14 dark:bg-zinc-900 dark:shadow-[0_6px_14px_rgba(0,0,0,0.52)]"
                          }`}
                        >
                          {iconUrl ? (
                            <img
                              src={iconUrl}
                              alt=""
                              draggable={false}
                              style={{
                                width: `${fanMetrics.iconPx}px`,
                                height: `${fanMetrics.iconPx}px`,
                              }}
                              className="shrink-0 object-contain"
                            />
                          ) : (
                            <span
                              style={{
                                width: `${fanMetrics.iconPx}px`,
                                height: `${fanMetrics.iconPx}px`,
                              }}
                              className={`flex shrink-0 items-center justify-center rounded-lg text-[10px] font-bold uppercase ${
                                item.kind === "folder"
                                  ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                  : item.kind === "url"
                                  ? "wdi-accent-chip"
                                  : "bg-black/8 text-zinc-700 dark:bg-white/10 dark:text-zinc-200"
                              }`}
                            >
                              {item.label.slice(0, 2)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {isCarouselMode && (
                    <button
                      type="button"
                      onClick={() => stepCarousel(1)}
                      title="Scorri avanti (o usa la rotella del mouse)"
                      aria-label="Elemento successivo nel Launcher"
                      className="flex h-6 w-5 shrink-0 items-center justify-center rounded-full bg-black/5 opacity-60 transition hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15 cursor-pointer"
                    >
                      <svg
                        aria-hidden="true"
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        viewBox="0 0 24 24"
                      >
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </button>
                  )}
                </div>

                {/* Etichetta fissa (nessun salto d'altezza in hover) */}
                <div className="flex h-4 items-center justify-center">
                  {hoveredLauncherItem ? (
                    <span className="max-w-full truncate rounded-full bg-black/6 px-2 py-0.5 text-[10px] font-semibold leading-none text-zinc-900 dark:bg-white/10 dark:text-white">
                      {hoveredLauncherItem.label}
                      {hoveredLauncherItem.kind === "folder"
                        ? " · Cartella"
                        : hoveredLauncherItem.kind === "file"
                        ? " · File"
                        : hoveredLauncherItem.kind === "url"
                        ? " · URL"
                        : ""}
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium leading-none tabular-nums opacity-45">
                      {isCarouselMode
                        ? `Rotella per scorrere · ${safeCarouselOffset + 1}/${customLauncherItems.length}`
                        : "Passa sopra un'icona per il nome"}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Mini-colonna verticale destra: 4 pulsanti circolari impilati (32 px) */}
          <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l wdi-accent-divider pl-2.5">
            <button
              type="button"
              onClick={() => onRunSystemAction("settings_focus")}
              title="Apri impostazioni Non disturbare (Windows)"
              aria-label="Apri impostazioni Non disturbare"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/6 opacity-80 transition hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15 cursor-pointer"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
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
              className={`flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
                meetings.micMuted
                  ? "bg-rose-500/25 text-rose-600 ring-1 ring-rose-500/40 dark:text-rose-300"
                  : "bg-black/6 opacity-80 hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15"
              }`}
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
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
              className={`flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-35 cursor-pointer ${
                quickActions.wifiEnabled
                  ? "wdi-accent-solid shadow-xs"
                  : "bg-black/6 opacity-80 hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15"
              }`}
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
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
              className={`flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-35 cursor-pointer ${
                quickActions.bluetoothEnabled
                  ? "wdi-accent-solid shadow-xs"
                  : "bg-black/6 opacity-80 hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/15"
              }`}
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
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
      </div>
    </div>
  );
};
