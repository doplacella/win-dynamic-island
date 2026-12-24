import React, { useMemo, useState } from "react";
import {
  ClipboardPreferences,
  ClipboardStatePayload,
} from "../../types/plugins";
import {
  ClipboardSensitivityKind,
  detectSensitiveClipboardText,
  filterClipboardItems,
  getSensitiveBadgeLabel,
  maskSensitivePreview,
} from "../../utils/clipboardCore";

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
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const sensitivityMap = useMemo(() => {
    const map = new Map<string, ClipboardSensitivityKind>();
    for (const item of clipboard.items) {
      if (item.itemType !== "image") {
        map.set(item.id, detectSensitiveClipboardText(item.text));
      }
    }
    return map;
  }, [clipboard.items]);

  const filteredItems = useMemo(
    () => filterClipboardItems(clipboard.items, "all", query, sensitivityMap),
    [clipboard.items, query, sensitivityMap]
  );

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const q = query.trim();
  const showStatusBadges =
    !clipboard.trackingEnabled || (prefs.autoClearSensitiveMinutes ?? 0) > 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex h-full min-w-0 flex-col justify-between border-r wdi-accent-divider pr-3"
    >
      {/* Barra ricerca + icona cestino Svuota (senza titolo, conteggio o categorie) */}
      {(clipboard.items.length > 0 || q.length > 0) && (
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 opacity-55"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtra appunti, link o 'img'..."
              aria-label="Filtra cronologia appunti"
              className="h-7 w-full rounded-lg border border-transparent wdi-accent-border-focus bg-black/5 pl-7 pr-6 text-[11px] outline-none placeholder:opacity-55 dark:bg-white/8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Svuota ricerca appunti"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold opacity-60 hover:opacity-100 cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          {clipboard.items.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              title="Svuota cronologia non fissata"
              aria-label="Svuota cronologia appunti non fissata"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
            >
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                viewBox="0 0 24 24"
              >
                <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Badge di stato discreti solo se tracciamento in pausa o auto-rimozione attiva */}
      {showStatusBadges && (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {(prefs.autoClearSensitiveMinutes ?? 0) > 0 && (
            <span
              title={`Rimozione automatica di OTP, chiavi e password dopo ${prefs.autoClearSensitiveMinutes} min`}
              className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300"
            >
              Auto {prefs.autoClearSensitiveMinutes}m
            </span>
          )}
          {!clipboard.trackingEnabled && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              In pausa
            </span>
          )}
        </div>
      )}

      {/* Elenco testi e immagini salvati */}
      {filteredItems.length === 0 ? (
        <div className={`${clipboard.items.length > 0 || q.length > 0 || showStatusBadges ? "mt-1.5" : ""} flex flex-1 flex-col items-center justify-center rounded-xl bg-black/3 px-3 py-4 text-center dark:bg-white/4`}>
          <div className="text-[11px] font-semibold opacity-80">
            {q ? "Nessun risultato" : "Cronologia appunti vuota"}
          </div>
          <div className="mt-0.5 text-[10px] opacity-75">
            {q
              ? "Prova con un altro termine di ricerca."
              : "Copia un testo o un'immagine (Ctrl + C) per salvarli qui automaticamente."}
          </div>
        </div>
      ) : (
        <div className="mt-1.5 max-h-47 flex-1 space-y-1 overflow-y-auto pr-0.5">
          {filteredItems.map((item) => {
            const isFeedback = feedbackId === item.id;
            const isImage = item.itemType === "image";
            const sensitiveKind = isImage
              ? null
              : sensitivityMap.get(item.id) ?? null;
            const isMasked = Boolean(sensitiveKind) && !revealedIds[item.id];
            const displayPreview = sensitiveKind && isMasked
              ? maskSensitivePreview(item.text, sensitiveKind)
              : item.preview;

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
                className={`group flex items-start justify-between gap-1.5 rounded-xl px-2 py-1.5 transition cursor-pointer ${
                  isFeedback
                    ? "bg-emerald-500/18"
                    : item.pinned
                    ? "wdi-accent-soft wdi-accent-soft-hover"
                    : "bg-black/3 wdi-accent-row-hover dark:bg-white/4"
                }`}
              >
                <div className="min-w-0 flex-1">
                  {isImage ? (
                    <div className="flex items-center gap-2">
                      {item.imageDataUrl && (
                        <img
                          src={item.imageDataUrl}
                          alt={item.preview}
                          className="h-9 w-14 shrink-0 rounded-md bg-white object-cover ring-1 ring-black/8 dark:bg-zinc-900 dark:ring-white/12"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[10px] font-semibold leading-snug">
                          {item.preview}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] opacity-75">
                          {item.pinned && (
                            <span className="font-bold wdi-accent-text">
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
                      <div
                        className={`line-clamp-2 break-all text-[11px] font-medium leading-snug ${
                          isMasked ? "font-mono tracking-wider opacity-85" : ""
                        }`}
                      >
                        {displayPreview}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] opacity-75">
                        {item.pinned && (
                          <span className="font-bold wdi-accent-text">
                            Fissato
                          </span>
                        )}
                        {sensitiveKind && (
                          <span className="rounded bg-amber-500/20 px-1 font-bold text-amber-800 dark:text-amber-300">
                            {getSensitiveBadgeLabel(sensitiveKind)}
                          </span>
                        )}
                        {item.isUrl && (
                          <span className="rounded wdi-accent-chip px-1 font-bold">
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

                {/* Azioni rapide: Mostra/Nascondi (se sensibile), Fissa, Copia solo, →Note / →Mensola, Elimina */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex shrink-0 items-center gap-0.5"
                >
                  {sensitiveKind && (
                    <button
                      type="button"
                      onClick={() => toggleReveal(item.id)}
                      aria-label={isMasked ? "Mostra valore sensibile" : "Nascondi valore sensibile"}
                      title={isMasked ? "Mostra testo" : "Nascondi testo"}
                      className="rounded p-1 opacity-70 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      {isMasked ? (
                        <svg
                          className="h-3 w-3"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"
                          />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      ) : (
                        <svg
                          className="h-3 w-3"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3 3l18 18M10.58 10.58a2 2 0 1 0 2.83 2.83M9.88 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19M6.61 6.61A18.5 18.5 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.39-1.61"
                          />
                        </svg>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? "Rimuovi fissaggio" : "Fissa in alto"}
                    className={`rounded p-1 text-[10px] transition cursor-pointer ${
                      item.pinned
                        ? "wdi-accent-text opacity-100"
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

                  {!isImage && !sensitiveKind && onSendToNotes && (
                    <button
                      type="button"
                      onClick={() => onSendToNotes(item.text)}
                      title="Invia testo come nota in Focus"
                      className="rounded px-1 py-0.5 text-[10px] font-bold wdi-accent-text wdi-accent-soft-hover opacity-75 transition hover:opacity-100 cursor-pointer"
                    >
                      →Note
                    </button>
                  )}

                  {isImage && item.imageFilePath && onSendImageToShelf && (
                    <button
                      type="button"
                      onClick={() => onSendImageToShelf(item.imageFilePath!)}
                      title="Aggiungi immagine all'Area di Appoggio File"
                      className="rounded px-1 py-0.5 text-[10px] font-bold wdi-accent-text wdi-accent-soft-hover opacity-80 transition hover:opacity-100 cursor-pointer"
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
