import { useCallback, useEffect, useRef, useState } from "react";
import { PomodoroPhase, PomodoroState } from "../types/plugins";

const PHASE_DURATIONS: Record<PomodoroPhase, number> = {
  focus: 25 * 60,
  shortBreak: 5 * 60,
  longBreak: 15 * 60,
};

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const notes = [587.33, 880.0]; // D5 -> A5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const startAt = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.46);
    });
  } catch {
    // Ignora se l'audio non è disponibile
  }
}

export function usePomodoro() {
  const [state, setState] = useState<PomodoroState>({
    phase: "focus",
    secondsLeft: PHASE_DURATIONS.focus,
    totalSeconds: PHASE_DURATIONS.focus,
    isRunning: false,
    completedSessions: 0,
  });

  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!state.isRunning) {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    intervalRef.current = window.setInterval(() => {
      setState((prev) => {
        if (prev.secondsLeft > 1) {
          return { ...prev, secondsLeft: prev.secondsLeft - 1 };
        }

        // Fase completata
        playCompletionChime();
        if (prev.phase === "focus") {
          const nextCompleted = prev.completedSessions + 1;
          const nextPhase: PomodoroPhase =
            nextCompleted % 4 === 0 ? "longBreak" : "shortBreak";
          const nextTotal = PHASE_DURATIONS[nextPhase];
          return {
            phase: nextPhase,
            secondsLeft: nextTotal,
            totalSeconds: nextTotal,
            isRunning: false,
            completedSessions: nextCompleted,
          };
        } else {
          const nextTotal = PHASE_DURATIONS.focus;
          return {
            ...prev,
            phase: "focus",
            secondsLeft: nextTotal,
            totalSeconds: nextTotal,
            isRunning: false,
          };
        }
      });
    }, 1000);

    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [state.isRunning]);

  const toggleRunning = useCallback(() => {
    setState((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  }, []);

  const resetTimer = useCallback(() => {
    setState((prev) => ({
      ...prev,
      secondsLeft: PHASE_DURATIONS[prev.phase],
      totalSeconds: PHASE_DURATIONS[prev.phase],
      isRunning: false,
    }));
  }, []);

  const switchPhase = useCallback((phase: PomodoroPhase) => {
    setState((prev) => ({
      ...prev,
      phase,
      secondsLeft: PHASE_DURATIONS[phase],
      totalSeconds: PHASE_DURATIONS[phase],
      isRunning: false,
    }));
  }, []);

  return { pomodoro: state, toggleRunning, resetTimer, switchPhase };
}
