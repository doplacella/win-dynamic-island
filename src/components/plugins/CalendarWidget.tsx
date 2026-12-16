import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarEventItem,
  CalendarPreferences,
  GoogleWorkspacePayload,
} from "../../types/plugins";

function isEventOnDate(ev: CalendarEventItem, iso: string): boolean {
  const start = ev.dateIso;
  const end = ev.endDateIso || ev.dateIso;
  return Boolean(start && iso >= start && iso <= end);
}

function enumerateIsoRange(startIso: string, endIso: string): string[] {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = (endIso || startIso).split("-").map(Number);
  if (!sy || !sm || !sd) return [];
  const start = new Date(sy, sm - 1, sd);
  const end = ey && em && ed ? new Date(ey, em - 1, ed) : start;
  const result: string[] = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  let guard = 0;
  while (cur <= end && guard < 62) {
    result.push(toLocalIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return result;
}

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatExtendedItalianDate(d: Date): string {
  const raw = new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
  // Capitalizza giorno della settimana e mese (es. "Mercoledì 16 Dicembre 2026")
  return raw
    .split(" ")
    .map((part, idx) =>
      idx === 0 || idx === 2 ? capitalize(part) : part
    )
    .join(" ");
}

function formatShortItalianDate(iso: string): string {
  const [y, m, day] = iso.split("-").map(Number);
  if (!y || !m || !day) return iso;
  const d = new Date(y, m - 1, day);
  return capitalize(
    new Intl.DateTimeFormat("it-IT", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(d)
  );
}

function getMondayOfWeek(base: Date): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const day = copy.getDay(); // 0 = Dom, 1 = Lun, ...
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

const WEEKDAY_SHORT = ["L", "M", "M", "G", "V", "S", "D"];
const WEEKDAY_MED = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

export const CalendarCompact: React.FC<{
  google: GoogleWorkspacePayload;
  prefs: CalendarPreferences;
}> = ({ google, prefs }) => {
  if (!google.authenticated) {
    return null;
  }

  const todayIso = toLocalIsoDate(new Date());
  const todaysEvents = google.events.filter((e) => isEventOnDate(e, todayIso));
  const visibleEvents = prefs.showPastEvents
    ? todaysEvents
    : todaysEvents.filter((e) => !e.isPast);

  if (visibleEvents.length === 0) {
    return null;
  }

  const next = visibleEvents[0];
  const badge = next.isPast
    ? "Fine"
    : next.startsInMinutes !== null &&
      next.startsInMinutes >= 0 &&
      next.startsInMinutes <= 60
    ? `${next.startsInMinutes}m`
    : next.timeRange.split(" - ")[0];

  return (
    <div className="flex items-center gap-1 truncate text-[10.5px]">
      <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
      <span className="truncate max-w-[80px]">{next.title}</span>
      <span className="opacity-65">·{badge}</span>
    </div>
  );
};

interface CalendarExpandedCardProps {
  google: GoogleWorkspacePayload;
  prefs: CalendarPreferences;
  isSyncing?: boolean;
  onConnect: () => void;
  onRefresh: () => void;
  onSaveCredentialsAndConnect: (clientId: string, clientSecret: string) => void;
  onOpenUrl: (url: string | null) => void;
}

export const CalendarExpandedCard: React.FC<CalendarExpandedCardProps> = ({
  google,
  prefs,
  isSyncing = false,
  onConnect,
  onRefresh,
  onSaveCredentialsAndConnect,
  onOpenUrl,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [calendarView, setCalendarView] = useState<"month" | "week">("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedIso, setSelectedIso] = useState<string>(() =>
    toLocalIsoDate(new Date())
  );

  const [showConfig, setShowConfig] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIso = toLocalIsoDate(now);
  const isTodaySelected = selectedIso === todayIso;

  const needsSetup = !google.hasClientCredentials || showConfig;

  // Mappa dei giorni che hanno eventi per mostrare i puntini sul mini-calendario
  const eventsCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of google.events) {
      for (const iso of enumerateIsoRange(ev.dateIso, ev.endDateIso)) {
        map.set(iso, (map.get(iso) ?? 0) + 1);
      }
    }
    return map;
  }, [google.events]);

  // Elenco appuntamenti del giorno selezionato (incluso oggi)
  const displayedEvents = useMemo(() => {
    const dayEvents = google.events.filter((e) =>
      isEventOnDate(e, selectedIso)
    );
    const filtered =
      isTodaySelected && !prefs.showPastEvents
        ? dayEvents.filter((e) => !e.isPast)
        : dayEvents;
    return filtered.slice(0, prefs.maxItems);
  }, [
    google.events,
    isTodaySelected,
    selectedIso,
    prefs.showPastEvents,
    prefs.maxItems,
  ]);

  // Griglia giorni per la vista Mese
  const monthDays = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // 0 = Lun .. 6 = Dom
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: { date: Date; iso: string; inMonth: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({ date: d, iso: toLocalIsoDate(d), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({ date: d, iso: toLocalIsoDate(d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextDayIndex = cells.length - (startWeekday + daysInMonth) + 1;
      const d = new Date(year, month + 1, nextDayIndex);
      cells.push({ date: d, iso: toLocalIsoDate(d), inMonth: false });
    }

    return cells;
  }, [cursorDate]);

  // Giorni per la vista Settimana
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(
        monday.getFullYear(),
        monday.getMonth(),
        monday.getDate() + idx
      );
      return {
        date: d,
        iso: toLocalIsoDate(d),
        dayName: WEEKDAY_MED[idx],
      };
    });
  }, [cursorDate]);

  const monthTitle = useMemo(() => {
    return capitalize(
      new Intl.DateTimeFormat("it-IT", {
        month: "long",
        year: "numeric",
      }).format(cursorDate)
    );
  }, [cursorDate]);

  const timeString = useMemo(() => {
    return new Intl.DateTimeFormat("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(now);
  }, [now]);

  const extendedDateString = useMemo(() => formatExtendedItalianDate(now), [now]);

  const stepPeriod = (delta: number) => {
    if (calendarView === "month") {
      setCursorDate(
        (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
      );
    } else {
      setCursorDate(
        (prev) =>
          new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + delta * 7)
      );
    }
  };

  const resetToToday = () => {
    const fresh = new Date();
    setCursorDate(fresh);
    setSelectedIso(toLocalIsoDate(fresh));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim()) return;
    onSaveCredentialsAndConnect(clientId.trim(), clientSecret.trim());
    setShowConfig(false);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col rounded-2xl bg-indigo-500/[0.06] p-2.5 dark:bg-indigo-400/[0.08]"
    >
      {/* INTESTAZIONE CENTRATA: DATA ESTESA E ORA */}
      <div className="mb-2 flex flex-col items-center justify-center border-b border-indigo-500/15 pb-2 text-center">
        <div className="text-lg font-extrabold leading-none tracking-tight tabular-nums text-zinc-950 dark:text-white">
          {timeString}
        </div>
        <div className="mt-1 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300">
          {extendedDateString}
        </div>
      </div>

      {/* DUE SEZIONI AFFIANCATE */}
      <div className="flex items-stretch gap-2.5">
        {/* SEZIONE DI SINISTRA: Calendario + 2 pulsanti Mese / Settimana */}
        <div className="flex w-[212px] shrink-0 flex-col justify-between rounded-xl border border-indigo-500/15 bg-white/70 p-2 dark:border-white/10 dark:bg-zinc-900/65">
          {/* Barra navigazione mese/settimana + switch Mese / Settimana */}
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 min-w-0">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                title={
                  calendarView === "month"
                    ? "Mese precedente"
                    : "Settimana precedente"
                }
                className="flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold opacity-70 transition hover:bg-indigo-500/15 hover:opacity-100 cursor-pointer"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={resetToToday}
                title="Torna a oggi"
                className="truncate text-[10px] font-bold text-zinc-900 hover:text-indigo-600 dark:text-zinc-100 dark:hover:text-indigo-300 cursor-pointer"
              >
                {monthTitle}
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                title={
                  calendarView === "month"
                    ? "Mese successivo"
                    : "Settimana successiva"
                }
                className="flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold opacity-70 transition hover:bg-indigo-500/15 hover:opacity-100 cursor-pointer"
              >
                ›
              </button>
            </div>

            {/* Due pulsanti per cambiare visualizzazione da Mese a Settimana */}
            <div className="flex shrink-0 items-center rounded-lg bg-black/5 p-0.5 text-[8.5px] font-bold dark:bg-white/10">
              <button
                type="button"
                onClick={() => setCalendarView("month")}
                className={`rounded-md px-1.5 py-0.5 transition cursor-pointer ${
                  calendarView === "month"
                    ? "bg-indigo-500 text-white shadow-xs"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Mese
              </button>
              <button
                type="button"
                onClick={() => setCalendarView("week")}
                className={`rounded-md px-1.5 py-0.5 transition cursor-pointer ${
                  calendarView === "week"
                    ? "bg-indigo-500 text-white shadow-xs"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Settimana
              </button>
            </div>
          </div>

          {/* VISTA MESE */}
          {calendarView === "month" ? (
            <div>
              <div className="grid grid-cols-7 text-center text-[8.5px] font-bold opacity-50">
                {WEEKDAY_SHORT.map((d, idx) => (
                  <span key={idx}>{d}</span>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-y-0.5 text-center">
                {monthDays.map((cell) => {
                  const isToday = cell.iso === todayIso;
                  const isSelected = cell.iso === selectedIso;
                  const hasEvents = (eventsCountByDate.get(cell.iso) ?? 0) > 0;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedIso(cell.iso)}
                      className={`relative mx-auto flex h-5 w-5 flex-col items-center justify-center rounded-full text-[9.5px] tabular-nums transition cursor-pointer ${
                        isToday
                          ? "bg-indigo-500 font-bold text-white shadow-xs"
                          : isSelected
                          ? "bg-indigo-500/20 font-bold text-indigo-700 ring-1 ring-indigo-500/50 dark:text-indigo-200"
                          : cell.inMonth
                          ? "font-medium hover:bg-black/8 dark:hover:bg-white/10"
                          : "opacity-30 hover:opacity-60"
                      }`}
                    >
                      <span>{cell.date.getDate()}</span>
                      {hasEvents && !isToday && (
                        <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-indigo-500 dark:bg-indigo-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* VISTA SETTIMANA */
            <div className="my-auto flex flex-col gap-1.5">
              <div className="grid grid-cols-7 gap-1 text-center">
                {weekDays.map((day) => {
                  const isToday = day.iso === todayIso;
                  const isSelected = day.iso === selectedIso;
                  const evCount = eventsCountByDate.get(day.iso) ?? 0;

                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => setSelectedIso(day.iso)}
                      className={`flex flex-col items-center rounded-xl py-1.5 transition cursor-pointer ${
                        isToday
                          ? "bg-indigo-500 text-white shadow-xs"
                          : isSelected
                          ? "bg-indigo-500/20 text-indigo-700 ring-1 ring-indigo-500/50 dark:text-indigo-200"
                          : "bg-black/[0.03] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/10"
                      }`}
                    >
                      <span className="text-[8px] font-bold uppercase opacity-75">
                        {day.dayName}
                      </span>
                      <span className="mt-0.5 text-[11px] font-extrabold tabular-nums">
                        {day.date.getDate()}
                      </span>
                      <span
                        className={`mt-0.5 h-1 w-1 rounded-full ${
                          evCount > 0
                            ? isToday
                              ? "bg-white"
                              : "bg-indigo-500 dark:bg-indigo-400"
                            : "opacity-0"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-lg bg-indigo-500/[0.07] px-2 py-1 text-[9px]">
                <span className="font-semibold opacity-80">
                  {isTodaySelected
                    ? "Oggi"
                    : formatShortItalianDate(selectedIso)}
                </span>
                <span className="font-bold text-indigo-600 dark:text-indigo-300">
                  {eventsCountByDate.get(selectedIso) ?? 0} eventi
                </span>
              </div>
            </div>
          )}
        </div>

        {/* SEZIONE DI DESTRA: Elenco appuntamenti già esistente */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <div className="mb-1 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="truncate text-[9px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                  {isTodaySelected
                    ? "Appuntamenti"
                    : formatShortItalianDate(selectedIso)}
                </span>
                {!isTodaySelected && (
                  <button
                    type="button"
                    onClick={resetToToday}
                    className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.2 text-[8.5px] font-bold text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-300 cursor-pointer"
                  >
                    Oggi
                  </button>
                )}
              </div>

              {google.authenticated ? (
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[9px] font-semibold text-indigo-500 dark:text-indigo-300">
                    {displayedEvents.length}
                  </span>
                  <button
                    type="button"
                    onClick={onRefresh}
                    title="Aggiorna eventi"
                    className="rounded-full p-0.5 opacity-75 transition hover:bg-indigo-500/15 hover:opacity-100 cursor-pointer"
                  >
                    <svg
                      className={`h-3 w-3 ${isSyncing ? "animate-spin text-indigo-500" : ""}`}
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
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfig((v) => !v)}
                  title="Configura Client ID OAuth"
                  className="text-[9px] font-medium opacity-75 hover:opacity-100 cursor-pointer"
                >
                  {needsSetup ? "Chiudi" : "⚙ Chiavi"}
                </button>
              )}
            </div>

            {!google.authenticated ? (
              needsSetup ? (
                <form onSubmit={handleSave} className="mt-1 flex flex-col gap-1">
                  <input
                    type="text"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="Client ID (...apps.googleusercontent.com)"
                    className="w-full rounded border border-indigo-400/40 bg-white px-1.5 py-0.5 text-[10px] outline-none dark:bg-zinc-900"
                  />
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder="Client Secret (GOCSPX-...)"
                    className="w-full rounded border border-indigo-400/40 bg-white px-1.5 py-0.5 text-[10px] outline-none dark:bg-zinc-900"
                  />
                  <button
                    type="submit"
                    disabled={!clientId.trim() || google.authInProgress}
                    className="rounded-lg bg-indigo-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-indigo-400 disabled:opacity-40 cursor-pointer"
                  >
                    Salva e Connetti
                  </button>
                  {google.lastError && (
                    <span className="text-[9px] text-rose-500 line-clamp-1">
                      {google.lastError}
                    </span>
                  )}
                </form>
              ) : (
                <div className="my-1 flex flex-col items-start gap-1.5">
                  <p className="w-full truncate text-[10px] opacity-75">
                    {google.configuredClientIdPreview
                      ? `ID: ${google.configuredClientIdPreview}`
                      : "Collega account Google."}
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onConnect}
                      disabled={google.authInProgress}
                      className="rounded-lg bg-indigo-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-indigo-400 disabled:opacity-50 cursor-pointer"
                    >
                      {google.authInProgress ? "Browser..." : "Connetti"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowConfig(true)}
                      className="rounded-lg border border-black/15 px-1.5 py-0.5 text-[10px] opacity-80 hover:opacity-100 dark:border-white/20 cursor-pointer"
                    >
                      Modifica
                    </button>
                  </div>
                  {google.lastError && (
                    <span className="text-[9px] text-rose-500 line-clamp-1">
                      {google.lastError}
                    </span>
                  )}
                </div>
              )
            ) : displayedEvents.length === 0 ? (
              <div className="my-2 flex flex-col gap-0.5 rounded-xl border border-dashed border-indigo-500/25 px-2.5 py-3 text-center">
                <div className="text-[10.5px] opacity-70">
                  {!isTodaySelected
                    ? "Nessun evento in questa data."
                    : prefs.showPastEvents
                    ? "Nessun evento oggi."
                    : "Nessun evento in arrivo."}
                </div>
                {google.lastError && (
                  <span className="text-[9px] text-rose-500 line-clamp-1">
                    {google.lastError}
                  </span>
                )}
              </div>
            ) : (
              <div className="max-h-[142px] space-y-1 overflow-y-auto pr-0.5">
                {displayedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => onOpenUrl(ev.meetLink || ev.htmlLink)}
                    className={`group flex items-center justify-between gap-1.5 rounded-lg bg-white/60 px-2 py-1 transition hover:bg-indigo-500/15 dark:bg-white/[0.04] cursor-pointer ${
                      ev.isPast ? "opacity-55" : ""
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="shrink-0 text-[9.5px] font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
                        {ev.isAllDay ? "Giorno" : ev.timeRange.split(" - ")[0]}
                      </span>
                      <span className="truncate text-[10.5px] font-medium group-hover:text-indigo-600 dark:group-hover:text-indigo-300">
                        {ev.title}
                      </span>
                    </div>

                    {ev.meetLink && !ev.isPast && (
                      <span className="shrink-0 rounded bg-emerald-500/20 px-1 py-0.2 text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400">
                        Meet
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
