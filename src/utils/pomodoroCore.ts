import type {
  CalendarEventItem,
  NoteItem,
  PomodoroFocusTarget,
  PomodoroPhase,
} from "../types/plugins";

export const EYE_BREAK_INTERVAL_SECONDS = 20 * 60;
export const EYE_BREAK_DURATION_SECONDS = 20;
export const EYE_BREAK_MIN_REMAINING_SECONDS = 30;

export interface ResolvedPomodoroTarget {
  mode: "auto" | "none" | "todo" | "event";
  title: string;
  subtitle: string;
  isEvent: boolean;
  isFreeFocus: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Convalida un target Focus deserializzato da `localStorage`.
 */
export function normalizePomodoroTarget(raw: unknown): PomodoroFocusTarget {
  if (!isPlainObject(raw) || typeof raw.kind !== "string") {
    return { kind: "auto" };
  }
  if (raw.kind === "none") {
    return { kind: "none" };
  }
  if (raw.kind === "todo" && typeof raw.id === "string" && raw.id.trim()) {
    return { kind: "todo", id: raw.id.trim() };
  }
  if (
    raw.kind === "event" &&
    typeof raw.id === "string" &&
    raw.id.trim() &&
    typeof raw.title === "string" &&
    raw.title.trim()
  ) {
    const timeRange =
      typeof raw.timeRange === "string" ? raw.timeRange.trim().slice(0, 48) : "";
    return {
      kind: "event",
      id: raw.id.trim(),
      title: raw.title.trim().slice(0, 80),
      timeRange,
    };
  }
  return { kind: "auto" };
}

/**
 * Seleziona gli eventi Google Calendar non passati validi nella data `todayIso`,
 * dando priorità agli eventi con orario rispetto ai "tutto il giorno".
 */
export function pickTodayCalendarEvents(
  events: CalendarEventItem[],
  todayIso: string,
  limit: number = 8
): CalendarEventItem[] {
  if (!Array.isArray(events) || !todayIso || limit <= 0) return [];
  return events
    .filter((ev) => {
      if (ev.isPast) return false;
      const start = ev.dateIso;
      const end = ev.endDateIso || ev.dateIso;
      return Boolean(start && todayIso >= start && todayIso <= end);
    })
    .slice()
    .sort((a, b) => {
      if (a.isAllDay !== b.isAllDay) return a.isAllDay ? 1 : -1;
      if (a.startsInMinutes !== null && b.startsInMinutes !== null) {
        return a.startsInMinutes - b.startsInMinutes;
      }
      if (a.startsInMinutes !== null) return -1;
      if (b.startsInMinutes !== null) return 1;
      return a.timeRange.localeCompare(b.timeRange);
    })
    .slice(0, limit);
}

/**
 * Risolve titolo e sottotitolo da mostrare nella riga Target Focus del Timer Pomodoro.
 */
export function resolvePomodoroTargetDisplay(
  target: PomodoroFocusTarget,
  noteItems: NoteItem[],
  todayEvents: CalendarEventItem[]
): ResolvedPomodoroTarget {
  const activeTodos = Array.isArray(noteItems)
    ? noteItems.filter((i) => i.isTodo && !i.done)
    : [];

  if (target.kind === "none") {
    return {
      mode: "none",
      title: "Focus libero",
      subtitle: "Nessun elemento collegato · clicca per cambiare",
      isEvent: false,
      isFreeFocus: true,
    };
  }

  if (target.kind === "event") {
    const live = Array.isArray(todayEvents)
      ? todayEvents.find((ev) => ev.id === target.id)
      : undefined;
    if (live) {
      const span = live.isAllDay ? "Tutto il giorno" : live.timeRange;
      return {
        mode: "event",
        title: live.title,
        subtitle: span ? `${span} · Google Calendar` : "Evento Google Calendar",
        isEvent: true,
        isFreeFocus: false,
      };
    }
    return {
      mode: "event",
      title: target.title,
      subtitle: target.timeRange
        ? `${target.timeRange} · Google Calendar`
        : "Evento Google Calendar",
      isEvent: true,
      isFreeFocus: false,
    };
  }

  if (target.kind === "todo") {
    const chosen = activeTodos.find((t) => t.id === target.id);
    if (chosen) {
      const tagLabel =
        chosen.tag && chosen.tag !== "none"
          ? `${chosen.tag.charAt(0).toUpperCase()}${chosen.tag.slice(1)} · `
          : "";
      return {
        mode: "todo",
        title: chosen.text,
        subtitle: `${tagLabel}To-Do collegato · clicca per cambiare`,
        isEvent: false,
        isFreeFocus: false,
      };
    }
    if (activeTodos.length > 0) {
      return {
        mode: "auto",
        title: activeTodos[0].text,
        subtitle: "Precedente completato · primo To-Do attivo",
        isEvent: false,
        isFreeFocus: false,
      };
    }
    return {
      mode: "auto",
      title: "Nessun To-Do attivo",
      subtitle: "Clicca per scegliere un task o evento",
      isEvent: false,
      isFreeFocus: false,
    };
  }

  if (activeTodos.length > 0) {
    return {
      mode: "auto",
      title: activeTodos[0].text,
      subtitle: "Automatico dalle Note · clicca per cambiare",
      isEvent: false,
      isFreeFocus: false,
    };
  }

  return {
    mode: "auto",
    title: "Nessun To-Do attivo",
    subtitle: "Clicca per scegliere un task o evento",
    isEvent: false,
    isFreeFocus: false,
  };
}

/**
 * Calcola il numero di milestone Eye Break (regola 20-20-20) dovuta in una sessione Focus.
 * Restituisce `null` se fuori dalla fase Focus, sotto i 20m trascorsi, già confermata
 * oppure negli ultimi 30s prima della fine della sessione.
 */
export function getEyeBreakDueMilestone(
  phase: PomodoroPhase,
  totalSeconds: number,
  secondsLeft: number,
  lastAcknowledgedMilestone: number
): number | null {
  if (phase !== "focus") return null;
  if (
    !Number.isFinite(totalSeconds) ||
    !Number.isFinite(secondsLeft) ||
    totalSeconds <= 0
  ) {
    return null;
  }
  if (secondsLeft < EYE_BREAK_MIN_REMAINING_SECONDS) {
    return null;
  }
  const elapsed = Math.max(0, totalSeconds - secondsLeft);
  const milestone = Math.floor(elapsed / EYE_BREAK_INTERVAL_SECONDS);
  if (milestone <= 0 || milestone <= lastAcknowledgedMilestone) {
    return null;
  }
  return milestone;
}

export function formatEyeBreakRemaining(secondsLeft: number): string {
  const safe = Number.isFinite(secondsLeft)
    ? Math.max(0, Math.ceil(secondsLeft))
    : 0;
  return `${safe}s`;
}
