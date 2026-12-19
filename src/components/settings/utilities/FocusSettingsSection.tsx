import React from "react";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

{/* 9. WIDGET: NOTE RAPIDE / TO-DO */}
export const FocusSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    notes,
    notesPrefs,
    updateNotesPrefs,
    newNoteDraft,
    setNewNoteDraft,
    newNoteIsTodo,
    setNewNoteIsTodo,
    addNoteItem,
    toggleNoteDone,
    toggleNotePin,
    deleteNoteItem,
    clearCompletedNotes,
    pomodoroPrefs,
    updatePomodoroPrefs,
  } = ctx;

  if (activeSection !== "notes" || !selectedPluginObj) return null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">Focus (Note & Timer)</h1>
          <p className="text-xs opacity-65">
            Pannello unificato con Note Rapide / To-Do a sinistra e Timer Pomodoro a destra.
          </p>
        </div>
        <button
          type="button"
          onClick={() => togglePlugin("notes")}
          className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
        >
          <span>Mostra icona</span>
          <ToggleSwitch checked={selectedPluginObj.enabled} />
        </button>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-xs font-semibold">
              Modalità predefinita nuovo elemento
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: true, label: "☑ Attività To-Do" },
                { id: false, label: "✎ Nota semplice" },
              ].map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => {
                    setNewNoteIsTodo(opt.id);
                    updateNotesPrefs({ defaultIsTodo: opt.id });
                  }}
                  className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                    notesPrefs.defaultIsTodo === opt.id
                      ? "bg-yellow-500 text-zinc-950 shadow-sm"
                      : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between sm:border-l sm:border-zinc-200 sm:pl-4 dark:sm:border-zinc-800">
            <div>
              <div className="text-xs font-semibold">
                Mostra attività completate
              </div>
              <div className="text-[11px] opacity-60">
                Mantieni visibili le voci già spuntate.
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateNotesPrefs({
                  showCompleted: !notesPrefs.showCompleted,
                })
              }
              className="cursor-pointer"
            >
              <ToggleSwitch checked={notesPrefs.showCompleted} />
            </button>
          </div>
        </div>

        {/* Aggiungi nota o attività */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newNoteDraft.trim()) return;
            addNoteItem(newNoteDraft.trim(), newNoteIsTodo);
            setNewNoteDraft("");
          }}
          className="flex gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
        >
          <button
            type="button"
            onClick={() => setNewNoteIsTodo((v) => !v)}
            className="shrink-0 rounded-xl border border-yellow-500/40 bg-yellow-500/15 px-2.5 py-1.5 text-xs font-bold text-yellow-800 dark:text-yellow-300 cursor-pointer"
          >
            {newNoteIsTodo ? "☑ To-Do" : "✎ Nota"}
          </button>
          <input
            type="text"
            value={newNoteDraft}
            onChange={(e) => setNewNoteDraft(e.target.value)}
            placeholder="Scrivi una nota o un'attività..."
            className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-yellow-500 dark:border-zinc-700 dark:bg-zinc-950"
          />
          <button
            type="submit"
            disabled={!newNoteDraft.trim()}
            className="shrink-0 rounded-xl bg-yellow-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-yellow-400 disabled:opacity-40 cursor-pointer"
          >
            Aggiungi
          </button>
        </form>
      </section>

      {/* Elenco completo note */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Elementi Salvati ({notes.items.length})
          </h2>
          {notes.items.some((i) => i.done) && (
            <button
              type="button"
              onClick={clearCompletedNotes}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
            >
              Elimina completati
            </button>
          )}
        </div>

        {notes.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
            Nessuna nota o attività salvata.
          </div>
        ) : (
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {notes.items.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                  item.pinned
                    ? "border-yellow-500/40 bg-yellow-500/[0.06]"
                    : "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/50"
                }`}
              >
                <div
                  onClick={() => {
                    if (item.isTodo) toggleNoteDone(item.id);
                  }}
                  className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                    item.isTodo ? "cursor-pointer" : ""
                  }`}
                >
                  {item.isTodo ? (
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                        item.done
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-zinc-400"
                      }`}
                    >
                      {item.done ? "✓" : ""}
                    </span>
                  ) : (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-yellow-500" />
                  )}

                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-xs font-medium ${
                        item.done ? "line-through opacity-50" : ""
                      }`}
                    >
                      {item.text}
                    </div>
                    <div className="text-[10px] opacity-60">
                      {item.isTodo ? "To-Do" : "Nota"} · {item.timeLabel}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleNotePin(item.id)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      item.pinned
                        ? "border-yellow-500/40 bg-yellow-500/15 text-yellow-700 dark:text-yellow-300"
                        : "border-zinc-200 bg-white opacity-75 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800"
                    }`}
                  >
                    {item.pinned ? "In evidenza" : "Fissa"}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteNoteItem(item.id)}
                    className="rounded-lg border border-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">Timer Pomodoro (Sezione Destra)</h2>
        <div>
          <div className="mb-2 text-xs font-semibold">
            Durata sessione Focus
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[15, 25, 45, 60].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() =>
                  updatePomodoroPrefs({ focusMinutes: mins })
                }
                className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  pomodoroPrefs.focusMinutes === mins
                    ? "bg-rose-500 text-white shadow-sm"
                    : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                }`}
              >
                {mins} min
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="mb-2 text-xs font-semibold">Pausa Breve</div>
            <div className="grid grid-cols-2 gap-1.5">
              {[5, 10].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    updatePomodoroPrefs({ shortBreakMinutes: mins })
                  }
                  className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                    pomodoroPrefs.shortBreakMinutes === mins
                      ? "bg-rose-500 text-white shadow-sm"
                      : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold">Pausa Lunga</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[15, 20, 30].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    updatePomodoroPrefs({ longBreakMinutes: mins })
                  }
                  className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                    pomodoroPrefs.longBreakMinutes === mins
                      ? "bg-rose-500 text-white shadow-sm"
                      : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Segnale sonoro al termine del ciclo
            </div>
            <div className="text-[11px] opacity-60">
              Riproduce un avviso acustico quando scade il timer.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updatePomodoroPrefs({
                soundEnabled: !pomodoroPrefs.soundEnabled,
              })
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={pomodoroPrefs.soundEnabled} />
          </button>
        </div>
      </section>
    </div>
  );
};
