import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  POMODORO_MAX_MINUTES,
  POMODORO_MIN_MINUTES,
  clampPomodoroMinutes,
} from "../../hooks/usePomodoro";
import { PomodoroPhase, PomodoroPreferences, PomodoroState } from "../../types/plugins";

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
  onToggleRunning: () => void;
  onReset: () => void;
  onSwitchPhase: (phase: PomodoroPhase) => void;
  onSetCustomMinutes?: (minutes: number) => void;
}

export const PomodoroExpandedCard: React.FC<PomodoroExpandedCardProps> = ({
  pomodoro,
  prefs,
  activeTaskTitle = null,
  onToggleRunning,
  onReset,
  onSwitchPhase,
  onSetCustomMinutes,
}) => {
  const isFocusPhase = pomodoro.phase === "focus";
  const phaseColor = isFocusPhase ? "var(--wdi-accent)" : "#10b981";
  const canAdjust = Boolean(onSetCustomMinutes) && !pomodoro.isRunning;

  const dialRef = useRef<HTMLDivElement>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragMinutesRef = useRef<number>(clampPomodoroMinutes(pomodoro.secondsLeft / 60));
  const [dragMinutes, setDragMinutes] = useState<number | null>(null);
  const isDragging = dragMinutes !== null;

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

  const targetTitle = activeTaskTitle?.trim() || "Nessun To-Do attivo";
  const targetSubtitle = activeTaskTitle?.trim()
    ? isDragging
      ? `Durata personalizzata · ${dragMinutes}m (Shift: scatti da 5m)`
      : "Collegato automaticamente dalle Note"
    : isDragging
    ? `Durata personalizzata · ${dragMinutes}m (Shift: scatti da 5m)`
    : "Aggiungi un To-Do nella colonna Note";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex h-full min-w-0 flex-col justify-between pl-3"
    >
      {/* Preset rapidi fase (pillola segmentata superiore) */}
      <div className="flex justify-center">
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

      {/* Riga target attivo + contatore cicli giornalieri */}
      <div className="flex items-center gap-2 border-t wdi-accent-divider pt-2">
        <svg
          aria-hidden="true"
          className="h-4.5 w-4.5 shrink-0"
          style={{ color: phaseColor }}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          viewBox="0 0 24 24"
        >
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </svg>

        <div className="min-w-0 flex-1">
          <div
            title={targetTitle}
            className="truncate text-[11px] font-bold leading-tight"
          >
            {targetTitle}
          </div>
          <div className="truncate text-[10px] leading-tight opacity-65">
            {targetSubtitle}
          </div>
        </div>

        <span
          title="Cicli di focus completati oggi"
          className="shrink-0 rounded-full bg-black/6 px-2 py-0.5 text-[10px] font-semibold tabular-nums opacity-80 dark:bg-white/10"
        >
          {pomodoro.completedSessions} {pomodoro.completedSessions === 1 ? "ciclo" : "cicli"}
        </span>
      </div>
    </div>
  );
};
