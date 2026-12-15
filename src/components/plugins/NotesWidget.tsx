import React, { useState } from "react";
import { NotesPreferences, NotesStatePayload } from "../../types/plugins";

interface NotesExpandedCardProps {
  notes: NotesStatePayload;
  prefs: NotesPreferences;
  onAddItem: (text: string, isTodo: boolean) => void;
  onToggleDone: (id: string) => void;
  onTogglePin: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onClearCompleted: () => void;
}

export const NotesExpandedCard: React.FC<NotesExpandedCardProps> = ({
  notes,
  prefs,
  onAddItem,
  onToggleDone,
  onTogglePin,
  onDeleteItem,
  onClearCompleted,
}) => {
  const [draft, setDraft] = useState("");
  const [isTodo, setIsTodo] = useState<boolean>(prefs.defaultIsTodo);

  const visibleItems = prefs.showCompleted
    ? notes.items
    : notes.items.filter((i) => !i.done);

  const pendingTodosCount = notes.items.filter((i) => i.isTodo && !i.done).length;
  const completedCount = notes.items.filter((i) => i.done).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onAddItem(draft.trim(), isTodo);
    setDraft("");
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-yellow-500/65 bg-gradient-to-br from-white via-white to-yellow-50/80 p-2.5 shadow-sm shadow-yellow-500/10
                 dark:border-yellow-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-yellow-950/55"
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-wider text-yellow-700 dark:text-yellow-300">
            Note & To-Do
          </span>
          {pendingTodosCount > 0 && (
            <span className="rounded bg-yellow-500/20 px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums text-yellow-800 dark:text-yellow-300">
              {pendingTodosCount} da fare
            </span>
          )}
        </div>

        {completedCount > 0 && (
          <button
            type="button"
            onClick={onClearCompleted}
            className="rounded-lg px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
          >
            Pulisci ({completedCount})
          </button>
        )}
      </div>

      {/* Input aggiunta rapida */}
      <form onSubmit={handleSubmit} className="mt-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setIsTodo((v) => !v)}
          title={
            isTodo
              ? "Modalità To-Do (clicca per passare a Nota semplice)"
              : "Modalità Nota semplice (clicca per passare a To-Do)"
          }
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-yellow-500/35 bg-yellow-500/15 text-[10px] font-bold text-yellow-800 transition hover:bg-yellow-500/25 dark:text-yellow-300 cursor-pointer"
        >
          {isTodo ? "☑" : "✎"}
        </button>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={isTodo ? "Nuova attività..." : "Nota veloce..."}
          className="w-full rounded-lg border border-yellow-500/35 bg-white/90 px-2 py-1 text-[10.5px] outline-none placeholder:opacity-55 focus:border-yellow-500 dark:border-white/15 dark:bg-zinc-900/90"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="shrink-0 rounded-lg bg-yellow-500 px-2 py-1 text-[10.5px] font-bold text-zinc-950 shadow-sm transition hover:bg-yellow-400 disabled:opacity-35 cursor-pointer"
        >
          +
        </button>
      </form>

      {/* Elenco note e attività */}
      {visibleItems.length === 0 ? (
        <div className="my-2 flex flex-col items-center justify-center rounded-xl border border-dashed border-yellow-500/35 bg-yellow-500/[0.04] px-3 py-3.5 text-center">
          <div className="text-[11px] font-semibold opacity-80">
            Nessuna nota o attività
          </div>
          <div className="mt-0.5 text-[9.5px] opacity-60">
            Scrivi sopra e premi Invio per salvare al volo.
          </div>
        </div>
      ) : (
        <div className="mt-1.5 max-h-[195px] space-y-1 overflow-y-auto pr-0.5">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className={`group flex items-start justify-between gap-1.5 rounded-xl border px-2 py-1.5 transition ${
                item.pinned
                  ? "border-yellow-500/45 bg-yellow-500/[0.09]"
                  : "border-black/5 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.04]"
              }`}
            >
              <div
                onClick={() => {
                  if (item.isTodo) onToggleDone(item.id);
                }}
                className={`flex items-start gap-1.5 min-w-0 flex-1 ${
                  item.isTodo ? "cursor-pointer" : ""
                }`}
              >
                {item.isTodo ? (
                  <span
                    className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] font-bold transition ${
                      item.done
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-yellow-600/60 dark:border-yellow-400/60"
                    }`}
                  >
                    {item.done ? "✓" : ""}
                  </span>
                ) : (
                  <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-yellow-500" />
                )}

                <div className="min-w-0 flex-1">
                  <div
                    className={`break-words text-[10.5px] font-medium leading-snug ${
                      item.done ? "line-through opacity-50" : ""
                    }`}
                  >
                    {item.text}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[8.5px] opacity-55">
                    {item.pinned && (
                      <span className="font-bold text-yellow-700 dark:text-yellow-300">
                        In evidenza
                      </span>
                    )}
                    <span>{item.timeLabel}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onTogglePin(item.id)}
                  title={item.pinned ? "Rimuovi evidenza" : "Fissa in alto"}
                  className={`rounded p-1 transition cursor-pointer ${
                    item.pinned
                      ? "text-yellow-600 opacity-100 dark:text-yellow-300"
                      : "opacity-40 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
                  }`}
                >
                  <svg
                    className="h-3 w-3"
                    fill={item.pinned ? "currentColor" : "none"}
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 17v5M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"
                    />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  title="Elimina"
                  className="rounded p-1 text-rose-500 opacity-40 transition hover:bg-rose-500/15 hover:opacity-100 cursor-pointer"
                >
                  <svg
                    className="h-3 w-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M18 6L6 18M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
