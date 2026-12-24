import type { CalendarEventItem } from "../types/plugins";

export const WEEKDAY_SHORT = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"];
export const WEEKDAY_MED = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

export interface MonthRailItem {
  offset: number;
  date: Date;
  label: string;
  num: string;
  active: boolean;
}

export interface MonthGridCell {
  date: Date;
  iso: string;
  inMonth: boolean;
}

export interface WeekDayCell {
  date: Date;
  iso: string;
  dayName: string;
}

export function isEventOnDate(ev: CalendarEventItem, iso: string): boolean {
  const start = ev.dateIso;
  const end = ev.endDateIso || ev.dateIso;
  return Boolean(start && iso >= start && iso <= end);
}

export function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function enumerateIsoRange(startIso: string, endIso: string): string[] {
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

export function getNextRoundedHalfHour(base: Date): string {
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

export function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatShortItalianDate(iso: string): string {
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

export function getMondayOfWeek(base: Date): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export function parseTimeParts(ev: CalendarEventItem): { start: string; end: string } {
  if (ev.isAllDay) {
    return { start: "Tutto", end: "giorno" };
  }
  const parts = ev.timeRange.split(" - ").map((s) => s.trim()).filter(Boolean);
  return {
    start: parts[0] || ev.timeRange,
    end: parts[1] || "",
  };
}

export function buildMonthRail(cursorDate: Date): MonthRailItem[] {
  const shortFmt = new Intl.DateTimeFormat("it-IT", { month: "short" });
  return [-1, 0, 1].map((offset) => {
    const d = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + offset, 1);
    const label = shortFmt.format(d).replace(".", "").toUpperCase().slice(0, 3);
    const num = String(d.getMonth() + 1).padStart(2, "0");
    return { offset, date: d, label, num, active: offset === 0 };
  });
}

export function buildMonthGridCells(cursorDate: Date): MonthGridCell[] {
  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: MonthGridCell[] = [];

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
}

export function buildWeekDays(cursorDate: Date): WeekDayCell[] {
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
}

export function filterDisplayedCalendarEvents(
  events: CalendarEventItem[],
  opts: {
    selectedIso: string;
    isTodaySelected: boolean;
    showPastEvents: boolean;
    maxItems: number;
    searchQuery: string;
  }
): CalendarEventItem[] {
  const trimmedSearch = opts.searchQuery.trim().toLowerCase();
  if (trimmedSearch.length > 0) {
    return events
      .filter((e) => {
        const hay = `${e.title} ${e.timeRange} ${e.calendarName || ""} ${e.dateIso}`.toLowerCase();
        return hay.includes(trimmedSearch);
      })
      .slice(0, Math.max(opts.maxItems, 8));
  }
  const dayEvents = events.filter((e) => isEventOnDate(e, opts.selectedIso));
  const filtered =
    opts.isTodaySelected && !opts.showPastEvents
      ? dayEvents.filter((e) => !e.isPast)
      : dayEvents;
  return filtered.slice(0, opts.maxItems);
}
