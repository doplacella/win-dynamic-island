import React, { useEffect, useMemo, useState } from "react";
import { GlassSelect } from "../ui/GlassSelect";
import {
  CalendarEventItem,
  CalendarPreferences,
  CreateCalendarEventInput,
  GoogleWorkspacePayload,
  UpdateCalendarEventInput,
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

function getNextRoundedHalfHour(base: Date): string {
  const copy = new Date(base.getTime());
  const mins = copy.getMinutes();
  if (mins < 30) {
    copy.setMinutes(30, 0, 0);
  } else {
    copy.setHours(copy.getHours() + 1, 0, 0, 0);
  }
  return `${String(copy.getHours()).padStart(2, "0")}:${String(
    copy.getMinutes()
  ).padStart(2, "0")}`;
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
  const day = copy.getDay();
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
      <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full wdi-accent-bg" />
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
  onCreateEvent?: (input: CreateCalendarEventInput) => Promise<CalendarEventItem>;
  onUpdateEvent?: (input: UpdateCalendarEventInput) => Promise<CalendarEventItem>;
  onDeleteEvent?: (eventId: string, calendarId?: string | null) => Promise<void>;
  onOpenUrl: (url: string | null) => void;
}

export const CalendarExpandedCard: React.FC<CalendarExpandedCardProps> = ({
  google,
  prefs,
  isSyncing = false,
  onConnect,
  onRefresh,
  onSaveCredentialsAndConnect,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onOpenUrl,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [calendarView, setCalendarView] = useState<"month" | "week">("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedIso, setSelectedIso] = useState<string>(() =>
    toLocalIsoDate(new Date())
  );
  const [searchQuery, setSearchQuery] = useState("");

  const [showConfig, setShowConfig] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  // Stato creazione/modifica/eliminazione rapida evento
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingCalendarId, setEditingCalendarId] = useState<string>("primary");
  const [newCalendarId, setNewCalendarId] = useState<string>("primary");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDateIso, setNewDateIso] = useState<string>(() =>
    toLocalIsoDate(new Date())
  );
  const [newStartTime, setNewStartTime] = useState<string>(() =>
    getNextRoundedHalfHour(new Date())
  );
  const [newDuration, setNewDuration] = useState<number>(60);
  const [newAllDay, setNewAllDay] = useState<boolean>(false);
  const [newAddMeet, setNewAddMeet] = useState<boolean>(false);
  const [creatingEvent, setCreatingEvent] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIso = toLocalIsoDate(now);
  const isTodaySelected = selectedIso === todayIso;

  const needsSetup = !google.hasClientCredentials || showConfig;

  const eventsCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of google.events) {
      for (const iso of enumerateIsoRange(ev.dateIso, ev.endDateIso)) {
        map.set(iso, (map.get(iso) ?? 0) + 1);
      }
    }
    return map;
  }, [google.events]);

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const isSearching = trimmedSearch.length > 0;

  const displayedEvents = useMemo(() => {
    if (isSearching) {
      return google.events
        .filter((e) => {
          const hay = `${e.title} ${e.timeRange} ${e.calendarName || ""} ${e.dateIso}`.toLowerCase();
          return hay.includes(trimmedSearch);
        })
        .slice(0, Math.max(prefs.maxItems, 8));
    }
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
    isSearching,
    trimmedSearch,
    isTodaySelected,
    selectedIso,
    prefs.showPastEvents,
    prefs.maxItems,
  ]);

  const monthRail = useMemo(() => {
    const shortFmt = new Intl.DateTimeFormat("it-IT", { month: "short" });
    return [-1, 0, 1].map((offset) => {
      const d = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + offset, 1);
      const label = shortFmt.format(d).replace(".", "").toUpperCase().slice(0, 3);
      const num = String(d.getMonth() + 1).padStart(2, "0");
      return { offset, date: d, label, num, active: offset === 0 };
    });
  }, [cursorDate]);

  const monthDays = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7;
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
          new Date(
            prev.getFullYear(),
            prev.getMonth(),
            prev.getDate() + delta * 7
          )
      );
    }
  };

  const resetToToday = () => {
    const fresh = new Date();
    const iso = toLocalIsoDate(fresh);
    setCursorDate(fresh);
    setSelectedIso(iso);
    setNewDateIso(iso);
  };

  const handleSelectDate = (iso: string) => {
    setSelectedIso(iso);
    setNewDateIso(iso);
  };

  const handleToggleCreateForm = () => {
    setCreateError(null);
    setCreateSuccess(null);
    setEditingEventId(null);
    setConfirmDeleteId(null);
    setShowCreateForm((prev) => {
      const next = !prev;
      if (next) {
        setNewTitle("");
        setNewAllDay(false);
        setNewAddMeet(false);
        const defaultTarget =
          writableCalendars.some((c) => c.primary)
            ? "primary"
            : writableCalendars[0]
            ? writableCalendars[0].id
            : "primary";
        setNewCalendarId(defaultTarget);
        setNewDateIso(selectedIso);
        setNewStartTime(getNextRoundedHalfHour(new Date()));
      }
      return next;
    });
  };

  const handleStartEditEvent = (ev: CalendarEventItem) => {
    setCreateError(null);
    setCreateSuccess(null);
    setConfirmDeleteId(null);
    const rawSrcCal = ev.calendarId || "primary";
    const matchedCal = (google.calendars ?? []).find(
      (c) => c.id === rawSrcCal || (c.primary && rawSrcCal === "primary")
    );
    const canonicalSrc = matchedCal
      ? matchedCal.primary
        ? "primary"
        : matchedCal.id
      : rawSrcCal;
    setEditingEventId(ev.id);
    setEditingCalendarId(canonicalSrc);
    setNewCalendarId(canonicalSrc);
    setNewTitle(ev.title);
    setNewDateIso(ev.dateIso);
    setNewAllDay(ev.isAllDay);
    setNewAddMeet(false);
    if (!ev.isAllDay && ev.timeRange.includes(":")) {
      const startPart = ev.timeRange.split(" - ")[0].trim();
      if (/^\d{2}:\d{2}$/.test(startPart)) {
        setNewStartTime(startPart);
      }
    }
    setShowCreateForm(true);
  };

  const handleDeleteConfirm = async (eventId: string, calendarId?: string) => {
    if (!onDeleteEvent) return;
    try {
      setCreateError(null);
      await onDeleteEvent(eventId, calendarId || "primary");
      setConfirmDeleteId(null);
      if (editingEventId === eventId) {
        setEditingEventId(null);
        setShowCreateForm(false);
      }
      setCreateSuccess("Evento eliminato.");
      window.setTimeout(() => setCreateSuccess(null), 2000);
    } catch (err) {
      setCreateError(String(err));
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creatingEvent) return;
    try {
      setCreatingEvent(true);
      setCreateError(null);
      if (editingEventId && onUpdateEvent) {
        const moved =
          Boolean(newCalendarId) &&
          newCalendarId !== (editingCalendarId || "primary");
        await onUpdateEvent({
          eventId: editingEventId,
          calendarId: editingCalendarId || "primary",
          destinationCalendarId: newCalendarId || editingCalendarId || "primary",
          title: newTitle.trim(),
          dateIso: newDateIso || selectedIso,
          startTime: newAllDay ? null : newStartTime,
          durationMinutes: newDuration,
          isAllDay: newAllDay,
        });
        setCreateSuccess(moved ? "Evento aggiornato e spostato!" : "Evento aggiornato!");
      } else if (onCreateEvent) {
        await onCreateEvent({
          calendarId: newCalendarId || "primary",
          title: newTitle.trim(),
          dateIso: newDateIso || selectedIso,
          startTime: newAllDay ? null : newStartTime,
          durationMinutes: newDuration,
          isAllDay: newAllDay,
          addGoogleMeet: newAddMeet,
        });
        setCreateSuccess("Evento aggiunto a Google Calendar!");
      } else {
        return;
      }
      setSelectedIso(newDateIso || selectedIso);
      setNewTitle("");
      setNewAddMeet(false);
      setEditingEventId(null);
      setShowCreateForm(false);
      window.setTimeout(() => setCreateSuccess(null), 2400);
    } catch (err) {
      setCreateError(String(err));
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim()) return;
    onSaveCredentialsAndConnect(clientId.trim(), clientSecret.trim());
    setShowConfig(false);
  };

  const unreadMailCount =
    google.authenticated && google.hasGmailAccess
      ? google.unreadMailCount ?? 0
      : 0;
  const unreadBadgeStr = unreadMailCount > 99 ? "99+" : String(unreadMailCount);
  const writableCalendars = (google.calendars ?? []).filter(
    (c) => c.accessRole === "owner" || c.accessRole === "writer"
  );
  const canMoveEditingEvent =
    Boolean(editingEventId) &&
    writableCalendars.some(
      (c) => (c.primary ? "primary" : c.id) === (editingCalendarId || "primary")
    );

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="wdi-accent-card flex flex-col rounded-2xl border p-2.5"
    >
      {/* INTESTAZIONE: ORA GRANDE + DATA A SINISTRA, EMAIL NON LETTE A DESTRA */}
      <div className="mb-2 flex items-center justify-between gap-3 wdi-accent-divider border-b pb-2">
        <div className="min-w-0 text-left">
          <div className="text-[28px] font-extrabold leading-none tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {timeString}
          </div>
          <div className="mt-1 truncate text-[10.5px] font-semibold wdi-accent-text">
            {extendedDateString}
          </div>
        </div>

        {google.authenticated ? (
          google.hasGmailAccess ? (
            <button
              type="button"
              onClick={() => onOpenUrl("https://mail.google.com")}
              title={
                unreadMailCount > 0
                  ? `${unreadMailCount} email non lette in Gmail · Clicca per aprire la posta`
                  : "Nessuna email non letta in Gmail · Clicca per aprire la posta"
              }
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition cursor-pointer ${
                unreadMailCount > 0
                  ? "border-rose-500/35 bg-rose-500/12 text-rose-800 hover:bg-rose-500/20 dark:border-rose-400/30 dark:bg-rose-500/18 dark:text-rose-200 dark:hover:bg-rose-500/25"
                  : "border-black/8 bg-white/65 text-zinc-700 hover:bg-white/90 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
              }`}
            >
              <svg
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <rect x="2" y="4" width="20" height="16" rx="2.5" />
                <path strokeLinecap="round" strokeLinejoin="round" d="m22 7-10 6L2 7" />
              </svg>
              <div className="leading-tight">
                <div className="text-[11px] font-extrabold tabular-nums">
                  {unreadBadgeStr}{" "}
                  {unreadMailCount === 1 ? "Email non letta" : "Email non lette"}
                </div>
                <div className="text-[8.5px] font-medium opacity-75">
                  Apri Gmail ↗
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              title={
                google.gmailError ||
                "Permesso Gmail non concesso: clicca per ricollegare Google"
              }
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/12 px-2.5 py-1.5 text-left text-amber-800 transition hover:bg-amber-500/20 dark:border-amber-400/25 dark:text-amber-200 cursor-pointer"
            >
              <svg
                className="h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <rect x="2" y="4" width="20" height="16" rx="2.5" />
                <path strokeLinecap="round" strokeLinejoin="round" d="m22 7-10 6L2 7" />
              </svg>
              <div className="leading-tight">
                <div className="text-[9.5px] font-bold">Gmail disattivo</div>
                <div className="text-[8px] opacity-75">Ricollega account</div>
              </div>
            </button>
          )
        ) : (
          <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-black/8 bg-white/55 px-2.5 py-1.5 text-[9.5px] font-semibold opacity-70 dark:border-white/10 dark:bg-white/[0.04]">
            <svg
              className="h-3.5 w-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              viewBox="0 0 24 24"
            >
              <rect x="2" y="4" width="20" height="16" rx="2.5" />
              <path strokeLinecap="round" strokeLinejoin="round" d="m22 7-10 6L2 7" />
            </svg>
            <span>0 Email · Disconnesso</span>
          </div>
        )}
      </div>

      {/* DUE SEZIONI BORDERLESS SEPARATE DA HAIRLINE VERTICALE */}
      <div className="grid grid-cols-[1.08fr_1fr] items-stretch gap-3">
        {/* SEZIONE DI SINISTRA: Rail 3 mesi + Calendario Mese / Settimana */}
        <div className="flex min-w-0 flex-col justify-between border-r wdi-accent-divider pr-3">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                title={
                  calendarView === "month"
                    ? "Mese precedente"
                    : "Settimana precedente"
                }
                className="flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold opacity-70 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={resetToToday}
                title="Torna a oggi"
                className="truncate text-[10.5px] font-bold text-zinc-900 wdi-accent-hover-text dark:text-zinc-100 cursor-pointer"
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
                className="flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold opacity-70 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
              >
                ›
              </button>
            </div>

            <div className="flex shrink-0 items-center rounded-lg bg-black/5 p-0.5 text-[8.5px] font-bold dark:bg-white/10">
              <button
                type="button"
                onClick={() => setCalendarView("month")}
                className={`rounded-md px-1.5 py-0.5 transition cursor-pointer ${
                  calendarView === "month"
                    ? "wdi-accent-solid shadow-xs"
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
                    ? "wdi-accent-solid shadow-xs"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Settimana
              </button>
            </div>
          </div>

          {calendarView === "month" ? (
            <div className="flex items-stretch gap-2">
              {/* Rail verticale rapido 3 mesi (stile MacNotch) */}
              <div className="flex w-7 shrink-0 flex-col justify-center gap-1.5 border-r wdi-accent-divider pr-1.5">
                {monthRail.map((m) => (
                  <button
                    key={`${m.label}-${m.num}`}
                    type="button"
                    onClick={() => setCursorDate(m.date)}
                    title={`Vai a ${m.label} ${m.date.getFullYear()}`}
                    className={`flex flex-col items-center leading-tight transition cursor-pointer ${
                      m.active
                        ? "wdi-accent-text scale-105"
                        : "opacity-40 hover:opacity-80"
                    }`}
                  >
                    <span className="text-[7px] font-bold tracking-wider">
                      {m.label}
                    </span>
                    <span className="text-[10px] font-extrabold tabular-nums">
                      {m.num}
                    </span>
                  </button>
                ))}
              </div>

              {/* Griglia mensile senza bordi */}
              <div className="min-w-0 flex-1">
                <div className="grid grid-cols-7 text-center text-[8px] font-bold uppercase tracking-wider opacity-50">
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
                        onClick={() => handleSelectDate(cell.iso)}
                        className={`relative mx-auto flex h-[22px] w-[22px] flex-col items-center justify-center rounded-full text-[9.5px] tabular-nums transition cursor-pointer ${
                          isSelected
                            ? "bg-zinc-950 font-extrabold text-white shadow-xs dark:bg-white dark:text-zinc-950"
                            : isToday
                            ? "wdi-accent-text font-extrabold ring-1 ring-current/45"
                            : cell.inMonth
                            ? "font-medium hover:bg-black/8 dark:hover:bg-white/10"
                            : "opacity-25 hover:opacity-60"
                        }`}
                      >
                        <span>{cell.date.getDate()}</span>
                        {hasEvents && !isSelected && (
                          <span className="wdi-accent-bg absolute bottom-[1.5px] h-1 w-1 rounded-full" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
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
                      onClick={() => handleSelectDate(day.iso)}
                      className={`flex flex-col items-center rounded-xl py-1.5 transition cursor-pointer ${
                        isSelected
                          ? "bg-zinc-950 text-white shadow-xs dark:bg-white dark:text-zinc-950"
                          : isToday
                          ? "wdi-accent-text ring-1 ring-current/45"
                          : "hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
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
                            ? isSelected
                              ? "bg-current"
                              : "wdi-accent-bg"
                            : "opacity-0"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t wdi-accent-divider pt-1.5 text-[9px]">
                <span className="font-semibold opacity-75">
                  {isTodaySelected
                    ? "Oggi"
                    : formatShortItalianDate(selectedIso)}
                </span>
                <span className="font-bold wdi-accent-text">
                  {eventsCountByDate.get(selectedIso) ?? 0} eventi
                </span>
              </div>
            </div>
          )}
        </div>

        {/* SEZIONE DI DESTRA: Ricerca + Appuntamenti + Creazione rapida evento */}
        <div className="flex min-w-0 flex-col justify-between">
          <div>
            <div className="mb-1 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1 min-w-0">
                {!isTodaySelected && (
                  <>
                    <span className="truncate text-[9px] font-bold uppercase tracking-wider wdi-accent-text">
                      {formatShortItalianDate(selectedIso)}
                    </span>
                    <button
                      type="button"
                      onClick={resetToToday}
                      className="wdi-accent-chip wdi-accent-chip-hover shrink-0 rounded px-1 py-0.2 text-[8px] font-bold cursor-pointer"
                    >
                      Oggi
                    </button>
                  </>
                )}
              </div>

              {google.authenticated ? (
                <div className="flex items-center gap-1 shrink-0">
                  {onCreateEvent && (
                    <button
                      type="button"
                      onClick={handleToggleCreateForm}
                      title="Crea nuovo evento su Google Calendar"
                      className={`rounded-md px-1.5 py-0.5 text-[8.5px] font-bold transition cursor-pointer ${
                        showCreateForm
                          ? "bg-zinc-500/20 text-zinc-700 dark:text-zinc-200"
                          : "wdi-accent-solid shadow-2xs"
                      }`}
                    >
                      {showCreateForm ? "Annulla" : "+ Nuovo"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRefresh}
                    title="Aggiorna eventi"
                    className="rounded-full p-0.5 opacity-75 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
                  >
                    <svg
                      className={`h-3 w-3 ${isSyncing ? "animate-spin wdi-accent-icon" : ""}`}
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

            {google.authenticated && !showCreateForm && (
              <div className="relative mb-1.5">
                <svg
                  className="pointer-events-none absolute left-2 top-1/2 h-2.5 w-2.5 -translate-y-1/2 opacity-50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca eventi..."
                  aria-label="Cerca eventi nel calendario"
                  className="w-full rounded-full bg-black/[0.05] py-1 pl-6 pr-6 text-[9.5px] font-medium outline-none transition placeholder:opacity-60 focus:bg-black/[0.08] dark:bg-white/[0.07] dark:focus:bg-white/[0.11]"
                />
                {isSearching && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Cancella ricerca eventi"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold opacity-55 hover:opacity-100 cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            )}

            {createSuccess && (
              <div className="mb-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                {createSuccess}
              </div>
            )}

            {/* FORM CREAZIONE RAPIDA EVENTO */}
            {google.authenticated && showCreateForm && (
              <form
                onSubmit={handleCreateSubmit}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setShowCreateForm(false);
                  }
                }}
                className="mb-1.5 space-y-1.5 rounded-xl border wdi-accent-border-strong bg-white/85 p-2 shadow-2xs dark:bg-zinc-900/90"
              >
                <input
                  type="text"
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Titolo appuntamento..."
                  className="w-full rounded-lg border wdi-accent-border wdi-accent-border-focus bg-white px-2 py-1 text-[10.5px] font-medium outline-none dark:bg-zinc-950"
                />

                {writableCalendars.length > 1 && (!editingEventId || canMoveEditingEvent) && (
                  <div className="space-y-0.5">
                    {editingEventId && (
                      <div className="px-0.5 text-[8px] font-semibold opacity-65">
                        Calendario (sposta se cambiato)
                      </div>
                    )}
                    <GlassSelect
                      value={newCalendarId}
                      onChange={setNewCalendarId}
                      options={writableCalendars.map((c) => ({
                        value: c.primary ? "primary" : c.id,
                        label: c.primary ? `${c.summary} (Principale)` : c.summary,
                      }))}
                      ariaLabel={
                        editingEventId
                          ? "Sposta evento in un altro calendario"
                          : "Calendario di destinazione"
                      }
                      size="xs"
                      className="w-full"
                    />
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <input
                    type="date"
                    value={newDateIso}
                    onChange={(e) => {
                      setNewDateIso(e.target.value);
                      if (e.target.value) setSelectedIso(e.target.value);
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-black/10 bg-black/[0.03] px-1.5 py-0.5 text-[9.5px] font-medium outline-none dark:border-white/15 dark:bg-white/[0.05]"
                  />

                  <button
                    type="button"
                    onClick={() => setNewAllDay((v) => !v)}
                    className={`shrink-0 rounded-lg px-1.5 py-0.5 text-[9px] font-semibold transition cursor-pointer ${
                      newAllDay
                        ? "wdi-accent-solid"
                        : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                    }`}
                  >
                    Tutto il giorno
                  </button>
                </div>

                {!newAllDay && (
                  <div className="flex items-center gap-1">
                    <input
                      type="time"
                      value={newStartTime}
                      onChange={(e) => setNewStartTime(e.target.value)}
                      className="w-[74px] shrink-0 rounded-lg border border-black/10 bg-black/[0.03] px-1.5 py-0.5 text-[9.5px] font-semibold tabular-nums outline-none dark:border-white/15 dark:bg-white/[0.05]"
                    />
                    <div className="flex flex-1 items-center gap-0.5">
                      {[
                        { mins: 30, label: "30m" },
                        { mins: 60, label: "1h" },
                        { mins: 90, label: "1.5h" },
                        { mins: 120, label: "2h" },
                      ].map((d) => (
                        <button
                          key={d.mins}
                          type="button"
                          onClick={() => setNewDuration(d.mins)}
                          className={`flex-1 rounded py-0.5 text-[8.5px] font-bold transition cursor-pointer ${
                            newDuration === d.mins
                              ? "wdi-accent-chip wdi-accent-ring"
                              : "bg-black/5 opacity-70 hover:opacity-100 dark:bg-white/10"
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  {!editingEventId ? (
                    <button
                      type="button"
                      onClick={() => setNewAddMeet((v) => !v)}
                      className={`rounded-lg px-2 py-1 text-[9px] font-semibold transition cursor-pointer ${
                        newAddMeet
                          ? "bg-emerald-500/20 text-emerald-700 ring-1 ring-emerald-500/40 dark:text-emerald-300"
                          : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                      }`}
                    >
                      + Google Meet
                    </button>
                  ) : (
                    <span className="text-[8.5px] font-semibold opacity-65">
                      Modifica evento
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={!newTitle.trim() || creatingEvent}
                    className="rounded-lg wdi-accent-solid px-2.5 py-1 text-[9.5px] font-bold shadow-sm transition disabled:opacity-40 cursor-pointer"
                  >
                    {creatingEvent
                      ? "Salvataggio..."
                      : editingEventId
                      ? "Salva modifiche"
                      : "Crea evento"}
                  </button>
                </div>

                {createError && (
                  <div className="space-y-1 rounded-lg bg-rose-500/10 p-1.5 text-[9px] text-rose-600 dark:text-rose-300">
                    <div className="line-clamp-2">{createError}</div>
                    {!google.canWriteCalendar && (
                      <button
                        type="button"
                        onClick={onConnect}
                        className="rounded wdi-accent-solid px-2 py-0.5 text-[8.5px] font-bold cursor-pointer"
                      >
                        Riautorizza Google
                      </button>
                    )}
                  </div>
                )}
              </form>
            )}

            {!google.authenticated ? (
              needsSetup ? (
                <form onSubmit={handleSave} className="mt-1 flex flex-col gap-1">
                  <input
                    type="text"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="Client ID (...apps.googleusercontent.com)"
                    className="w-full rounded border wdi-accent-border-strong bg-white px-1.5 py-0.5 text-[10px] outline-none dark:bg-zinc-900"
                  />
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder="Client Secret (GOCSPX-...)"
                    className="w-full rounded border wdi-accent-border-strong bg-white px-1.5 py-0.5 text-[10px] outline-none dark:bg-zinc-900"
                  />
                  <button
                    type="submit"
                    disabled={!clientId.trim() || google.authInProgress}
                    className="rounded-lg wdi-accent-solid px-2 py-0.5 text-[10px] font-semibold shadow-sm transition disabled:opacity-40 cursor-pointer"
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
                      className="rounded-lg wdi-accent-solid px-2 py-0.5 text-[10px] font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer"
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
              !showCreateForm && (
                <div className="my-2 flex flex-col items-center gap-1 px-2 py-3 text-center">
                  <div className="text-[10px] opacity-65">
                    {isSearching
                      ? "Nessun evento corrisponde alla ricerca."
                      : !isTodaySelected
                      ? "Nessun evento in questa data."
                      : prefs.showPastEvents
                      ? "Nessun evento oggi."
                      : "Nessun evento in arrivo."}
                  </div>
                  {!isSearching && onCreateEvent && (
                    <button
                      type="button"
                      onClick={handleToggleCreateForm}
                      className="wdi-accent-chip wdi-accent-chip-hover mt-0.5 rounded-lg px-2 py-0.5 text-[9.5px] font-semibold cursor-pointer"
                    >
                      + Aggiungi appuntamento
                    </button>
                  )}
                </div>
              )
            ) : (
              <div
                className={`${
                  showCreateForm ? "max-h-[82px]" : "max-h-[126px]"
                } space-y-1 overflow-y-auto pr-0.5`}
              >
                {displayedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => onOpenUrl(ev.meetLink || ev.htmlLink)}
                    className={`group flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 transition wdi-accent-row-hover cursor-pointer ${
                      ev.isPast && !isSearching ? "opacity-50" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        title={ev.calendarName || "Calendario principale"}
                        style={{ backgroundColor: ev.calendarColor || "var(--wdi-accent)" }}
                        className="w-[2.5px] shrink-0 self-stretch rounded-full"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="truncate text-[10.5px] font-semibold wdi-group-hover-accent-text">
                          {ev.title}
                        </div>
                        <div className="mt-0.5 truncate text-[8.5px] font-medium tabular-nums opacity-60">
                          {isSearching ? `${formatShortItalianDate(ev.dateIso)} · ` : ""}
                          {ev.isAllDay ? "Tutto il giorno" : ev.timeRange}
                        </div>
                      </div>
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex shrink-0 items-center gap-0.5"
                    >
                      {ev.meetLink && !ev.isPast && (
                        <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[8px] font-bold text-emerald-600 dark:text-emerald-400">
                          Meet
                        </span>
                      )}
                      {onUpdateEvent && (
                        <button
                          type="button"
                          onClick={() => handleStartEditEvent(ev)}
                          title="Modifica evento"
                          className="rounded px-1 py-0.2 text-[8.5px] font-bold opacity-0 transition wdi-accent-soft-hover group-hover:opacity-85 hover:!opacity-100 cursor-pointer"
                        >
                          ✎
                        </button>
                      )}
                      {onDeleteEvent && (
                        confirmDeleteId === ev.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteConfirm(ev.id, ev.calendarId)}
                            title="Conferma eliminazione"
                            className="rounded bg-rose-500 px-1 py-0.2 text-[7.5px] font-bold text-white cursor-pointer"
                          >
                            OK
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ev.id)}
                            title="Elimina evento"
                            className="rounded px-1 py-0.2 text-[9px] font-bold text-rose-500 opacity-0 transition hover:bg-rose-500/20 group-hover:opacity-85 hover:!opacity-100 cursor-pointer"
                          >
                            ×
                          </button>
                        )
                      )}
                    </div>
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
