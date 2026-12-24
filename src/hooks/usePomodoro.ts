import { useCallback, useEffect, useRef, useState } from "react";
import {
  PomodoroFocusTarget,
  PomodoroPhase,
  PomodoroPreferences,
  PomodoroState,
} from "../types/plugins";
import {
  EYE_BREAK_DURATION_SECONDS,
  getEyeBreakDueMilestone,
  normalizePomodoroTarget,
} from "../utils/pomodoroCore";

const POMODORO_DAILY_KEY = "wdi_pomodoro_daily_v1";
const POMODORO_TARGET_KEY = "wdi_pomodoro_target_v1";
const POMODORO_EYEBREAK_KEY = "wdi_pomodoro_eyebreak_v1";

export const POMODORO_MIN_MINUTES = 5;
export const POMODORO_MAX_MINUTES = 60;

export function clampPomodoroMinutes(raw: number): number {
  if (!Number.isFinite(raw)) {
    return 25;
  }
  return Math.min(
    POMODORO_MAX_MINUTES,
    Math.max(POMODORO_MIN_MINUTES, Math.round(raw))
  );
}

function todayIsoKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function loadDailyCompletedSessions(): number {
  try {
    const raw = localStorage.getItem(POMODORO_DAILY_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; completed?: number };
    if (parsed.date === todayIsoKey() && typeof parsed.completed === "number") {
      return Math.max(0, Math.floor(parsed.completed));
    }
    return 0;
  } catch {
    return 0;
  }
}

function saveDailyCompletedSessions(completed: number): void {
  try {
    localStorage.setItem(
      POMODORO_DAILY_KEY,
      JSON.stringify({ date: todayIsoKey(), completed })
    );
  } catch {
    // Ignora errori storage
  }
}

function loadSavedFocusTarget(): PomodoroFocusTarget {
  try {
    const raw = localStorage.getItem(POMODORO_TARGET_KEY);
    if (!raw) return { kind: "auto" };
    return normalizePomodoroTarget(JSON.parse(raw));
  } catch {
    return { kind: "auto" };
  }
}

function saveFocusTarget(target: PomodoroFocusTarget): void {
  try {
    localStorage.setItem(POMODORO_TARGET_KEY, JSON.stringify(target));
  } catch {
    // Ignora errori storage
  }
}

function loadEyeBreakEnabled(): boolean {
  try {
    return localStorage.getItem(POMODORO_EYEBREAK_KEY) === "1";
  } catch {
    return false;
  }
}

function saveEyeBreakEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(POMODORO_EYEBREAK_KEY, enabled ? "1" : "0");
  } catch {
    // Ignora errori storage
  }
}

function playEyeBreakChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 523.25;
    const startAt = ctx.currentTime;
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.08, startAt + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + 0.4);
  } catch {
    // Ignora se l'audio non è disponibile
  }
}

function playCompletionChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const notes = [587.33, 880.0];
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

export function usePomodoro(prefs: PomodoroPreferences) {
  const getPhaseSec = useCallback(
    (phase: PomodoroPhase) => {
      if (phase === "focus") return prefs.focusMinutes * 60;
      if (phase === "shortBreak") return prefs.shortBreakMinutes * 60;
      return prefs.longBreakMinutes * 60;
    },
    [prefs.focusMinutes, prefs.shortBreakMinutes, prefs.longBreakMinutes]
  );

  const [state, setState] = useState<PomodoroState>(() => ({
    phase: "focus",
    secondsLeft: prefs.focusMinutes * 60,
    totalSeconds: prefs.focusMinutes * 60,
    isRunning: false,
    completedSessions: loadDailyCompletedSessions(),
  }));

  const [focusTarget, setFocusTarget] =
    useState<PomodoroFocusTarget>(loadSavedFocusTarget);
  const [eyeBreakEnabled, setEyeBreakEnabled] =
    useState<boolean>(loadEyeBreakEnabled);
  const [eyeBreakDue, setEyeBreakDue] = useState<boolean>(false);
  const [eyeBreakSecondsLeft, setEyeBreakSecondsLeft] = useState<number | null>(
    null
  );

  const intervalRef = useRef<number | null>(null);
  const eyeBreakTimerRef = useRef<number | null>(null);
  const lastEyeBreakMilestoneRef = useRef<number>(0);
  const prevEyeBreakCountingRef = useRef<boolean>(false);

  const resetEyeBreakState = useCallback(() => {
    lastEyeBreakMilestoneRef.current = 0;
    setEyeBreakDue(false);
    setEyeBreakSecondsLeft(null);
  }, []);

  useEffect(() => {
    setState((prev) => {
      if (prev.isRunning) return prev;
      const newTotal = getPhaseSec(prev.phase);
      return {
        ...prev,
        secondsLeft: newTotal,
        totalSeconds: newTotal,
      };
    });
  }, [getPhaseSec]);

  useEffect(() => {
    saveDailyCompletedSessions(state.completedSessions);
  }, [state.completedSessions]);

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

        if (prefs.soundEnabled) {
          playCompletionChime();
        }

        if (prev.phase === "focus") {
          const nextCompleted = prev.completedSessions + 1;
          const nextPhase: PomodoroPhase =
            nextCompleted % 4 === 0 ? "longBreak" : "shortBreak";
          const nextTotal = getPhaseSec(nextPhase);
          return {
            phase: nextPhase,
            secondsLeft: nextTotal,
            totalSeconds: nextTotal,
            isRunning: false,
            completedSessions: nextCompleted,
          };
        } else {
          const nextTotal = getPhaseSec("focus");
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
  }, [state.isRunning, prefs.soundEnabled, getPhaseSec]);

  // Controllo milestone Eye Break (regola 20-20-20) fuori dallo state updater
  useEffect(() => {
    if (!eyeBreakEnabled) {
      resetEyeBreakState();
      return;
    }
    if (state.phase !== "focus") {
      resetEyeBreakState();
      return;
    }
    if (
      state.secondsLeft === state.totalSeconds &&
      !state.isRunning &&
      lastEyeBreakMilestoneRef.current > 0
    ) {
      resetEyeBreakState();
      return;
    }
    if (!state.isRunning) return;
    const dueMilestone = getEyeBreakDueMilestone(
      state.phase,
      state.totalSeconds,
      state.secondsLeft,
      lastEyeBreakMilestoneRef.current
    );
    if (dueMilestone !== null) {
      lastEyeBreakMilestoneRef.current = dueMilestone;
      setEyeBreakDue(true);
      if (prefs.soundEnabled) {
        playEyeBreakChime();
      }
    }
  }, [
    eyeBreakEnabled,
    prefs.soundEnabled,
    resetEyeBreakState,
    state.isRunning,
    state.phase,
    state.secondsLeft,
    state.totalSeconds,
  ]);

  const eyeBreakCounting = eyeBreakSecondsLeft !== null;

  // Countdown opzionale 20s per la pausa occhi (attivo solo quando avviato)
  useEffect(() => {
    if (!eyeBreakCounting) {
      if (eyeBreakTimerRef.current !== null) {
        window.clearInterval(eyeBreakTimerRef.current);
        eyeBreakTimerRef.current = null;
      }
      return;
    }

    eyeBreakTimerRef.current = window.setInterval(() => {
      setEyeBreakSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) return null;
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (eyeBreakTimerRef.current !== null) {
        window.clearInterval(eyeBreakTimerRef.current);
        eyeBreakTimerRef.current = null;
      }
    };
  }, [eyeBreakCounting]);

  useEffect(() => {
    if (prevEyeBreakCountingRef.current && !eyeBreakCounting && eyeBreakEnabled && prefs.soundEnabled && state.isRunning) {
      playEyeBreakChime();
    }
    prevEyeBreakCountingRef.current = eyeBreakCounting;
  }, [eyeBreakCounting, eyeBreakEnabled, prefs.soundEnabled, state.isRunning]);

  const toggleRunning = useCallback(() => {
    setState((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  }, []);

  const resetTimer = useCallback(() => {
    resetEyeBreakState();
    setState((prev) => {
      const total = prev.totalSeconds > 0 ? prev.totalSeconds : getPhaseSec(prev.phase);
      return {
        ...prev,
        secondsLeft: total,
        totalSeconds: total,
        isRunning: false,
      };
    });
  }, [getPhaseSec, resetEyeBreakState]);

  const switchPhase = useCallback(
    (phase: PomodoroPhase) => {
      resetEyeBreakState();
      const total = getPhaseSec(phase);
      setState((prev) => ({
        ...prev,
        phase,
        secondsLeft: total,
        totalSeconds: total,
        isRunning: false,
      }));
    },
    [getPhaseSec, resetEyeBreakState]
  );

  const setCustomMinutes = useCallback(
    (minutes: number) => {
      const safeMinutes = clampPomodoroMinutes(minutes);
      const total = safeMinutes * 60;
      setState((prev) => {
        if (prev.isRunning) return prev;
        if (prev.totalSeconds === total && prev.secondsLeft === total) {
          return prev;
        }
        return {
          ...prev,
          secondsLeft: total,
          totalSeconds: total,
          isRunning: false,
        };
      });
      resetEyeBreakState();
    },
    [resetEyeBreakState]
  );

  const selectFocusTarget = useCallback((target: PomodoroFocusTarget) => {
    const clean = normalizePomodoroTarget(target);
    setFocusTarget(clean);
    saveFocusTarget(clean);
  }, []);

  const toggleEyeBreak = useCallback(() => {
    setEyeBreakEnabled((prev) => {
      const next = !prev;
      saveEyeBreakEnabled(next);
      return next;
    });
  }, []);

  const startEyeBreak = useCallback(() => {
    setEyeBreakDue(false);
    setEyeBreakSecondsLeft(EYE_BREAK_DURATION_SECONDS);
  }, []);

  const dismissEyeBreak = useCallback(() => {
    setEyeBreakDue(false);
    setEyeBreakSecondsLeft(null);
  }, []);

  return {
    pomodoro: state,
    focusTarget,
    eyeBreakEnabled,
    eyeBreakDue,
    eyeBreakSecondsLeft,
    toggleRunning,
    resetTimer,
    switchPhase,
    setCustomMinutes,
    selectFocusTarget,
    toggleEyeBreak,
    startEyeBreak,
    dismissEyeBreak,
  };
}
