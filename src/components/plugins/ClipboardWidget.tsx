import React, { useState } from "react";
import {
  ClipboardPreferences,
  ClipboardStatePayload,
} from "../../types/plugins";

interface ClipboardExpandedCardProps {
  clipboard: ClipboardStatePayload;
  prefs: ClipboardPreferences;
  feedbackId: string | null;
  onTriggerItem: (id: string, autoPaste: boolean) => void;
  onTogglePin: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onClearHistory: () => void;
  onSendToNotes?: (text: string) => void;
  onSendImageToShelf?: (filePath: string) => void;
}

export const ClipboardExpandedCard: React.FC<ClipboardExpandedCardProps> = ({
  clipboard,
  prefs,
  feedbackId,
  onTriggerItem,
  onTogglePin,
  onDeleteItem,
  onClearHistory,
  onSendToNotes,
  onSendImageToShelf,
}) => {
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const filteredItems = q
    ? clipboard.items.filter((item) => {
        if (item.itemType === "image") {
          return (
            "immagine".includes(q) ||
            "img".includes(q) ||
            item.preview.toLowerCase().includes(q)
          );
        }
        return item.text.toLowerCase().includes(q);
      })
    : clipboard.items;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex h-full min-w-0 flex-col justify-between rounded-2xl border border-orange-500/15 bg-orange-500/[0.06] p-2.5 dark:border-orange-400/15 dark:bg-orange-400/[0.08]"
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[9px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-300">
            Appunti
          </span>
          <span className="rounded bg-orange-500/15 px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums text-orange-700 dark:text-orange-300">
            {clipboard.items.length}/{clipboard.maxItems}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {!clipboard.trackingEnabled && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[8.5px] font-bold text-amber-700 dark:text-amber-300">
              In pausa
            </span>
          )}
          {clipboard.items.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              title="Svuota cronologia non fissata"
              className="rounded-lg px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
            >
              Svuota
            </button>
          )}
        </div>
      </div>

      {/* Campo filtro rapido quando ci sono almeno 3 voci */}
      {clipboard.items.length >= 3 && (
        <div className="mt-1.5">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtra testi o scrivi 'img'..."
            className="w-full rounded-lg border border-orange-500/30 bg-white/85 px-2 py-1 text-[10.5px] outline-none placeholder:opacity-55 focus:border-orange-500 dark:border-white/15 dark:bg-zinc-900/90"
          />
        </div>
      )}

      {/* Elenco testi e immagini salvati */}
      {filteredItems.length === 0 ? (
        <div className="my-1.5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-orange-500/35 bg-orange-500/[0.04] px-3 py-4 text-center">
          <div className="text-[11px] font-semibold opacity-80">
            {q ? "Nessun risultato" : "Cronologia appunti vuota"}
          </div>
          <div className="mt-0.5 text-[9.5px] opacity-75">
            {q
              ? "Prova con un altro termine di ricerca."
              : "Copia un testo o un'immagine (Ctrl + C) per salvarli qui automaticamente."}
          </div>
        </div>
      ) : (
        <div className="mt-1.5 max-h-[168px] flex-1 space-y-1 overflow-y-auto pr-0.5">
          {filteredItems.map((item) => {
            const isFeedback = feedbackId === item.id;
            const isImage = item.itemType === "image";
            return (
              <div
                key={item.id}
                onClick={() => onTriggerItem(item.id, prefs.autoPasteOnClick)}
                title={
                  prefs.autoPasteOnClick
                    ? isImage
                      ? "Clicca per incollare l'immagine nella finestra attiva"
                      : "Clicca per incollare subito nella finestra attiva"
                    : "Clicca per copiare negli appunti"
                }
                className={`group flex items-start justify-between gap-1.5 rounded-xl border px-2 py-1.5 transition cursor-pointer ${
                  isFeedback
                    ? "border-emerald-500/60 bg-emerald-500/15"
                    : item.pinned
                    ? "border-orange-500/40 bg-orange-500/[0.08] hover:bg-orange-500/[0.15]"
                    : "border-black/5 bg-black/[0.03] hover:bg-orange-500/12 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-orange-500/15"
                }`}
              >
                <div className="min-w-0 flex-1">
                  {isImage ? (
                    <div className="flex items-center gap-2">
                      {item.imageDataUrl && (
                        <img
                          src={item.imageDataUrl}
                          alt={item.preview}
                          className="h-9 w-14 shrink-0 rounded-md border border-black/10 bg-white object-cover dark:border-white/15 dark:bg-zinc-900"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[10px] font-semibold leading-snug">
                          {item.preview}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[8.5px] opacity-75">
                          {item.pinned && (
                            <span className="font-bold text-orange-600 dark:text-orange-300">
                              Fissato
                            </span>
                          )}
                          <span className="rounded bg-violet-500/20 px-1 font-bold text-violet-700 dark:text-violet-300">
                            IMG
                          </span>
                          <span>{item.timeLabel}</span>
                          {isFeedback && (
                            <span className="font-bold text-emerald-600 dark:text-emerald-300">
                              {prefs.autoPasteOnClick ? "Incollata!" : "Copiata!"}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="line-clamp-2 break-all text-[10.5px] font-medium leading-snug">
                        {item.preview}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[9px] opacity-75">
                        {item.pinned && (
                          <span className="font-bold text-orange-600 dark:text-orange-300">
                            Fissato
                          </span>
                        )}
                        {item.isUrl && (
                          <span className="rounded bg-sky-500/20 px-1 font-bold text-sky-700 dark:text-sky-300">
                            URL
                          </span>
                        )}
                        <span>{item.timeLabel}</span>
                        <span>· {item.charCount} car.</span>
                        {isFeedback && (
                          <span className="font-bold text-emerald-600 dark:text-emerald-300">
                            {prefs.autoPasteOnClick ? "Incollato!" : "Copiato!"}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Azioni rapide: Fissa, Copia solo, →Note / →Mensola, Elimina */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-0.5 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? "Rimuovi fissaggio" : "Fissa in alto"}
                    className={`rounded p-1 text-[10px] transition cursor-pointer ${
                      item.pinned
                        ? "text-orange-600 opacity-100 dark:text-orange-300"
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
                    onClick={() => onTriggerItem(item.id, false)}
                    title="Copia solo negli appunti"
                    className="rounded p-1 opacity-65 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <svg
                      className="h-3 w-3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
                      />
                    </svg>
                  </button>

                  {!isImage && onSendToNotes && (
                    <button
                      type="button"
                      onClick={() => onSendToNotes(item.text)}
                      title="Invia testo come nota in Focus"
                      className="rounded px-1 py-0.5 text-[8px] font-bold text-yellow-700 opacity-70 transition hover:bg-yellow-500/20 hover:opacity-100 dark:text-yellow-300 cursor-pointer"
                    >
                      →Note
                    </button>
                  )}

                  {isImage && item.imageFilePath && onSendImageToShelf && (
                    <button
                      type="button"
                      onClick={() => onSendImageToShelf(item.imageFilePath!)}
                      title="Aggiungi immagine all'Area di Appoggio File"
                      className="rounded px-1 py-0.5 text-[8px] font-bold text-cyan-700 opacity-75 transition hover:bg-cyan-500/20 hover:opacity-100 dark:text-cyan-300 cursor-pointer"
                    >
                      →Mensola
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    title="Elimina voce"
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
