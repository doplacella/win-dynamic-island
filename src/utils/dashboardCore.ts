import type {
  CalendarEventItem,
  CustomLauncherItem,
  CustomLauncherKind,
  DashboardPreferences,
  DashboardProfile,
  NoteItem,
  PluginId,
  WhatsAppMessageItem,
} from "../types/plugins";

export const MAX_CUSTOM_LAUNCHER_ITEMS = 16;
export const LAUNCHER_SINGLE_ROW_MAX = 8;
export const LAUNCHER_CAROUSEL_VISIBLE = 7;

export interface LauncherFanMetrics {
  tilePx: number;
  iconPx: number;
  overlapPx: number;
}

export interface LauncherFanTransform {
  zIndex: number;
  rotateDeg: number;
  translateX: number;
  translateY: number;
  scale: number;
}

export interface DayProgressResult {
  percent: number;
  phase: "before" | "active" | "after";
  remainingLabel: string;
  hint: string;
  rangeLabel: string;
}

export interface LauncherShortcut {
  id: PluginId;
  label: string;
  accentBg: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatHour(hour: number): string {
  const safe = Math.floor(clamp(hour, 0, 23));
  return `${safe < 10 ? "0" : ""}${safe}:00`;
}

function formatMinutesSpan(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Valida e normalizza le preferenze Dashboard garantendo sempre `endHour > startHour`.
 */
export function normalizeDashboardPrefs(
  raw: unknown,
  fallback: DashboardPreferences
): DashboardPreferences {
  if (!isPlainRecord(raw)) {
    return { ...fallback };
  }

  const activeProfile: DashboardProfile =
    raw.activeProfile === "personal" || raw.activeProfile === "work"
      ? raw.activeProfile
      : fallback.activeProfile;

  const parseHour = (val: unknown, fb: number): number =>
    typeof val === "number" && Number.isFinite(val)
      ? Math.round(clamp(val, 0, 23))
      : fb;

  const normalizeSpan = (
    startVal: unknown,
    endVal: unknown,
    fbStart: number,
    fbEnd: number
  ): [number, number] => {
    const start = Math.round(clamp(parseHour(startVal, fbStart), 0, 22));
    const endRaw = parseHour(endVal, fbEnd);
    const end = Math.round(clamp(Math.max(start + 1, endRaw), 1, 23));
    return [start, end];
  };

  const [workStartHour, workEndHour] = normalizeSpan(
    raw.workStartHour,
    raw.workEndHour,
    fallback.workStartHour,
    fallback.workEndHour
  );
  const [personalStartHour, personalEndHour] = normalizeSpan(
    raw.personalStartHour,
    raw.personalEndHour,
    fallback.personalStartHour,
    fallback.personalEndHour
  );

  const result: DashboardPreferences = {
    activeProfile,
    workStartHour,
    workEndHour,
    personalStartHour,
    personalEndHour,
  };
  if (Array.isArray(raw.customLauncherItems)) {
    result.customLauncherItems = sanitizeCustomLauncherItems(
      raw.customLauncherItems
    );
  } else if (Array.isArray(fallback.customLauncherItems)) {
    result.customLauncherItems = sanitizeCustomLauncherItems(
      fallback.customLauncherItems
    );
  }
  return result;
}

export function inferLauncherLabelFromPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed) return "App";
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const host = new URL(trimmed).hostname.replace(/^www\./i, "");
      if (host) return host;
    } catch {
      // Fallback sul percorso grezzo
    }
  }
  const parts = trimmed.split(/[\\/]+/).filter(Boolean);
  const last = parts[parts.length - 1] ?? trimmed;
  const stem = last.replace(/\.(exe|lnk|bat|cmd|url|msc)$/i, "").trim();
  return stem || last || "App";
}

export function sanitizeCustomLauncherItems(
  raw: unknown
): CustomLauncherItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomLauncherItem[] = [];

  for (const entry of raw) {
    if (!isPlainRecord(entry)) continue;
    const rawPath = typeof entry.path === "string" ? entry.path.trim() : "";
    if (!rawPath || /[\u0000\r\n]/.test(rawPath)) continue;

    // Blocca schemi URL pericolosi mantenendo percorsi Windows (es. C:\...)
    if (/^[a-zA-Z][a-zA-Z0-9+.-]{1,}:/.test(rawPath) && !/^https?:\/\//i.test(rawPath)) {
      continue;
    }

    const dedupeKey = rawPath.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const kind: CustomLauncherKind = /^https?:\/\//i.test(rawPath)
      ? "url"
      : entry.kind === "folder" || entry.kind === "file" || entry.kind === "app"
      ? entry.kind
      : "app";

    const label =
      typeof entry.label === "string" && entry.label.trim()
        ? entry.label.trim().slice(0, 24)
        : inferLauncherLabelFromPath(rawPath).slice(0, 24);
    const id =
      typeof entry.id === "string" && entry.id.trim()
        ? entry.id.trim()
        : `custom-${out.length + 1}`;

    out.push({ id, label, path: rawPath, kind });
    if (out.length >= MAX_CUSTOM_LAUNCHER_ITEMS) break;
  }

  return out;
}

/**
 * Calcola il progresso della fascia giornaliera corrente (`Lavoro` o `Personale`).
 */
export function computeDayProgress(
  nowMinutes: number,
  startHour: number,
  endHour: number
): DayProgressResult {
  const safeNow = Number.isFinite(nowMinutes) ? clamp(nowMinutes, 0, 1439) : 0;
  const safeStartH = Number.isFinite(startHour)
    ? Math.round(clamp(startHour, 0, 22))
    : 9;
  const safeEndH = Number.isFinite(endHour)
    ? Math.round(clamp(Math.max(safeStartH + 1, endHour), safeStartH + 1, 23))
    : Math.max(safeStartH + 1, 18);

  const startMins = safeStartH * 60;
  const endMins = safeEndH * 60;
  const rangeLabel = `${formatHour(safeStartH)} - ${formatHour(safeEndH)}`;

  if (safeNow < startMins) {
    const waitMins = startMins - safeNow;
    return {
      percent: 0,
      phase: "before",
      remainingLabel: `Inizio tra ${formatMinutesSpan(waitMins)}`,
      hint: "Prepara le priorità della giornata.",
      rangeLabel,
    };
  }

  if (safeNow >= endMins) {
    return {
      percent: 100,
      phase: "after",
      remainingLabel: "Giornata conclusa",
      hint: "Ottimo lavoro, tempo di staccare.",
      rangeLabel,
    };
  }

  const elapsed = safeNow - startMins;
  const span = Math.max(60, endMins - startMins);
  const remaining = endMins - safeNow;
  const percent = Math.round(clamp((elapsed / span) * 100, 0, 100));

  let hint = "Buon ritmo, resta concentrato.";
  if (percent < 25) {
    hint = "Avvio giornata: chiudi prima i task chiave.";
  } else if (percent < 60) {
    hint = "Fai una breve pausa per mantenere il focus.";
  } else if (percent < 85) {
    hint = "Ultime ore: verifica le scadenze aperte.";
  } else {
    hint = "Chiusura vicina: prepara la lista di domani.";
  }

  return {
    percent,
    phase: "active",
    remainingLabel: `${formatMinutesSpan(remaining)} rimasti`,
    hint,
    rangeLabel,
  };
}

/**
 * Seleziona i prossimi eventi non ancora passati dando priorità a quelli odierni.
 */
export function pickDashboardMeetings(
  events: CalendarEventItem[],
  todayIso: string,
  limit: number = 2
): CalendarEventItem[] {
  if (!Array.isArray(events) || limit <= 0) return [];

  return events
    .filter((ev) => !ev.isPast)
    .slice()
    .sort((a, b) => {
      const aToday = a.dateIso === todayIso ? 0 : 1;
      const bToday = b.dateIso === todayIso ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      const dateCmp = a.dateIso.localeCompare(b.dateIso);
      if (dateCmp !== 0) return dateCmp;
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
 * Seleziona i To-Do attivi dando priorità ai fissati e al tag affine al profilo attivo.
 */
export function pickDashboardTodos(
  items: NoteItem[],
  profile: DashboardProfile,
  limit: number = 2
): NoteItem[] {
  if (!Array.isArray(items) || limit <= 0) return [];

  const scoreTag = (item: NoteItem): number => {
    const tag = item.tag ?? "none";
    if (profile === "work") {
      if (tag === "urgente") return 0;
      if (tag === "lavoro") return 1;
      if (tag === "none") return 2;
      return 3;
    }
    if (tag === "personale") return 0;
    if (tag === "urgente") return 1;
    if (tag === "none") return 2;
    return 3;
  };

  return items
    .filter((n) => n.isTodo && !n.done)
    .slice()
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const tagDiff = scoreTag(a) - scoreTag(b);
      if (tagDiff !== 0) return tagDiff;
      return b.createdAtUnix - a.createdAtUnix;
    })
    .slice(0, limit);
}

/**
 * Seleziona i messaggi più recenti dando priorità ai non letti.
 */
export function pickDashboardMessages(
  items: WhatsAppMessageItem[],
  limit: number = 2
): WhatsAppMessageItem[] {
  if (!Array.isArray(items) || limit <= 0) return [];

  return items
    .slice()
    .sort((a, b) => {
      if (a.unread !== b.unread) return a.unread ? -1 : 1;
      return b.timestampUnix - a.timestampUnix;
    })
    .slice(0, limit);
}

/**
 * Formatta un countdown Pomodoro in `MM:SS` con clamping a zero.
 */
export function formatPomodoroClock(secondsLeft: number): string {
  const safe = Number.isFinite(secondsLeft) ? Math.max(0, Math.floor(secondsLeft)) : 0;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
}

/**
 * Restituisce 5 scorciatoie widget contestuali al profilo Dashboard selezionato.
 */
export function getLauncherShortcuts(profile: DashboardProfile): LauncherShortcut[] {
  if (profile === "personal") {
    return [
      { id: "media", label: "Media", accentBg: "bg-rose-500/20 text-rose-600 dark:text-rose-300" },
      { id: "weather", label: "Meteo", accentBg: "bg-sky-500/20 text-sky-600 dark:text-sky-300" },
      { id: "whatsapp", label: "Contatti", accentBg: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" },
      { id: "screenshot", label: "Screenshot", accentBg: "bg-amber-500/20 text-amber-600 dark:text-amber-300" },
      { id: "clipboard", label: "Appunti", accentBg: "bg-indigo-500/20 text-indigo-600 dark:text-indigo-300" },
    ];
  }

  return [
    { id: "calendar", label: "Calendar", accentBg: "bg-sky-500/20 text-sky-600 dark:text-sky-300" },
    { id: "drive", label: "Drive", accentBg: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" },
    { id: "notes", label: "Focus", accentBg: "bg-amber-500/20 text-amber-600 dark:text-amber-300" },
    { id: "filetools", label: "File", accentBg: "bg-indigo-500/20 text-indigo-600 dark:text-indigo-300" },
    { id: "sysmon", label: "Sistema", accentBg: "bg-cyan-500/20 text-cyan-600 dark:text-cyan-300" },
  ];
}

/**
 * Avanza o arretra l'offset del carosello circolare del Launcher gestendo
 * valori negativi, non finiti e wrapping modulo `total`.
 */
export function stepLauncherCarouselOffset(
  currentOffset: number,
  delta: number,
  total: number
): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const safeTotal = Math.floor(total);
  const safeCurrent = Number.isFinite(currentOffset) ? Math.trunc(currentOffset) : 0;
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((safeCurrent + safeDelta) % safeTotal) + safeTotal) % safeTotal;
}

/**
 * Estrae una finestra contigua circolare di massimo `maxVisible` elementi
 * per mantenere il ventaglio Launcher sempre su una singola riga.
 */
export function sliceLauncherCarousel<T>(
  items: T[],
  offset: number,
  maxVisible: number = LAUNCHER_CAROUSEL_VISIBLE
): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const cap = Number.isFinite(maxVisible) ? Math.max(1, Math.floor(maxVisible)) : LAUNCHER_CAROUSEL_VISIBLE;
  if (items.length <= cap) {
    return items.slice();
  }
  const start = stepLauncherCarouselOffset(offset, 0, items.length);
  const out: T[] = [];
  for (let i = 0; i < cap; i++) {
    out.push(items[(start + i) % items.length]);
  }
  return out;
}

/**
 * Distribuisce gli elementi del Launcher su 1 riga sovrapposta (fino a 8)
 * oppure su 2 righe bilanciate (helper legacy mantenuto per compatibilità).
 */
export function splitLauncherRows<T>(items: T[]): T[][] {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (items.length <= LAUNCHER_SINGLE_ROW_MAX) {
    return [items];
  }
  const topCount = Math.ceil(items.length / 2);
  return [items.slice(0, topCount), items.slice(topCount)];
}

/**
 * Calcola dimensioni delle card e sovrapposizione orizzontale per il Launcher a ventaglio.
 */
export function computeLauncherFanMetrics(
  rowCount: number,
  isTwoRowMode: boolean,
  containerWidthPx: number = 316
): LauncherFanMetrics {
  const tilePx = isTwoRowMode ? 42 : 46;
  const iconPx = isTwoRowMode ? 28 : 30;
  if (rowCount <= 1) {
    return { tilePx, iconPx, overlapPx: 0 };
  }
  const baseOverlap = isTwoRowMode ? 10 : 12;
  const maxOverlap = isTwoRowMode ? 18 : 22;
  const safeWidth = Math.max(tilePx + 8, containerWidthPx);
  const neededOverlap = (rowCount * tilePx - safeWidth) / (rowCount - 1);
  const overlapPx = Math.round(
    clamp(Math.max(baseOverlap, neededOverlap), baseOverlap, maxOverlap)
  );
  return { tilePx, iconPx, overlapPx };
}

/**
 * Calcola profondità (z-index), leggera inclinazione e scala di ogni card nel ventaglio Launcher.
 */
export function getLauncherFanTransform(
  index: number,
  total: number,
  hoveredIndex: number | null
): LauncherFanTransform {
  if (total <= 1) {
    return {
      zIndex: hoveredIndex === index ? 50 : 20,
      rotateDeg: 0,
      translateX: 0,
      translateY: hoveredIndex === index ? -4 : 0,
      scale: hoveredIndex === index ? 1.14 : 1.04,
    };
  }

  const centerIdx = Math.floor(total / 2);
  const centerSpan = Math.max(1, Math.max(centerIdx, total - 1 - centerIdx));
  const offsetFromCenter = index - centerIdx;
  const distFromCenter = Math.abs(offsetFromCenter);
  const baseRotate =
    Math.round(((offsetFromCenter / centerSpan) * 3.5) * 10) / 10;
  const baseTranslateY =
    Math.round(Math.min(4, distFromCenter * 1.1) * 10) / 10;

  if (hoveredIndex === null) {
    return {
      zIndex: 20 - Math.min(18, distFromCenter * 2),
      rotateDeg: baseRotate,
      translateX: 0,
      translateY: baseTranslateY,
      scale: Math.round(Math.max(0.92, 1.05 - distFromCenter * 0.03) * 100) / 100,
    };
  }

  if (index === hoveredIndex) {
    return {
      zIndex: 50,
      rotateDeg: 0,
      translateX: 0,
      translateY: -4,
      scale: 1.14,
    };
  }

  const offsetFromHover = index - hoveredIndex;
  const dir = offsetFromHover < 0 ? -1 : 1;
  const distFromHover = Math.abs(offsetFromHover);
  const pushPx = distFromHover === 1 ? 6 : 3;

  return {
    zIndex: 20 - Math.min(18, distFromHover * 2),
    rotateDeg: baseRotate,
    translateX: dir * pushPx,
    translateY: baseTranslateY,
    scale: Math.round(Math.max(0.9, 0.99 - distFromHover * 0.02) * 100) / 100,
  };
}
