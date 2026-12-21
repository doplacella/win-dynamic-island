import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { GlassSelect } from "../ui/GlassSelect";
import { normalizeWheelDeltaY } from "../island/constants";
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

function parseTimeParts(ev: CalendarEventItem): { start: string; end: string } {
  if (ev.isAllDay) {
    return { start: "Tutto", end: "giorno" };
  }
  const parts = ev.timeRange.split(" - ").map((s) => s.trim()).filter(Boolean);
  return {
    start: parts[0] || ev.timeRange,
    end: parts[1] || "",
  };
}

const WEEKDAY_SHORT = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"];
const WEEKDAY_MED = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

const CALENDAR_WHEEL_THRESHOLD = 36;
const CALENDAR_WHEEL_COOLDOWN_MS = 230;
const CALENDAR_EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];

function isInsideScrollableArea(
  target: EventTarget | null,
  root: HTMLElement | null
): boolean {
  if (!(target instanceof HTMLElement) || !root) return false;
  if (target.closest("form, input, textarea, select")) return true;
  let el: HTMLElement | null = target;
  while (el && el !== root) {
    const style = window.getComputedStyle(el);
    if (
      (style.overflowY === "auto" || style.overflowY === "scroll") &&
      el.scrollHeight > el.clientHeight + 1
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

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
      <span className="max-w-20 truncate">{next.title}</span>
      <span className="opacity-65">·{badge}</span>
    </div>
  );
};

interface CalendarExpandedCardProps {
  google: GoogleWorkspacePayload;
  prefs: CalendarPreferences;
  isSyncing?: boolean;
  animationsEnabled?: boolean;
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
  animationsEnabled = true,
  onConnect,
  onRefresh,
  onSaveCredentialsAndConnect,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onOpenUrl,
}) => {
  const [todayIso, setTodayIso] = useState<string>(() =>
    toLocalIsoDate(new Date())
  );
  const [calendarView, setCalendarView] = useState<"month" | "week">("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const wheelAccumRef = useRef<number>(0);
  const wheelCooldownUntilRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const [selectedIso, setSelectedIso] = useState<string>(() =>
    toLocalIsoDate(new Date())
  );
  const [showSearch, setShowSearch] = useState(false);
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
      const nextIso = toLocalIsoDate(new Date());
      setTodayIso((prev) => (prev === nextIso ? prev : nextIso));
    }, 60000);
    return () => {
      window.clearInterval(timer);
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
    };
  }, []);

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
  const hasMultipleCalendars = (google.calendars?.length ?? 0) > 1;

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

  const stepMonth = (delta: number) => {
    setNavDirection(delta >= 0 ? 1 : -1);
    setCursorDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
    );
  };

  const stepWeek = (delta: number) => {
    setNavDirection(delta >= 0 ? 1 : -1);
    setCursorDate(
      (prev) =>
        new Date(
          prev.getFullYear(),
          prev.getMonth(),
          prev.getDate() + delta * 7
        )
    );
  };

  const resetToToday = () => {
    const fresh = new Date();
    const iso = toLocalIsoDate(fresh);
    setNavDirection(fresh.getTime() >= cursorDate.getTime() ? 1 : -1);
    setTodayIso(iso);
    setCursorDate(fresh);
    setSelectedIso(iso);
    setNewDateIso(iso);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY === 0) return;
    if (isInsideScrollableArea(e.target, rootRef.current)) return;

    e.stopPropagation();

    const nowMs = Date.now();
    const dy = normalizeWheelDeltaY(e);
    if (dy === 0) return;

    // Reset accumulatore se cambia direzione dello scroll
    if (
      (wheelAccumRef.current > 0 && dy < 0) ||
      (wheelAccumRef.current < 0 && dy > 0)
    ) {
      wheelAccumRef.current = 0;
    }

    wheelAccumRef.current += dy;
    if (wheelResetTimerRef.current !== null) {
      window.clearTimeout(wheelResetTimerRef.current);
    }
    wheelResetTimerRef.current = window.setTimeout(() => {
      wheelAccumRef.current = 0;
      wheelResetTimerRef.current = null;
    }, 160);

    if (
      Math.abs(wheelAccumRef.current) >= CALENDAR_WHEEL_THRESHOLD &&
      nowMs >= wheelCooldownUntilRef.current
    ) {
      const dir: 1 | -1 = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;
      wheelCooldownUntilRef.current = nowMs + CALENDAR_WHEEL_COOLDOWN_MS;
      if (calendarView === "month") {
        stepMonth(dir);
      } else {
        stepWeek(dir);
      }
    }
  };

  const periodKey =
    calendarView === "month"
      ? `month-${cursorDate.getFullYear()}-${cursorDate.getMonth()}`
      : `week-${weekDays[0]?.iso ?? toLocalIsoDate(cursorDate)}`;
  const monthTitleKey = `${cursorDate.getFullYear()}-${cursorDate.getMonth()}`;

  const periodVariants = useMemo<Variants>(
    () => ({
      enter: (dir: number) =>
        animationsEnabled ? { opacity: 0, y: dir * 16 } : { opacity: 1, y: 0 },
      center: {
        opacity: 1,
        y: 0,
        transition: animationsEnabled
          ? { duration: 0.22, ease: CALENDAR_EASE_SMOOTH }
          : { duration: 0 },
      },
      exit: (dir: number) =>
        animationsEnabled
          ? {
              opacity: 0,
              y: dir * -16,
              transition: { duration: 0.12, ease: "easeIn" },
            }
          : { opacity: 0, y: 0, transition: { duration: 0 } },
    }),
    [animationsEnabled]
  );

  const titleVariants = useMemo<Variants>(
    () => ({
      enter: (dir: number) =>
        animationsEnabled ? { opacity: 0, y: dir * 7 } : { opacity: 1, y: 0 },
      center: {
        opacity: 1,
        y: 0,
        transition: animationsEnabled
          ? { duration: 0.18, ease: CALENDAR_EASE_SMOOTH }
          : { duration: 0 },
      },
      exit: (dir: number) =>
        animationsEnabled
          ? {
              opacity: 0,
              y: dir * -7,
              transition: { duration: 0.1, ease: "easeIn" },
            }
          : { opacity: 0, y: 0, transition: { duration: 0 } },
    }),
    [animationsEnabled]
  );

  const handleSelectDate = (iso: string) => {
    setSelectedIso(iso);
    setNewDateIso(iso);
  };

  const handleToggleSearch = () => {
    setShowCreateForm(false);
    setShowSearch((prev) => {
      const next = !prev;
      if (!next) {
        setSearchQuery("");
      }
      return next;
    });
  };

  const handleToggleCreateForm = () => {
    setCreateError(null);
    setCreateSuccess(null);
    setEditingEventId(null);
    setConfirmDeleteId(null);
    setShowSearch(false);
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
    setShowSearch(false);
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
      ref={rootRef}
      onWheel={handleWheel}
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col px-1.5 pb-1 pt-0.5"
    >
      {/* INTESTAZIONE MINIMALE: titolo, mese/anno, pillola Oggi e icone vista/ricerca */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-[14px] font-bold tracking-tight text-zinc-950 dark:text-white">
            Calendario
          </span>
          <span className="relative inline-flex overflow-hidden align-middle">
            <AnimatePresence mode="wait" initial={false} custom={navDirection}>
              <motion.span
                key={monthTitleKey}
                custom={navDirection}
                variants={titleVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="inline-block truncate text-[13px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                {monthTitle}
              </motion.span>
            </AnimatePresence>
          </span>
          <button
            type="button"
            onClick={resetToToday}
            className="shrink-0 rounded-full bg-black/8 px-2.5 py-0.5 text-[10.5px] font-semibold text-zinc-800 transition hover:bg-black/14 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
          >
            Oggi
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {google.authenticated && onCreateEvent && (
            <button
              type="button"
              onClick={handleToggleCreateForm}
              aria-label={showCreateForm ? "Chiudi creazione evento" : "Nuovo evento"}
              title={showCreateForm ? "Annulla" : "Crea nuovo evento"}
              className={`flex h-6.5 w-6.5 items-center justify-center rounded-lg transition cursor-pointer ${
                showCreateForm
                  ? "wdi-accent-soft wdi-accent-text"
                  : "text-zinc-500 opacity-70 hover:bg-black/6 hover:opacity-100 dark:text-zinc-400 dark:hover:bg-white/10"
              }`}
            >
              <svg
                className={`h-3.5 w-3.5 transition-transform ${
                  showCreateForm ? "rotate-45" : ""
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" d="M12 5v14M5 12h14" />
              </svg>
            </button>
          )}

          {google.authenticated && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Aggiorna eventi"
              title="Aggiorna eventi"
              className="flex h-6.5 w-6.5 items-center justify-center rounded-lg text-zinc-500 opacity-70 transition hover:bg-black/6 hover:opacity-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
            >
              <svg
                className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin wdi-accent-icon" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
                />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCalendarView("month")}
            aria-label="Vista mensile"
            title="Vista mensile"
            className={`flex h-6.5 w-6.5 items-center justify-center rounded-lg transition cursor-pointer ${
              calendarView === "month"
                ? "wdi-accent-soft wdi-accent-text"
                : "text-zinc-500 hover:bg-black/6 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
            }`}
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              viewBox="0 0 24 24"
            >
              <rect x="3" y="4" width="18" height="17" rx="2.5" />
              <path strokeLinecap="round" d="M8 2.5v3M16 2.5v3M3 9.5h18" />
              <circle cx="8" cy="14" r="0.9" fill="currentColor" stroke="none" />
              <circle cx="12" cy="14" r="0.9" fill="currentColor" stroke="none" />
              <circle cx="16" cy="14" r="0.9" fill="currentColor" stroke="none" />
              <circle cx="8" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
              <circle cx="12" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setCalendarView("week")}
            aria-label="Vista settimanale"
            title="Vista settimanale"
            className={`flex h-6.5 w-6.5 items-center justify-center rounded-lg transition cursor-pointer ${
              calendarView === "week"
                ? "wdi-accent-soft wdi-accent-text"
                : "text-zinc-500 hover:bg-black/6 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
            }`}
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="4.5" cy="7" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="4.5" cy="17" r="1.2" fill="currentColor" stroke="none" />
              <path strokeLinecap="round" d="M9 7h11M9 12h11M9 17h11" />
            </svg>
          </button>

          {google.authenticated ? (
            <button
              type="button"
              onClick={handleToggleSearch}
              aria-label="Cerca eventi"
              title="Cerca eventi"
              className={`flex h-6.5 w-6.5 items-center justify-center rounded-lg transition cursor-pointer ${
                showSearch || isSearching
                  ? "wdi-accent-soft wdi-accent-text"
                  : "text-zinc-500 hover:bg-black/6 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                viewBox="0 0 24 24"
              >
                <circle cx="11" cy="11" r="6.5" />
                <path strokeLinecap="round" d="m19.5 19.5-3.6-3.6" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              aria-label="Configura Client ID OAuth"
              title={needsSetup ? "Chiudi configurazione" : "Configura Client ID OAuth"}
              className={`flex h-6.5 w-6.5 items-center justify-center rounded-lg transition cursor-pointer ${
                needsSetup
                  ? "wdi-accent-soft wdi-accent-text"
                  : "text-zinc-500 hover:bg-black/6 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="3" />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* CORPO BORDERLESS A DUE COLONNE */}
      <div className="grid grid-cols-[1.15fr_1fr] items-start gap-4">
        {/* COLONNA SINISTRA: Rail verticale 3 mesi + Griglia mensile / striscia settimanale */}
        <div className="min-w-0">
          {calendarView === "month" ? (
            <div className="flex items-stretch gap-2.5">
              {/* Rail verticale 3 mesi */}
              <div className="flex w-9 shrink-0 flex-col items-center justify-center gap-3 pt-4">
                {monthRail.map((m) => (
                  <button
                    key={`${m.label}-${m.num}`}
                    type="button"
                    onClick={() => {
                      setNavDirection(m.offset >= 0 ? 1 : -1);
                      setCursorDate(m.date);
                    }}
                    title={`Vai a ${m.label} ${m.date.getFullYear()}`}
                    className={`flex flex-col items-center leading-none transition-all duration-200 ease-out cursor-pointer ${
                      m.active
                        ? "wdi-accent-text"
                        : "text-zinc-500 opacity-65 hover:opacity-100 dark:text-zinc-400"
                    }`}
                  >
                    <span className="text-[8px] font-bold uppercase tracking-wider">
                      {m.label}
                    </span>
                    <span
                      className={`mt-1 tabular-nums ${
                        m.active
                          ? "text-[15px] font-extrabold"
                          : "text-[13px] font-bold"
                      }`}
                    >
                      {m.num}
                    </span>
                    <span
                      className={`mt-1 h-1 w-1 rounded-full ${
                        m.active ? "wdi-accent-bg" : "bg-transparent"
                      }`}
                    />
                  </button>
                ))}
              </div>

              {/* Griglia mensile senza bordi né giorni fuori mese */}
              <div className="min-w-0 flex-1">
                <div className="grid grid-cols-7 text-center text-[8.5px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400/80">
                  {WEEKDAY_SHORT.map((d, idx) => (
                    <span key={idx}>{d}</span>
                  ))}
                </div>

                <div className="mt-2 min-h-57 overflow-hidden px-0.5 pt-0.5 pb-1.5">
                  <AnimatePresence mode="wait" initial={false} custom={navDirection}>
                    <motion.div
                      key={periodKey}
                      custom={navDirection}
                      variants={periodVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="grid grid-cols-7 gap-y-2 text-center"
                    >
                      {monthDays.map((cell) => {
                        if (!cell.inMonth) {
                          return (
                            <div
                              key={cell.iso}
                              aria-hidden="true"
                              className="h-7.5"
                            />
                          );
                        }
                        const isToday = cell.iso === todayIso;
                        const isSelected = cell.iso === selectedIso;
                        const hasEvents = (eventsCountByDate.get(cell.iso) ?? 0) > 0;

                        return (
                          <div
                            key={cell.iso}
                            className="relative flex h-7.5 items-center justify-center"
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectDate(cell.iso)}
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] tabular-nums transition cursor-pointer ${
                                isSelected
                                  ? "bg-zinc-950 font-extrabold text-white shadow-xs dark:bg-white dark:text-zinc-950"
                                  : isToday
                                  ? "wdi-accent-text font-extrabold ring-1 ring-current/45 hover:bg-black/6 dark:hover:bg-white/10"
                                  : "font-semibold text-zinc-800 hover:bg-black/6 dark:text-zinc-100 dark:hover:bg-white/10"
                              }`}
                            >
                              {cell.date.getDate()}
                            </button>
                            {hasEvents && (
                              <span className="wdi-accent-bg pointer-events-none absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full" />
                            )}
                          </div>
                        );
                      })}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 pt-2">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => stepWeek(-1)}
                  aria-label="Settimana precedente"
                  title="Settimana precedente"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold text-zinc-500 transition hover:bg-black/6 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
                >
                  ‹
                </button>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {isTodaySelected
                    ? "Questa settimana"
                    : formatShortItalianDate(selectedIso)}
                </span>
                <button
                  type="button"
                  onClick={() => stepWeek(1)}
                  aria-label="Settimana successiva"
                  title="Settimana successiva"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold text-zinc-500 transition hover:bg-black/6 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
                >
                  ›
                </button>
              </div>

              <div className="overflow-hidden px-0.5 py-0.5">
                <AnimatePresence mode="wait" initial={false} custom={navDirection}>
                  <motion.div
                    key={periodKey}
                    custom={navDirection}
                    variants={periodVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="grid grid-cols-7 gap-1 text-center"
                  >
                    {weekDays.map((day) => {
                      const isToday = day.iso === todayIso;
                      const isSelected = day.iso === selectedIso;
                      const evCount = eventsCountByDate.get(day.iso) ?? 0;

                      return (
                        <div
                          key={day.iso}
                          className="relative flex flex-col items-center gap-1.5 pb-1.5"
                        >
                          <span className="text-[8.5px] font-bold uppercase text-zinc-500 dark:text-zinc-400/80">
                            {day.dayName}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSelectDate(day.iso)}
                            className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] tabular-nums transition cursor-pointer ${
                              isSelected
                                ? "bg-zinc-950 font-extrabold text-white shadow-xs dark:bg-white dark:text-zinc-950"
                                : isToday
                                ? "wdi-accent-text font-extrabold ring-1 ring-current/45 hover:bg-black/6 dark:hover:bg-white/10"
                                : "font-semibold text-zinc-800 hover:bg-black/6 dark:text-zinc-100 dark:hover:bg-white/10"
                            }`}
                          >
                            {day.date.getDate()}
                          </button>
                          {evCount > 0 && (
                            <span className="wdi-accent-bg pointer-events-none absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full" />
                          )}
                        </div>
                      );
                    })}
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="flex items-center justify-between px-1.5 text-[10px]">
                <span className="font-medium text-zinc-500 dark:text-zinc-400">
                  {isTodaySelected ? "Oggi" : formatShortItalianDate(selectedIso)}
                </span>
                <span className="font-bold wdi-accent-text tabular-nums">
                  {eventsCountByDate.get(selectedIso) ?? 0} eventi
                </span>
              </div>
            </div>
          )}
        </div>

        {/* COLONNA DESTRA: Agenda pulita con orario a sinistra e dettagli a destra */}
        <div className="flex min-w-0 flex-col">
          {google.authenticated && (showSearch || isSearching) && !showCreateForm && (
            <div className="relative mb-2">
              <svg
                className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 opacity-50"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                viewBox="0 0 24 24"
              >
                <circle cx="11" cy="11" r="6.5" />
                <path strokeLinecap="round" d="m19.5 19.5-3.6-3.6" />
              </svg>
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setSearchQuery("");
                    setShowSearch(false);
                  }
                }}
                placeholder="Cerca eventi..."
                aria-label="Cerca eventi nel calendario"
                className="w-full rounded-full bg-black/6 py-1.5 pl-7 pr-7 text-[10.5px] font-medium outline-none transition placeholder:opacity-55 focus:bg-black/10 dark:bg-white/8 dark:focus:bg-white/12"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setShowSearch(false);
                }}
                aria-label="Chiudi ricerca eventi"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold opacity-55 hover:opacity-100 cursor-pointer"
              >
                ×
              </button>
            </div>
          )}

          {createSuccess && (
            <div className="mb-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
              {createSuccess}
            </div>
          )}

          {/* FORM CREAZIONE / MODIFICA RAPIDA EVENTO */}
          {google.authenticated && showCreateForm && (
            <form
              onSubmit={handleCreateSubmit}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setShowCreateForm(false);
                }
              }}
              className="mb-2 space-y-1.5 rounded-xl border wdi-accent-border-strong bg-white/85 p-2 shadow-2xs dark:bg-zinc-900/90"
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
                  className="min-w-0 flex-1 rounded-lg border border-black/10 bg-black/3 px-1.5 py-0.5 text-[9.5px] font-medium outline-none dark:border-white/15 dark:bg-white/5"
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
                    className="w-18.5 shrink-0 rounded-lg border border-black/10 bg-black/3 px-1.5 py-0.5 text-[9.5px] font-semibold tabular-nums outline-none dark:border-white/15 dark:bg-white/5"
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
              <form onSubmit={handleSave} className="mt-2 flex flex-col gap-1.5">
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="Client ID (...apps.googleusercontent.com)"
                  className="w-full rounded-lg border wdi-accent-border-strong bg-white px-2 py-1 text-[10px] outline-none dark:bg-zinc-900"
                />
                <input
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder="Client Secret (GOCSPX-...)"
                  className="w-full rounded-lg border wdi-accent-border-strong bg-white px-2 py-1 text-[10px] outline-none dark:bg-zinc-900"
                />
                <button
                  type="submit"
                  disabled={!clientId.trim() || google.authInProgress}
                  className="rounded-lg wdi-accent-solid px-2.5 py-1 text-[10px] font-semibold shadow-sm transition disabled:opacity-40 cursor-pointer"
                >
                  Salva e Connetti
                </button>
                {google.lastError && (
                  <span className="line-clamp-1 text-[9px] text-rose-500">
                    {google.lastError}
                  </span>
                )}
              </form>
            ) : (
              <div className="flex flex-col items-start gap-2 pt-3">
                <p className="w-full truncate text-[10.5px] opacity-70">
                  {google.configuredClientIdPreview
                    ? `ID: ${google.configuredClientIdPreview}`
                    : "Collega account Google."}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onConnect}
                    disabled={google.authInProgress}
                    className="rounded-lg wdi-accent-solid px-2.5 py-1 text-[10px] font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {google.authInProgress ? "Browser..." : "Connetti"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowConfig(true)}
                    className="rounded-lg bg-black/6 px-2 py-1 text-[10px] font-medium opacity-80 hover:opacity-100 dark:bg-white/10 cursor-pointer"
                  >
                    Modifica
                  </button>
                </div>
                {google.lastError && (
                  <span className="line-clamp-1 text-[9px] text-rose-500">
                    {google.lastError}
                  </span>
                )}
              </div>
            )
          ) : displayedEvents.length === 0 ? (
            !showCreateForm && (
              <div className="flex min-h-36 flex-col items-center justify-center gap-2 px-2 py-4 text-center">
                <div className="text-[11px] opacity-60">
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
                    className="wdi-accent-chip wdi-accent-chip-hover rounded-full px-2.5 py-1 text-[10px] font-semibold cursor-pointer"
                  >
                    + Nuovo evento
                  </button>
                )}
              </div>
            )
          ) : (
            <div
              className={`${
                showCreateForm ? "max-h-22" : "max-h-54"
              } space-y-2 overflow-y-auto pr-0.5`}
            >
              {displayedEvents.map((ev) => {
                const { start, end } = parseTimeParts(ev);
                const metaParts: string[] = [];
                if (isSearching) {
                  metaParts.push(formatShortItalianDate(ev.dateIso));
                }
                if (ev.meetLink) {
                  metaParts.push("Google Meet");
                }
                if (hasMultipleCalendars && ev.calendarName) {
                  metaParts.push(ev.calendarName);
                }
                const metaLine = metaParts.join(" · ");

                return (
                  <div
                    key={ev.id}
                    onClick={() => onOpenUrl(ev.meetLink || ev.htmlLink)}
                    className={`group grid grid-cols-[42px_minmax(0,1fr)] items-start gap-2.5 rounded-xl px-1.5 py-1.5 transition wdi-accent-row-hover cursor-pointer ${
                      ev.isPast && !isSearching ? "opacity-50" : ""
                    }`}
                  >
                    {/* Colonna orari impilati */}
                    <div className="shrink-0 leading-tight tabular-nums">
                      <div className="text-[11px] font-bold wdi-accent-text">
                        {start}
                      </div>
                      {end && (
                        <div className="mt-0.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400/80">
                          {end}
                        </div>
                      )}
                    </div>

                    {/* Colonna titolo + metadati */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-[12px] font-bold leading-tight text-zinc-950 wdi-group-hover-accent-text dark:text-white">
                          {ev.title}
                        </span>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex shrink-0 items-center gap-0.5"
                        >
                          {onUpdateEvent && (
                            <button
                              type="button"
                              onClick={() => handleStartEditEvent(ev)}
                              title="Modifica evento"
                              className="rounded px-1 py-0.2 text-[8.5px] font-bold opacity-0 transition wdi-accent-soft-hover group-hover:opacity-85 hover:opacity-100! cursor-pointer"
                            >
                              ✎
                            </button>
                          )}
                          {onDeleteEvent &&
                            (confirmDeleteId === ev.id ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteConfirm(ev.id, ev.calendarId)
                                }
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
                                className="rounded px-1 py-0.2 text-[9px] font-bold text-rose-500 opacity-0 transition hover:bg-rose-500/20 group-hover:opacity-85 hover:opacity-100! cursor-pointer"
                              >
                                ×
                              </button>
                            ))}
                        </div>
                      </div>

                      {metaLine && (
                        <div className="mt-1 flex min-w-0 items-center gap-1 text-[10px] font-medium leading-tight text-zinc-500 dark:text-zinc-400">
                          {ev.meetLink ? (
                            <svg
                              className="h-2.5 w-2.5 shrink-0 opacity-75"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"
                              />
                              <circle cx="12" cy="11" r="2" />
                            </svg>
                          ) : (
                            hasMultipleCalendars && (
                              <span
                                style={{
                                  backgroundColor:
                                    ev.calendarColor || "var(--wdi-accent)",
                                }}
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                              />
                            )
                          )}
                          <span className="truncate">{metaLine}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
