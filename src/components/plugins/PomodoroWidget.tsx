import React from "react";
import { PomodoroPhase, PomodoroPreferences, PomodoroState } from "../../types/plugins";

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
    <div className="flex items-center gap-1 text-[10.5px] font-semibold tabular-nums">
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
}

export const PomodoroExpandedCard: React.FC<PomodoroExpandedCardProps> = ({
  pomodoro,
  prefs,
  activeTaskTitle = null,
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
      className="flex h-full min-w-0 flex-col justify-between pl-3"
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
          Timer Pomodoro
        </span>
        <span className="text-[9px] font-semibold tabular-nums opacity-65">
          {pomodoro.completedSessions} cicli
        </span>
      </div>

      {/* Tab compatti fase */}
      <div className="mt-1 flex items-center gap-0.5 rounded-lg bg-black/5 p-0.5 text-[9px] font-semibold dark:bg-white/10">
        {(
          [
            { id: "focus", label: `${prefs.focusMinutes}m` },
            { id: "shortBreak", label: `${prefs.shortBreakMinutes}m` },
            { id: "longBreak", label: `${prefs.longBreakMinutes}m` },
          ] as { id: PomodoroPhase; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSwitchPhase(tab.id)}
            className={`flex-1 rounded py-0.5 transition cursor-pointer ${
              pomodoro.phase === tab.id
                ? "wdi-accent-solid shadow-sm"
                : "opacity-75 hover:opacity-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orologio + pulsanti inline */}
      <div className="mt-1 flex items-center justify-between gap-1.5">
        <div className="text-base font-bold tracking-tight tabular-nums">
          {formatClock(pomodoro.secondsLeft)}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleRunning}
            className={`rounded-lg px-2.5 py-0.5 text-[10px] font-bold shadow-sm transition cursor-pointer ${
              pomodoro.isRunning
                ? "bg-amber-500 text-zinc-950 hover:bg-amber-400"
                : "wdi-accent-solid"
            }`}
          >
            {pomodoro.isRunning ? "Pausa" : "Avvia"}
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Azzera timer"
            className="rounded-lg bg-black/6 px-1.5 py-0.5 text-[10px] font-semibold opacity-80 transition hover:bg-black/12 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/14 cursor-pointer"
          >
            ↺
          </button>
        </div>
      </div>

      {activeTaskTitle && (
        <div
          title={activeTaskTitle}
          className="mt-1.5 truncate rounded-lg bg-black/4 px-2 py-1 text-[9.5px] font-medium opacity-85 dark:bg-white/5"
        >
          Focus: <span className="font-semibold">{activeTaskTitle}</span>
        </div>
      )}

      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            pomodoro.phase === "focus" ? "wdi-accent-bg" : "bg-emerald-500"
          }`}
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>
    </div>
  );
};
