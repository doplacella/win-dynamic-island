import React, { useRef } from "react";
import { DropShelfItem, DropShelfStatePayload } from "../../types/plugins";
import { beginPointerNativeDrag } from "../../utils/nativeDrag";

function shelfBadgeStyle(item: DropShelfItem): { label: string; color: string } {
  const shortExt = item.extension.slice(0, 4) || "FILE";
  switch (item.fileType) {
    case "folder":
      return {
        label: "DIR",
        color: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
      };
    case "doc":
      return {
        label: shortExt,
        color: "bg-sky-500/20 text-sky-700 dark:text-sky-300",
      };
    case "sheet":
      return {
        label: shortExt,
        color: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
      };
    case "slide":
      return {
        label: shortExt,
        color: "bg-orange-500/20 text-orange-700 dark:text-orange-300",
      };
    case "pdf":
      return {
        label: "PDF",
        color: "bg-rose-500/20 text-rose-600 dark:text-rose-300",
      };
    case "image":
      return {
        label: shortExt,
        color: "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300",
      };
    case "video":
    case "audio":
      return {
        label: shortExt,
        color: "bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300",
      };
    case "archive":
      return {
        label: shortExt,
        color: "bg-violet-500/20 text-violet-700 dark:text-violet-300",
      };
    default:
      return {
        label: shortExt,
        color: "bg-zinc-500/20 text-zinc-700 dark:text-zinc-300",
      };
  }
}

interface DropShelfExpandedCardProps {
  shelf: DropShelfStatePayload;
  isDragOverBar: boolean;
  isBusy: boolean;
  feedbackMsg: string | null;
  errorMsg: string | null;
  onPickFiles: () => void;
  onRemoveItem: (id: string) => void;
  onClearShelf: () => void;
  onOpenItem: (filePath: string) => void;
  onRevealItem: (filePath: string) => void;
  onCopyFilesToClipboard: (filePaths: string[] | null) => void;
  onCreateZipArchive: () => void;
  onSendToFileTools?: (filePaths: string[]) => void;
}

export const DropShelfExpandedCard: React.FC<DropShelfExpandedCardProps> = ({
  shelf,
  isDragOverBar,
  isBusy,
  feedbackMsg,
  errorMsg,
  onPickFiles,
  onRemoveItem,
  onClearShelf,
  onOpenItem,
  onRevealItem,
  onCopyFilesToClipboard,
  onCreateZipArchive,
  onSendToFileTools,
}) => {
  const count = shelf.items.length;
  const suppressClickRef = useRef(false);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex h-full min-w-0 flex-col justify-between rounded-2xl border p-2.5 transition-colors ${
        isDragOverBar
          ? "border-cyan-400 bg-cyan-500/20 ring-2 ring-cyan-400/60"
          : "border-cyan-500/15 bg-cyan-500/[0.06] dark:border-cyan-400/15 dark:bg-cyan-400/[0.08]"
      }`}
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="truncate text-[9px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            Area di Appoggio
          </span>
          {count > 0 && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                beginPointerNativeDrag(
                  e,
                  shelf.items.map((it) => it.filePath)
                );
              }}
              title="Trascina fuori tutti i file parcheggiati verso Esplora Risorse o il Desktop"
              className="select-none rounded bg-cyan-500/20 px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums text-cyan-800 hover:bg-cyan-500/30 dark:text-cyan-200 cursor-grab active:cursor-grabbing"
            >
              ⋮⋮ {count} · {shelf.totalSizeLabel}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={onPickFiles}
            className="rounded-lg bg-cyan-500/20 px-2 py-0.5 text-[9.5px] font-bold text-cyan-800 transition hover:bg-cyan-500/30 disabled:opacity-40 dark:text-cyan-200 cursor-pointer"
          >
            + Aggiungi
          </button>

          {count > 0 && (
            <button
              type="button"
              onClick={onClearShelf}
              title="Svuota area di appoggio"
              className="rounded-lg px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
            >
              Svuota
            </button>
          )}
        </div>
      </div>

      {/* Feedback / Errori */}
      {feedbackMsg && (
        <div className="mt-1.5 rounded-lg bg-emerald-500/15 px-2 py-1 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
          {feedbackMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mt-1.5 rounded-lg bg-rose-500/15 px-2 py-1 text-[9.5px] text-rose-600 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Zona Drop o Elenco File Parcheggiati */}
      {count === 0 ? (
        <div
          onClick={onPickFiles}
          className={`my-1.5 flex flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed px-2.5 py-4 text-center transition cursor-pointer ${
            isDragOverBar
              ? "border-cyan-400 bg-cyan-500/15"
              : "border-cyan-500/30 bg-white/45 hover:bg-cyan-500/10 dark:border-cyan-400/25 dark:bg-white/[0.03]"
          }`}
        >
          <svg
            className="h-5 w-5 text-cyan-600 dark:text-cyan-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16V4m0 0l-4 4m4-4l4 4M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"
            />
          </svg>
          <div className="mt-1 text-[10.5px] font-bold">
            {isDragOverBar
              ? "Rilascia qui per parcheggiare i file!"
              : "Trascina qui file o cartelle da qualsiasi finestra"}
          </div>
          <div className="mt-0.5 text-[9px] opacity-65">
            Raccogli file da cartelle diverse, copiali insieme (Ctrl+V) o comprimili in .zip
          </div>
        </div>
      ) : (
        <>
          <div className="mt-1.5 max-h-[146px] flex-1 space-y-1 overflow-y-auto pr-0.5">
            {shelf.items.map((item) => {
              const badge = shelfBadgeStyle(item);
              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => {
                    if ((e.target as HTMLElement).closest("button")) return;
                    suppressClickRef.current = false;
                    beginPointerNativeDrag(e, [item.filePath], () => {
                      suppressClickRef.current = true;
                    });
                  }}
                  onClick={() => {
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    onOpenItem(item.filePath);
                  }}
                  title={`${item.filePath}\nTrascina verso Esplora Risorse/Desktop (OLE) o clicca per aprire`}
                  className="group flex select-none items-center justify-between gap-1.5 rounded-xl border border-black/5 bg-white/70 px-2 py-1 transition hover:bg-cyan-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-cyan-500/15 cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span
                      className={`shrink-0 rounded px-1 py-0.2 text-[7.5px] font-bold ${badge.color}`}
                    >
                      {badge.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[10.5px] font-semibold leading-tight group-hover:text-cyan-700 dark:group-hover:text-cyan-300">
                        {item.name}
                      </div>
                      <div className="truncate text-[8.5px] opacity-60">
                        {item.folderName} · {item.sizeLabel}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyFilesToClipboard([item.filePath]);
                      }}
                      title="Copia questo file negli appunti (Ctrl+V)"
                      className="rounded p-1 text-[8.5px] font-semibold opacity-0 transition hover:bg-black/10 group-hover:opacity-80 hover:!opacity-100 dark:hover:bg-white/15 cursor-pointer"
                    >
                      Copia
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRevealItem(item.filePath);
                      }}
                      title="Mostra in Esplora Risorse"
                      className="rounded p-1 opacity-0 transition hover:bg-black/10 group-hover:opacity-80 hover:!opacity-100 dark:hover:bg-white/15 cursor-pointer"
                    >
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
                          d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
                        />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveItem(item.id);
                      }}
                      title="Rimuovi dalla mensola"
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold text-rose-500 opacity-65 transition hover:bg-rose-500/15 hover:opacity-100 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Barra azioni batch stile Dropover */}
          <div className="mt-2 flex items-center gap-1 border-t border-cyan-500/15 pt-2">
            <button
              type="button"
              onClick={() => onCopyFilesToClipboard(null)}
              title="Copia tutti i file negli appunti di Windows per incollarli con Ctrl+V in Gmail, WhatsApp o cartelle"
              className="flex min-w-0 flex-1 items-center justify-center truncate rounded-xl bg-cyan-600 px-2 py-1.5 text-[9.5px] font-bold text-white shadow-xs transition hover:bg-cyan-500 cursor-pointer"
            >
              <span>Copia ({count})</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={onCreateZipArchive}
              title="Crea un archivio .zip sul Desktop con tutti i file della mensola"
              className="shrink-0 rounded-xl border border-cyan-500/30 bg-white/80 px-2 py-1.5 text-[9.5px] font-bold text-cyan-800 transition hover:bg-cyan-500/15 disabled:opacity-40 dark:border-cyan-400/25 dark:bg-zinc-900 dark:text-cyan-200 cursor-pointer"
            >
              <span>{isBusy ? "ZIP..." : ".zip"}</span>
            </button>

            {onSendToFileTools && (
              <button
                type="button"
                onClick={() =>
                  onSendToFileTools(
                    shelf.items.filter((i) => !i.isDir).map((i) => i.filePath)
                  )
                }
                title="Invia i file della mensola al pannello Strumenti File"
                className="shrink-0 rounded-xl border border-cyan-500/30 bg-white/80 px-2 py-1.5 text-[9.5px] font-bold text-cyan-800 transition hover:bg-cyan-500/15 dark:border-cyan-400/25 dark:bg-zinc-900 dark:text-cyan-200 cursor-pointer"
              >
                <span>Strumenti →</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
