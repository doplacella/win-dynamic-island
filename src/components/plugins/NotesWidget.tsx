import React, { useState } from "react";
import { NoteTag, NotesPreferences, NotesStatePayload } from "../../types/plugins";

const TAG_META: Record<NoteTag, { label: string; dot: string; badge: string }> = {
  none: { label: "—", dot: "bg-zinc-400/50", badge: "" },
  lavoro: {
    label: "Lavoro",
    dot: "bg-sky-500",
    badge: "bg-sky-500/18 text-sky-700 dark:text-sky-300",
  },
  personale: {
    label: "Personale",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/18 text-emerald-700 dark:text-emerald-300",
  },
  urgente: {
    label: "Urgente",
    dot: "bg-rose-500",
    badge: "bg-rose-500/18 text-rose-700 dark:text-rose-300",
  },
};

const TAG_CYCLE: NoteTag[] = ["none", "lavoro", "personale", "urgente"];

interface NotesExpandedCardProps {
  notes: NotesStatePayload;
  prefs: NotesPreferences;
  onAddItem: (text: string, isTodo: boolean, tag?: NoteTag) => void;
  onToggleDone: (id: string) => void;
  onTogglePin: (id: string) => void;
  onSetItemTag?: (id: string, tag: NoteTag) => void;
  onDeleteItem: (id: string) => void;
  onClearCompleted: () => void;
}

export const NotesExpandedCard: React.FC<NotesExpandedCardProps> = ({
  notes,
  prefs,
  onAddItem,
  onToggleDone,
  onTogglePin,
  onSetItemTag,
  onDeleteItem,
  onClearCompleted,
}) => {
  const [draft, setDraft] = useState("");
  const [isTodo, setIsTodo] = useState<boolean>(prefs.defaultIsTodo);
  const [newTag, setNewTag] = useState<NoteTag>("none");
  const [tagFilter, setTagFilter] = useState<"all" | NoteTag>("all");
  const [copiedList, setCopiedList] = useState(false);

  const baseItems = prefs.showCompleted
    ? notes.items
    : notes.items.filter((i) => !i.done);

  const visibleItems =
    tagFilter === "all"
      ? baseItems
      : baseItems.filter((i) => (i.tag ?? "none") === tagFilter);

  const pendingTodosCount = notes.items.filter((i) => i.isTodo && !i.done).length;
  const completedCount = notes.items.filter((i) => i.done).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onAddItem(draft.trim(), isTodo, newTag);
    setDraft("");
  };

  const handleCopyList = () => {
    if (visibleItems.length === 0) return;
    const text = visibleItems
      .map((i) => {
        const prefix = i.isTodo ? (i.done ? "[x] " : "[ ] ") : "- ";
        const tagPart = i.tag && i.tag !== "none" ? ` [${TAG_META[i.tag].label}]` : "";
        return `${prefix}${i.text}${tagPart}`;
      })
      .join("\n");
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedList(true);
    window.setTimeout(() => setCopiedList(false), 1500);
  };

  const cycleTag = (cur: NoteTag): NoteTag => {
    const idx = TAG_CYCLE.indexOf(cur);
    return TAG_CYCLE[(idx + 1) % TAG_CYCLE.length];
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex h-full min-w-0 flex-col justify-between rounded-2xl border border-yellow-500/15 bg-yellow-500/[0.07] p-2.5 dark:border-yellow-400/15 dark:bg-yellow-400/[0.08]"
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="truncate text-[9px] font-bold uppercase tracking-wider text-yellow-700 dark:text-yellow-300">
            Note & To-Do
          </span>
          {pendingTodosCount > 0 && (
            <span className="shrink-0 rounded bg-yellow-500/20 px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums text-yellow-800 dark:text-yellow-300">
              {pendingTodosCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {visibleItems.length > 0 && (
            <button
              type="button"
              onClick={handleCopyList}
              title="Copia elenco negli appunti"
              className="rounded-lg bg-black/[0.05] px-1.5 py-0.5 text-[8.5px] font-semibold opacity-80 transition hover:opacity-100 dark:bg-white/10 cursor-pointer"
            >
              {copiedList ? "Copiato!" : "Copia"}
            </button>
          )}
          {completedCount > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="rounded-lg px-1.5 py-0.5 text-[8.5px] font-semibold text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
            >
              Pulisci ({completedCount})
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setIsTodo((v) => !v)}
          title={
            isTodo
              ? "Modalità To-Do (clicca per Nota semplice)"
              : "Modalità Nota semplice (clicca per To-Do)"
          }
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-yellow-500/35 bg-yellow-500/15 text-[10px] font-bold text-yellow-800 transition hover:bg-yellow-500/25 dark:text-yellow-300 cursor-pointer"
        >
          {isTodo ? "☑" : "✎"}
        </button>
        <button
          type="button"
          onClick={() => setNewTag((t) => cycleTag(t))}
          title={`Tag: ${newTag === "none" ? "Nessuno" : TAG_META[newTag].label} (clicca per cambiare)`}
          className="flex h-6 w-5 shrink-0 items-center justify-center rounded-lg border border-black/10 bg-white/70 transition hover:bg-white dark:border-white/15 dark:bg-zinc-900 cursor-pointer"
        >
          <span className={`h-2 w-2 rounded-full ${TAG_META[newTag].dot}`} />
        </button>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={isTodo ? "Nuova attività..." : "Nota veloce..."}
          className="w-full min-w-0 rounded-lg border border-yellow-500/35 bg-white/90 px-2 py-1 text-[10.5px] outline-none placeholder:opacity-55 focus:border-yellow-500 dark:border-white/15 dark:bg-zinc-900/90"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="shrink-0 rounded-lg bg-yellow-500 px-2 py-1 text-[10.5px] font-bold text-zinc-950 shadow-sm transition hover:bg-yellow-400 disabled:opacity-35 cursor-pointer"
        >
          +
        </button>
      </form>

      {notes.items.some((i) => i.tag && i.tag !== "none") && (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {(["all", "lavoro", "personale", "urgente"] as const).map((tf) => {
            const active = tagFilter === tf;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => setTagFilter(tf)}
                className={`rounded px-1.5 py-0.2 text-[8px] font-bold transition cursor-pointer ${
                  active
                    ? "bg-yellow-500 text-zinc-950"
                    : "bg-black/[0.05] opacity-75 hover:opacity-100 dark:bg-white/10"
                }`}
              >
                {tf === "all" ? "Tutte" : TAG_META[tf].label}
              </button>
            );
          })}
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="my-2 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-yellow-500/35 bg-yellow-500/[0.04] px-3 py-3.5 text-center">
          <div className="text-[11px] font-semibold opacity-80">
            {tagFilter === "all" ? "Nessuna nota o attività" : "Nessuna voce con questo tag"}
          </div>
          <div className="mt-0.5 text-[9.5px] opacity-75">
            Scrivi sopra e premi Invio per salvare al volo.
          </div>
        </div>
      ) : (
        <div className="mt-1.5 max-h-[158px] flex-1 space-y-1 overflow-y-auto pr-0.5">
          {visibleItems.map((item) => {
            const itemTag: NoteTag = item.tag ?? "none";
            return (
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
                      className={`break-words text-[10px] font-medium leading-snug ${
                        item.done ? "line-through opacity-50" : ""
                      }`}
                    >
                      {item.text}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[8px] opacity-75">
                      {item.pinned && (
                        <span className="font-bold text-yellow-700 dark:text-yellow-300">
                          Fissata
                        </span>
                      )}
                      {itemTag !== "none" && (
                        <span className={`rounded px-1 font-bold ${TAG_META[itemTag].badge}`}>
                          {TAG_META[itemTag].label}
                        </span>
                      )}
                      <span>{item.timeLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {onSetItemTag && (
                    <button
                      type="button"
                      onClick={() => onSetItemTag(item.id, cycleTag(itemTag))}
                      title="Cambia tag"
                      className="rounded p-1 opacity-70 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <span className={`block h-2 w-2 rounded-full ${TAG_META[itemTag].dot}`} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? "Rimuovi evidenza" : "Fissa in alto"}
                    className={`rounded p-1 transition cursor-pointer ${
                      item.pinned
                        ? "text-yellow-600 opacity-100 dark:text-yellow-300"
                        : "opacity-65 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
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
                    className="rounded p-1 text-rose-500 opacity-65 transition hover:bg-rose-500/15 hover:opacity-100 cursor-pointer"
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
            );
          })}
        </div>
      )}
    </div>
  );
};
