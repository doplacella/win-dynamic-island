import React from "react";
import { PomodoroPhase, PomodoroState } from "../../types/plugins";

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
}

export const PomodoroCompact: React.FC<{ pomodoro: PomodoroState }> = ({
  pomodoro,
}) => {
  const isDirty = pomodoro.isRunning || pomodoro.secondsLeft !== pomodoro.totalSeconds;
  if (!isDirty) {
    return null;
  }

  return (
    <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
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
  onToggleRunning: () => void;
  onReset: () => void;
  onSwitchPhase: (phase: PomodoroPhase) => void;
}

export const PomodoroExpandedCard: React.FC<PomodoroExpandedCardProps> = ({
  pomodoro,
  onToggleRunning,
  onReset,
  onSwitchPhase,
}) => {
  const progressPct =
    pomodoro.totalSeconds > 0
      ? ((pomodoro.totalSeconds - pomodoro.secondsLeft) / pomodoro.totalSeconds) * 100
      : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border border-black/5 bg-black/[0.03] p-3 dark:border-white/10 dark:bg-white/[0.04]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider opacity-55">
          Timer Pomodoro
        </span>
        <span className="text-[10px] font-medium opacity-65">
          {pomodoro.completedSessions} cicli
        </span>
      </div>

      {/* Selettore fase */}
      <div className="mt-1.5 flex items-center gap-1 rounded-xl bg-black/5 p-0.5 text-[10px] font-semibold dark:bg-white/5">
        {(
          [
            { id: "focus", label: "Focus 25m" },
            { id: "shortBreak", label: "Pausa 5m" },
            { id: "longBreak", label: "Lunga 15m" },
          ] as { id: PomodoroPhase; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => onSwitchPhase(tab.id)}
            className={`flex-1 rounded-lg py-0.5 transition ${
              pomodoro.phase === tab.id
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white"
                : "opacity-60 hover:opacity-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orologio + controlli */}
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="text-xl font-bold tracking-tight tabular-nums">
          {formatClock(pomodoro.secondsLeft)}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleRunning}
            className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold text-white transition ${
              pomodoro.isRunning
                ? "bg-amber-500 hover:bg-amber-600"
                : "bg-rose-500 hover:bg-rose-600"
            }`}
          >
            {pomodoro.isRunning ? "Pausa" : "Avvia"}
          </button>
          <button
            onClick={onReset}
            title="Azzera timer"
            className="rounded-xl border border-black/10 px-2 py-1 text-[11px] font-medium opacity-75 hover:opacity-100 dark:border-white/15"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Barra avanzamento */}
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            pomodoro.phase === "focus" ? "bg-rose-500" : "bg-emerald-500"
          }`}
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>
    </div>
  );
};
