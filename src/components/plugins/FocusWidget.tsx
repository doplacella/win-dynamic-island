import React from "react";
import {
  CalendarEventItem,
  NoteTag,
  NotesPreferences,
  NotesStatePayload,
  PomodoroFocusTarget,
  PomodoroPhase,
  PomodoroPreferences,
  PomodoroState,
} from "../../types/plugins";
import { NotesExpandedCard } from "./NotesWidget";
import { PomodoroExpandedCard } from "./PomodoroWidget";

interface FocusExpandedCardProps {
  notes: NotesStatePayload;
  notesPrefs: NotesPreferences;
  onAddNote: (text: string, isTodo: boolean, tag?: NoteTag) => void;
  onToggleNoteDone: (id: string) => void;
  onToggleNotePin: (id: string) => void;
  onSetNoteTag?: (id: string, tag: NoteTag) => void;
  onDeleteNote: (id: string) => void;
  onClearCompletedNotes: () => void;
  pomodoro: PomodoroState;
  pomodoroPrefs: PomodoroPreferences;
  onPomodoroToggleRunning: () => void;
  onPomodoroReset: () => void;
  onPomodoroSwitchPhase: (phase: PomodoroPhase) => void;
  onPomodoroSetCustomMinutes?: (minutes: number) => void;
  todayEvents?: CalendarEventItem[];
  googleAuthenticated?: boolean;
  pomodoroTarget?: PomodoroFocusTarget;
  onPomodoroSelectTarget?: (target: PomodoroFocusTarget) => void;
  eyeBreakEnabled?: boolean;
  onToggleEyeBreak?: () => void;
  eyeBreakDue?: boolean;
  eyeBreakSecondsLeft?: number | null;
  onStartEyeBreak?: () => void;
  onDismissEyeBreak?: () => void;
}

export const FocusExpandedCard: React.FC<FocusExpandedCardProps> = ({
  notes,
  notesPrefs,
  onAddNote,
  onToggleNoteDone,
  onToggleNotePin,
  onSetNoteTag,
  onDeleteNote,
  onClearCompletedNotes,
  pomodoro,
  pomodoroPrefs,
  onPomodoroToggleRunning,
  onPomodoroReset,
  onPomodoroSwitchPhase,
  onPomodoroSetCustomMinutes,
  todayEvents = [],
  googleAuthenticated = false,
  pomodoroTarget,
  onPomodoroSelectTarget,
  eyeBreakEnabled,
  onToggleEyeBreak,
  eyeBreakDue,
  eyeBreakSecondsLeft,
  onStartEyeBreak,
  onDismissEyeBreak,
}) => {
  const firstActiveTodo =
    notes.items.find((i) => i.isTodo && !i.done)?.text ?? null;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="grid grid-cols-2 items-stretch"
    >
      {/* SEZIONE DI SINISTRA: Note Rapide & To-Do */}
      <NotesExpandedCard
        notes={notes}
        prefs={notesPrefs}
        onAddItem={onAddNote}
        onToggleDone={onToggleNoteDone}
        onTogglePin={onToggleNotePin}
        onSetItemTag={onSetNoteTag}
        onDeleteItem={onDeleteNote}
        onClearCompleted={onClearCompletedNotes}
      />

      {/* SEZIONE DI DESTRA: Timer Pomodoro con selettore Target Focus e Eye Break */}
      <PomodoroExpandedCard
        pomodoro={pomodoro}
        prefs={pomodoroPrefs}
        activeTaskTitle={firstActiveTodo}
        noteItems={notes.items}
        todayEvents={todayEvents}
        googleAuthenticated={googleAuthenticated}
        focusTarget={pomodoroTarget}
        onSelectFocusTarget={onPomodoroSelectTarget}
        eyeBreakEnabled={eyeBreakEnabled}
        onToggleEyeBreak={onToggleEyeBreak}
        eyeBreakDue={eyeBreakDue}
        eyeBreakSecondsLeft={eyeBreakSecondsLeft}
        onStartEyeBreak={onStartEyeBreak}
        onDismissEyeBreak={onDismissEyeBreak}
        onToggleRunning={onPomodoroToggleRunning}
        onReset={onPomodoroReset}
        onSwitchPhase={onPomodoroSwitchPhase}
        onSetCustomMinutes={onPomodoroSetCustomMinutes}
      />
    </div>
  );
};
