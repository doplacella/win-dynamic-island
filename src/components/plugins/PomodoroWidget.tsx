import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  POMODORO_MAX_MINUTES,
  POMODORO_MIN_MINUTES,
  clampPomodoroMinutes,
} from "../../hooks/usePomodoro";
import {
  CalendarEventItem,
  NoteItem,
  PomodoroFocusTarget,
  PomodoroPhase,
  PomodoroPreferences,
  PomodoroState,
} from "../../types/plugins";
import {
  formatEyeBreakRemaining,
  resolvePomodoroTargetDisplay,
} from "../../utils/pomodoroCore";

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
}

const DIAL_MAX_SECONDS = POMODORO_MAX_MINUTES * 60;
const PHASE_ORDER: PomodoroPhase[] = ["focus", "shortBreak", "longBreak"];

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: "Focus",
  shortBreak: "Pausa breve",
  longBreak: "Pausa lunga",
};

const DIAL_SIZE = 128;
const DIAL_CENTER = DIAL_SIZE / 2;
const DIAL_FACE_R = 59.5;
const DIAL_ARC_R = 56;
const DIAL_TICK_OUT_R = 50.5;
const DIAL_TICK_MAJOR_IN_R = 43.5;
const DIAL_TICK_MINOR_IN_R = 46.5;

interface DialTick {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  major: boolean;
}

const DIAL_TICKS: DialTick[] = Array.from({ length: 60 }, (_, idx) => {
  const angle = -Math.PI / 2 + (idx / 60) * Math.PI * 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const major = idx % 5 === 0;
  const innerR = major ? DIAL_TICK_MAJOR_IN_R : DIAL_TICK_MINOR_IN_R;
  return {
    x1: Number((DIAL_CENTER + innerR * cos).toFixed(2)),
    y1: Number((DIAL_CENTER + innerR * sin).toFixed(2)),
    x2: Number((DIAL_CENTER + DIAL_TICK_OUT_R * cos).toFixed(2)),
    y2: Number((DIAL_CENTER + DIAL_TICK_OUT_R * sin).toFixed(2)),
    major,
  };
});

/**
 * Converte la posizione del puntatore rispetto al centro del quadrante in minuti [5, 60].
 * In modalità drag (`isDragging === true`) evita il salto 60 <-> 5 attraversando ore 12.
 */
function pointerToDialMinutes(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  prevMinutes: number,
  isDragging: boolean,
  snapFiveMinutes: boolean
): number {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;

  // 0 alle ore 12, crescente in senso orario fino a 1
  const angle = Math.atan2(dy, dx) + Math.PI / 2;
  const angle01 = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  const step = snapFiveMinutes ? 5 : 1;
  let rawMin = Math.round((angle01 * 60) / step) * step;

  if (isDragging) {
    if (rawMin === 0) {
      rawMin = prevMinutes >= 30 ? POMODORO_MAX_MINUTES : POMODORO_MIN_MINUTES;
    } else if (prevMinutes >= 45 && rawMin <= 15) {
      rawMin = POMODORO_MAX_MINUTES;
    } else if (prevMinutes <= 15 && rawMin >= 45) {
      rawMin = POMODORO_MIN_MINUTES;
    }
  } else if (rawMin === 0) {
    rawMin = prevMinutes >= 30 ? POMODORO_MAX_MINUTES : POMODORO_MIN_MINUTES;
  } else if (angle01 > 0.96) {
    rawMin = POMODORO_MAX_MINUTES;
  }

  return clampPomodoroMinutes(rawMin);
}

export const PomodoroCompact: React.FC<{ pomodoro: PomodoroState }> = ({
  pomodoro,
}) => {
  const isDirty = pomodoro.isRunning || pomodoro.secondsLeft !== pomodoro.totalSeconds;
  if (!isDirty) {
    return null;
  }

  return (
    <div className="flex items-center gap-1 text-[11px] font-semibold tabular-nums">
      <span
        className={`inline-block h-1.5 w-1.5 rounded-full ${
          pomodoro.isRunning
            ? pomodoro.phase === "focus"
              ? "animate-pulse bg-rose-500"
              : "animate-pulse bg-emerald-400"
            : "bg-amber-400"
        }`}
      />
      <span>{formatClock(pomodoro.secondsLeft)}</span>
    </div>
  );
};

interface PomodoroExpandedCardProps {
  pomodoro: PomodoroState;
  prefs: PomodoroPreferences;
  activeTaskTitle?: string | null;
  noteItems?: NoteItem[];
  todayEvents?: CalendarEventItem[];
  googleAuthenticated?: boolean;
  focusTarget?: PomodoroFocusTarget;
  onSelectFocusTarget?: (target: PomodoroFocusTarget) => void;
  eyeBreakEnabled?: boolean;
  onToggleEyeBreak?: () => void;
  eyeBreakDue?: boolean;
  eyeBreakSecondsLeft?: number | null;
  onStartEyeBreak?: () => void;
  onDismissEyeBreak?: () => void;
  onToggleRunning: () => void;
  onReset: () => void;
  onSwitchPhase: (phase: PomodoroPhase) => void;
  onSetCustomMinutes?: (minutes: number) => void;
}

export const PomodoroExpandedCard: React.FC<PomodoroExpandedCardProps> = ({
  pomodoro,
  prefs,
  activeTaskTitle = null,
  noteItems = [],
  todayEvents = [],
  googleAuthenticated = false,
  focusTarget = { kind: "auto" },
  onSelectFocusTarget,
  eyeBreakEnabled = false,
  onToggleEyeBreak,
  eyeBreakDue = false,
  eyeBreakSecondsLeft = null,
  onStartEyeBreak,
  onDismissEyeBreak,
  onToggleRunning,
  onReset,
  onSwitchPhase,
  onSetCustomMinutes,
}) => {
  const isFocusPhase = pomodoro.phase === "focus";
  const phaseColor = isFocusPhase ? "var(--wdi-accent)" : "#10b981";
  const canAdjust = Boolean(onSetCustomMinutes) && !pomodoro.isRunning;

  const dialRef = useRef<HTMLDivElement>(null);
  const targetMenuWrapRef = useRef<HTMLDivElement>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragMinutesRef = useRef<number>(clampPomodoroMinutes(pomodoro.secondsLeft / 60));
  const [dragMinutes, setDragMinutes] = useState<number | null>(null);
  const [targetMenuOpen, setTargetMenuOpen] = useState<boolean>(false);
  const isDragging = dragMinutes !== null;

  useEffect(() => {
    if (!targetMenuOpen) return;
    const handlePointerDownOutside = (e: MouseEvent) => {
      if (
        targetMenuWrapRef.current &&
        !targetMenuWrapRef.current.contains(e.target as Node)
      ) {
        setTargetMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTargetMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDownOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointerDownOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [targetMenuOpen]);

  const displayedSeconds = isDragging ? dragMinutes * 60 : pomodoro.secondsLeft;
  const displayedMinutes = isDragging
    ? dragMinutes
    : clampPomodoroMinutes(pomodoro.secondsLeft / 60);

  const dialRatio = useMemo(() => {
    return Math.min(1, Math.max(0, displayedSeconds / DIAL_MAX_SECONDS));
  }, [displayedSeconds]);

  const dialPct = dialRatio * 100;

  const knobPos = useMemo(() => {
    const angle = -Math.PI / 2 + dialRatio * Math.PI * 2;
    return {
      x: Number((DIAL_CENTER + DIAL_ARC_R * Math.cos(angle)).toFixed(2)),
      y: Number((DIAL_CENTER + DIAL_ARC_R * Math.sin(angle)).toFixed(2)),
    };
  }, [dialRatio]);

  const presetMinutes =
    pomodoro.phase === "focus"
      ? prefs.focusMinutes
      : pomodoro.phase === "shortBreak"
      ? prefs.shortBreakMinutes
      : prefs.longBreakMinutes;

  const isCustomDuration = pomodoro.totalSeconds !== presetMinutes * 60;

  const applyMinutes = useCallback(
    (next: number) => {
      const clamped = clampPomodoroMinutes(next);
      dragMinutesRef.current = clamped;
      setDragMinutes(clamped);
      onSetCustomMinutes?.(clamped);
    },
    [onSetCustomMinutes]
  );

  const handleDialPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canAdjust || e.button !== 0) return;
      const el = dialRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      const normR = dist / (rect.width / 2);

      // Consente il trascinamento su tutta la corona circolare e sul pomello
      if (normR < 0.58 || normR > 1.15) return;

      e.preventDefault();
      e.stopPropagation();

      const startMinutes = clampPomodoroMinutes(pomodoro.secondsLeft / 60);
      dragPointerIdRef.current = e.pointerId;
      dragMinutesRef.current = startMinutes;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Fallback silenzioso se la cattura puntatore non è disponibile
      }

      const next = pointerToDialMinutes(
        e.clientX,
        e.clientY,
        rect,
        startMinutes,
        false,
        e.shiftKey
      );
      dragMinutesRef.current = next;
      setDragMinutes(next);
      if (next !== startMinutes || pomodoro.secondsLeft !== next * 60) {
        onSetCustomMinutes?.(next);
      }
    },
    [canAdjust, onSetCustomMinutes, pomodoro.secondsLeft]
  );

  const handleDialPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragPointerIdRef.current !== e.pointerId) return;
      const el = dialRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (Math.hypot(e.clientX - cx, e.clientY - cy) < rect.width * 0.08) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const prev = dragMinutesRef.current;
      const next = pointerToDialMinutes(
        e.clientX,
        e.clientY,
        rect,
        prev,
        true,
        e.shiftKey
      );
      if (next !== prev) {
        applyMinutes(next);
      }
    },
    [applyMinutes]
  );

  const finishDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    dragPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignora eventuale rilascio ridondante
    }
    setDragMinutes(null);
  }, []);

  const handleDialKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!canAdjust) return;
      const step = e.shiftKey ? 5 : 1;
      let next: number | null = null;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        next = clampPomodoroMinutes(displayedMinutes + step);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        next = clampPomodoroMinutes(displayedMinutes - step);
      } else if (e.key === "Home") {
        next = POMODORO_MIN_MINUTES;
      } else if (e.key === "End") {
        next = POMODORO_MAX_MINUTES;
      }
      if (next !== null) {
        e.preventDefault();
        e.stopPropagation();
        onSetCustomMinutes?.(next);
      }
    },
    [canAdjust, displayedMinutes, onSetCustomMinutes]
  );

  const nextPhase: PomodoroPhase =
    PHASE_ORDER[(PHASE_ORDER.indexOf(pomodoro.phase) + 1) % PHASE_ORDER.length];

  const nextPhaseMinutes =
    nextPhase === "focus"
      ? prefs.focusMinutes
      : nextPhase === "shortBreak"
      ? prefs.shortBreakMinutes
      : prefs.longBreakMinutes;

  const phaseTabs: { id: PomodoroPhase; label: string; title: string }[] = [
    {
      id: "focus",
      label: `${prefs.focusMinutes}m`,
      title:
        pomodoro.phase === "focus" && isCustomDuration
          ? `Ripristina preset Focus (${prefs.focusMinutes}m)`
          : "Focus",
    },
    {
      id: "shortBreak",
      label: `${prefs.shortBreakMinutes}m`,
      title:
        pomodoro.phase === "shortBreak" && isCustomDuration
          ? `Ripristina preset Pausa breve (${prefs.shortBreakMinutes}m)`
          : "Pausa breve",
    },
    {
      id: "longBreak",
      label: `${prefs.longBreakMinutes}m`,
      title:
        pomodoro.phase === "longBreak" && isCustomDuration
          ? `Ripristina preset Pausa lunga (${prefs.longBreakMinutes}m)`
          : "Pausa lunga",
    },
  ];

  const activeTodos = useMemo(
    () => noteItems.filter((item) => item.isTodo && !item.done),
    [noteItems]
  );

  const resolvedTarget = useMemo(() => {
    if (noteItems.length > 0 || todayEvents.length > 0 || focusTarget.kind !== "auto") {
      return resolvePomodoroTargetDisplay(focusTarget, noteItems, todayEvents);
    }
    const fallbackTitle = activeTaskTitle?.trim() || "Nessun To-Do attivo";
    return {
      mode: "auto" as const,
      title: fallbackTitle,
      subtitle: activeTaskTitle?.trim()
        ? "Automatico dalle Note · clicca per cambiare"
        : "Clicca per scegliere un task o evento",
      isEvent: false,
      isFreeFocus: false,
    };
  }, [activeTaskTitle, focusTarget, noteItems, todayEvents]);

  const targetTitle = resolvedTarget.title;
  const targetSubtitle = isDragging
    ? `Durata personalizzata · ${dragMinutes}m (Shift: scatti da 5m)`
    : resolvedTarget.subtitle;

  const showTargetPicker = Boolean(onSelectFocusTarget);
  const showEyeBreakBanner = eyeBreakDue || eyeBreakSecondsLeft !== null;

  const handleChooseTarget = (next: PomodoroFocusTarget) => {
    onSelectFocusTarget?.(next);
    setTargetMenuOpen(false);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex h-full min-w-0 flex-col justify-between pl-3"
    >
      {/* Preset rapidi fase (centrati) + toggle opzionale Eye Break 20-20-20 a destra */}
      <div className="flex items-center justify-between gap-1">
        <span aria-hidden="true" className="h-6 w-6 shrink-0" />

        <div
          role="tablist"
          aria-label="Fasi Timer Pomodoro"
          className="inline-flex items-center gap-0.5 rounded-full bg-black/6 p-0.5 text-[11px] font-semibold dark:bg-white/10"
        >
          {phaseTabs.map((tab) => {
            const active = pomodoro.phase === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={tab.title}
                onClick={() => onSwitchPhase(tab.id)}
                className={`min-w-12 rounded-full px-3 py-1 tabular-nums leading-none transition cursor-pointer ${
                  active
                    ? tab.id === "focus"
                      ? "wdi-accent-solid shadow-xs"
                      : "bg-emerald-500 text-zinc-950 shadow-xs hover:bg-emerald-400"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {onToggleEyeBreak ? (
          <button
            type="button"
            onClick={onToggleEyeBreak}
            aria-pressed={eyeBreakEnabled}
            title={
              eyeBreakEnabled
                ? "Eye Break 20-20-20 attivo (clicca per disattivare)"
                : "Attiva promemoria Eye Break (20s ogni 20 min di Focus)"
            }
            aria-label="Attiva o disattiva promemoria Eye Break"
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
              eyeBreakEnabled
                ? "wdi-accent-chip"
                : "text-zinc-700 opacity-50 hover:bg-black/8 hover:opacity-90 dark:text-zinc-200 dark:hover:bg-white/12"
            }`}
          >
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
            >
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
          </button>
        ) : (
          <span aria-hidden="true" className="h-6 w-6 shrink-0" />
        )}
      </div>

      {/* Quadrante circolare centrale (scala 60m) con pomello trascinabile */}
      <div className="my-2 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={onReset}
          title={
            isCustomDuration
              ? `Azzera a ${Math.round(pomodoro.totalSeconds / 60)}m`
              : "Azzera timer"
          }
          aria-label="Azzera timer"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:bg-black/12 active:scale-95 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            viewBox="0 0 24 24"
          >
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>

        <div
          ref={dialRef}
          role="slider"
          tabIndex={canAdjust ? 0 : -1}
          aria-label="Durata timer Pomodoro in minuti"
          aria-valuemin={POMODORO_MIN_MINUTES}
          aria-valuemax={POMODORO_MAX_MINUTES}
          aria-valuenow={displayedMinutes}
          aria-valuetext={`${displayedMinutes} minuti`}
          aria-disabled={!canAdjust}
          title={
            canAdjust
              ? "Trascina il pomello sulla ghiera (5–60 min, Shift per scatti da 5m)"
              : "Metti in pausa per regolare la durata"
          }
          onPointerDown={handleDialPointerDown}
          onPointerMove={handleDialPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onKeyDown={handleDialKeyDown}
          className={`relative h-[124px] w-[124px] shrink-0 rounded-full select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${
            canAdjust
              ? isDragging
                ? "cursor-grabbing"
                : "cursor-grab"
              : "cursor-default"
          }`}
        >
          <svg
            width="124"
            height="124"
            viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}
            aria-hidden="true"
            className="block h-[124px] w-[124px] overflow-visible"
          >
            {/* Fondo circolare del quadrante adattivo al tema chiaro/scuro */}
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={DIAL_FACE_R}
              className="fill-black/5 dark:fill-white/6"
            />

            {/* Traccia base dell'arco */}
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={DIAL_ARC_R}
              fill="none"
              className="stroke-black/8 dark:stroke-white/10"
              strokeWidth="7"
            />

            {/* 60 tacche radiali (1 tacca = 1 minuto, principali ogni 5) */}
            <g stroke="currentColor" strokeLinecap="round">
              {DIAL_TICKS.map((tick, idx) => (
                <line
                  key={idx}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                  strokeWidth={tick.major ? 1.75 : 1.05}
                  strokeOpacity={tick.major ? 0.55 : 0.25}
                />
              ))}
            </g>

            {/* Arco durata residua (scala analogica 60m a partire dalle ore 12) */}
            {dialRatio > 0.002 && (
              <circle
                cx={DIAL_CENTER}
                cy={DIAL_CENTER}
                r={DIAL_ARC_R}
                fill="none"
                stroke={phaseColor}
                strokeWidth="7"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="100 100"
                strokeDashoffset={100 - dialPct}
                transform={`rotate(-90 ${DIAL_CENTER} ${DIAL_CENTER})`}
              />
            )}

            {/* Alone discreto sul pomello durante il trascinamento */}
            {isDragging && (
              <circle
                cx={knobPos.x}
                cy={knobPos.y}
                r="9"
                fill={phaseColor}
                fillOpacity="0.22"
              />
            )}

            {/* Pomello circolare trascinabile saldato alla punta dell'arco */}
            <circle
              cx={knobPos.x}
              cy={knobPos.y}
              r={isDragging ? 6.2 : 5.5}
              fill="#ffffff"
              stroke={phaseColor}
              strokeWidth={isDragging ? 2.8 : 2.4}
            />
          </svg>

          {/* Tempo residuo + comando Play/Pausa centrati nel quadrante */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleRunning}
            title={
              pomodoro.isRunning
                ? `Metti in pausa ${PHASE_LABELS[pomodoro.phase]}`
                : `Avvia ${PHASE_LABELS[pomodoro.phase]}`
            }
            aria-label={
              pomodoro.isRunning ? "Metti in pausa timer" : "Avvia timer"
            }
            className="absolute inset-0 z-10 m-auto flex h-[68px] w-[68px] flex-col items-center justify-center gap-1 rounded-full transition hover:opacity-80 active:scale-95 cursor-pointer"
          >
            <span className="text-[18px] font-bold leading-none tracking-tight tabular-nums">
              {formatClock(displayedSeconds)}
            </span>
            {pomodoro.isRunning ? (
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5"
                style={{ color: phaseColor }}
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <rect x="6" y="4" width="4.5" height="16" rx="1.2" />
                <rect x="13.5" y="4" width="4.5" height="16" rx="1.2" />
              </svg>
            ) : (
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5 translate-x-px"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M7.5 4.8a1.2 1.2 0 0 1 1.8-1l10.6 7.2a1.2 1.2 0 0 1 0 2L9.3 20.2a1.2 1.2 0 0 1-1.8-1V4.8Z" />
              </svg>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSwitchPhase(nextPhase)}
          title={`Passa a ${PHASE_LABELS[nextPhase]} (${nextPhaseMinutes}m)`}
          aria-label={`Passa a ${PHASE_LABELS[nextPhase]}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:bg-black/12 active:scale-95 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M3.5 6.4a1 1 0 0 1 1.56-.83l7.35 5.6a1 1 0 0 1 0 1.66l-7.35 5.6a1 1 0 0 1-1.56-.83V6.4Zm8.5 0a1 1 0 0 1 1.56-.83l7.35 5.6a1 1 0 0 1 0 1.66l-7.35 5.6a1 1 0 0 1-1.56-.83V6.4Z" />
          </svg>
        </button>
      </div>

      {/* Pillola discreta Eye Break 20-20-20 (visibile solo quando attiva/scaduta) */}
      {showEyeBreakBanner && (
        <div
          role="status"
          aria-live="polite"
          className="mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-[10px] text-emerald-900 dark:text-emerald-200"
        >
          <div className="flex min-w-0 items-center gap-1.5 font-semibold">
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
            >
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
            <span className="truncate">
              {eyeBreakSecondsLeft !== null
                ? `Guarda lontano · ${formatEyeBreakRemaining(eyeBreakSecondsLeft)}`
                : "Pausa occhi · guarda lontano 20s"}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {eyeBreakSecondsLeft === null && onStartEyeBreak && (
              <button
                type="button"
                onClick={onStartEyeBreak}
                className="rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950 transition hover:bg-emerald-400 cursor-pointer"
              >
                20s
              </button>
            )}
            {onDismissEyeBreak && (
              <button
                type="button"
                onClick={onDismissEyeBreak}
                aria-label="Chiudi promemoria pausa occhi"
                title="Chiudi promemoria"
                className="flex h-4 w-4 items-center justify-center rounded text-[11px] font-bold opacity-70 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/15 cursor-pointer"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      {/* Riga target Focus cliccabile + menu verso l'alto + contatore cicli giornalieri */}
      <div
        ref={targetMenuWrapRef}
        className="relative border-t wdi-accent-divider pt-2"
      >
        {targetMenuOpen && showTargetPicker && (
          <div
            role="listbox"
            aria-label="Seleziona Target Focus"
            className="absolute bottom-full left-0 right-0 z-30 mb-1.5 max-h-44 overflow-y-auto rounded-2xl border border-black/12 bg-white p-1.5 shadow-xl dark:border-white/15 dark:bg-zinc-900"
          >
            <button
              type="button"
              role="option"
              aria-selected={focusTarget.kind === "auto"}
              onClick={() => handleChooseTarget({ kind: "auto" })}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-[11px] transition cursor-pointer ${
                focusTarget.kind === "auto"
                  ? "wdi-accent-soft font-bold"
                  : "hover:bg-black/5 dark:hover:bg-white/8"
              }`}
            >
              <span className="truncate">Automatico (primo To-Do)</span>
              {focusTarget.kind === "auto" && (
                <span className="wdi-accent-text shrink-0 text-[10px] font-bold">
                  ✓
                </span>
              )}
            </button>

            <button
              type="button"
              role="option"
              aria-selected={focusTarget.kind === "none"}
              onClick={() => handleChooseTarget({ kind: "none" })}
              className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-[11px] transition cursor-pointer ${
                focusTarget.kind === "none"
                  ? "wdi-accent-soft font-bold"
                  : "hover:bg-black/5 dark:hover:bg-white/8"
              }`}
            >
              <span className="truncate">Nessun target (Focus libero)</span>
              {focusTarget.kind === "none" && (
                <span className="wdi-accent-text shrink-0 text-[10px] font-bold">
                  ✓
                </span>
              )}
            </button>

            {activeTodos.length > 0 && (
              <div className="mt-1.5 border-t border-black/8 pt-1 dark:border-white/10">
                <div className="px-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider opacity-50">
                  To-Do attivi
                </div>
                {activeTodos.map((todo) => {
                  const selected =
                    focusTarget.kind === "todo" && focusTarget.id === todo.id;
                  return (
                    <button
                      key={todo.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() =>
                        handleChooseTarget({ kind: "todo", id: todo.id })
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-[11px] transition cursor-pointer ${
                        selected
                          ? "wdi-accent-soft font-bold"
                          : "hover:bg-black/5 dark:hover:bg-white/8"
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {todo.pinned ? "★ " : ""}
                        {todo.text}
                      </span>
                      {selected ? (
                        <span className="wdi-accent-text shrink-0 text-[10px] font-bold">
                          ✓
                        </span>
                      ) : todo.tag && todo.tag !== "none" ? (
                        <span className="shrink-0 text-[10px] capitalize opacity-55">
                          {todo.tag}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            {todayEvents.length > 0 ? (
              <div className="mt-1.5 border-t border-black/8 pt-1 dark:border-white/10">
                <div className="px-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider opacity-50">
                  Eventi di oggi
                </div>
                {todayEvents.map((ev) => {
                  const selected =
                    focusTarget.kind === "event" && focusTarget.id === ev.id;
                  const evTime = ev.isAllDay ? "Tutto il giorno" : ev.timeRange;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() =>
                        handleChooseTarget({
                          kind: "event",
                          id: ev.id,
                          title: ev.title,
                          timeRange: evTime,
                        })
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left transition cursor-pointer ${
                        selected
                          ? "wdi-accent-soft"
                          : "hover:bg-black/5 dark:hover:bg-white/8"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-semibold leading-tight">
                          {ev.title}
                        </div>
                        <div className="truncate text-[10px] tabular-nums opacity-60">
                          {evTime}
                        </div>
                      </div>
                      {selected ? (
                        <span className="wdi-accent-text shrink-0 text-[10px] font-bold">
                          ✓
                        </span>
                      ) : ev.meetLink ? (
                        <span className="shrink-0 rounded bg-emerald-500/20 px-1 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          Meet
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : !googleAuthenticated ? (
              <div className="mt-1.5 border-t border-black/8 px-2 pt-1.5 text-[10px] opacity-55 dark:border-white/10">
                Collega Google Calendar per scegliere anche gli eventi di oggi.
              </div>
            ) : null}
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!showTargetPicker}
            aria-expanded={showTargetPicker ? targetMenuOpen : undefined}
            aria-haspopup={showTargetPicker ? "listbox" : undefined}
            onClick={() => {
              if (showTargetPicker) setTargetMenuOpen((v) => !v);
            }}
            title={
              showTargetPicker
                ? `${targetTitle} — clicca per cambiare Target Focus`
                : targetTitle
            }
            className={`group flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1 py-0.5 text-left transition ${
              showTargetPicker
                ? "hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                : "cursor-default"
            }`}
          >
            {resolvedTarget.isEvent ? (
              <svg
                aria-hidden="true"
                className="h-4.5 w-4.5 shrink-0"
                style={{ color: phaseColor }}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                viewBox="0 0 24 24"
              >
                <rect x="3" y="4" width="18" height="17" rx="3" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
            ) : (
              <svg
                aria-hidden="true"
                className="h-4.5 w-4.5 shrink-0"
                style={{ color: resolvedTarget.isFreeFocus ? undefined : phaseColor }}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="5" />
                <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
              </svg>
            )}

            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-bold leading-tight">
                {targetTitle}
              </div>
              <div className="truncate text-[10px] leading-tight opacity-65">
                {targetSubtitle}
              </div>
            </div>

            {showTargetPicker && (
              <svg
                aria-hidden="true"
                className={`h-3.5 w-3.5 shrink-0 opacity-50 transition-transform group-hover:opacity-90 ${
                  targetMenuOpen ? "rotate-180" : ""
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                viewBox="0 0 24 24"
              >
                <path d="m6 15 6-6 6 6" />
              </svg>
            )}
          </button>

          <span
            title="Cicli di focus completati oggi"
            className="shrink-0 rounded-full bg-black/6 px-2 py-0.5 text-[10px] font-semibold tabular-nums opacity-80 dark:bg-white/10"
          >
            {pomodoro.completedSessions} {pomodoro.completedSessions === 1 ? "ciclo" : "cicli"}
          </span>
        </div>
      </div>
    </div>
  );
};
