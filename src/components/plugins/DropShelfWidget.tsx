import React, { useMemo, useRef, useState } from "react";
import {
  DropShelfItem,
  DropShelfStatePayload,
  LanShareStatusPayload,
} from "../../types/plugins";
import { beginPointerNativeDrag } from "../../utils/nativeDrag";
import { buildQrSvgPath, encodeQrMatrix } from "../../utils/qrCodeCore";

function formatCountdown(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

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
  lanShareStatus?: LanShareStatusPayload;
  lanShareBusy?: boolean;
  lanShareError?: string | null;
  lanShareRemainingSec?: number;
  onStartLanShare?: (durationMinutes: number) => void;
  onStopLanShare?: () => void;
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
  lanShareStatus,
  lanShareBusy = false,
  lanShareError = null,
  lanShareRemainingSec = 0,
  onStartLanShare,
  onStopLanShare,
}) => {
  const count = shelf.items.length;
  const suppressClickRef = useRef(false);
  const [showQrView, setShowQrView] = useState(false);
  const [durationMins, setDurationMins] = useState<5 | 10 | 30>(10);
  const [urlCopied, setUrlCopied] = useState(false);

  const lanActive = Boolean(lanShareStatus?.active && lanShareStatus?.url);
  const qrData = useMemo(() => {
    if (!lanShareStatus?.active || !lanShareStatus?.url) return null;
    try {
      return buildQrSvgPath(encodeQrMatrix(lanShareStatus.url), 3);
    } catch {
      return null;
    }
  }, [lanShareStatus?.active, lanShareStatus?.url]);

  const handleCopyLanUrl = () => {
    const u = lanShareStatus?.url;
    if (!u) return;
    navigator.clipboard?.writeText(u).catch(() => {});
    setUrlCopied(true);
    window.setTimeout(() => setUrlCopied(false), 1600);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex h-full min-w-0 flex-col justify-between rounded-2xl border p-2.5 transition-colors ${
        isDragOverBar
          ? "wdi-accent-border-strong wdi-accent-soft wdi-accent-ring-2"
          : "wdi-accent-card"
      }`}
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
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
              className="select-none rounded wdi-accent-chip wdi-accent-chip-hover px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums cursor-grab active:cursor-grabbing"
            >
              ⋮⋮ {count} · {shelf.totalSizeLabel}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onStartLanShare && (
            <button
              type="button"
              onClick={() => setShowQrView((v) => !v)}
              aria-pressed={showQrView}
              title={
                lanActive
                  ? "Condivisione Wi-Fi attiva · mostra o nascondi il QR"
                  : "Condividi o ricevi file dal telefono via Wi-Fi / QR"
              }
              className={`relative flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[9px] font-bold transition cursor-pointer ${
                showQrView
                  ? "wdi-accent-solid shadow-2xs"
                  : lanActive
                  ? "bg-emerald-500/18 text-emerald-700 hover:bg-emerald-500/28 dark:text-emerald-300"
                  : "bg-black/6 opacity-80 hover:bg-black/12 hover:opacity-100 dark:bg-white/10 dark:hover:bg-white/16"
              }`}
            >
              <svg
                className="h-3 w-3 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path strokeLinecap="round" d="M14 14h3v3h-3zM20 14v3M14 20h7" />
              </svg>
              <span>{showQrView ? "← File" : "QR"}</span>
              {lanActive && !showQrView && (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              )}
            </button>
          )}

          {!showQrView && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onPickFiles}
              className="rounded-lg wdi-accent-chip wdi-accent-chip-hover px-2 py-0.5 text-[9.5px] font-bold transition disabled:opacity-40 cursor-pointer"
            >
              + Aggiungi
            </button>
          )}

          {!showQrView && count > 0 && (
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

      {/* Vista inline Condivisione Wi-Fi / QR locale */}
      {showQrView && onStartLanShare ? (
        <div className="my-1.5 flex flex-1 flex-col justify-between gap-2 rounded-xl border border-black/8 bg-white/60 p-2.5 dark:border-white/10 dark:bg-white/4">
          {lanShareError && (
            <div className="rounded-lg bg-rose-500/15 px-2 py-1 text-[9px] font-medium text-rose-600 dark:text-rose-300">
              {lanShareError}
            </div>
          )}

          {lanActive && lanShareStatus?.url ? (
            <div className="flex flex-1 items-center gap-2.5">
              <div className="flex shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-black/10">
                {qrData ? (
                  <svg
                    role="img"
                    aria-label="Codice QR condivisione Wi-Fi"
                    viewBox={`0 0 ${qrData.size} ${qrData.size}`}
                    shapeRendering="crispEdges"
                    className="h-24 w-24"
                  >
                    <rect width={qrData.size} height={qrData.size} fill="#ffffff" />
                    <path d={qrData.path} fill="#09090b" />
                  </svg>
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center text-[8.5px] text-zinc-500">
                    QR non disp.
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/18 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    Wi-Fi attiva
                  </span>
                  <span className="text-[9px] font-bold tabular-nums opacity-75">
                    {formatCountdown(lanShareRemainingSec)}
                  </span>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-white/90 px-1.5 py-1 dark:border-white/12 dark:bg-zinc-900">
                  <span
                    title={lanShareStatus.url}
                    className="min-w-0 flex-1 truncate font-mono text-[8px]"
                  >
                    {lanShareStatus.url}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyLanUrl}
                    className="shrink-0 rounded bg-black/8 px-1.5 py-0.5 text-[8px] font-bold hover:bg-black/15 dark:bg-white/12 dark:hover:bg-white/20 cursor-pointer"
                  >
                    {urlCopied ? "OK" : "Copia"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[8.5px] opacity-75 tabular-nums">
                  <span>{count} condivisi</span>
                  <span>·</span>
                  <span>{lanShareStatus.receivedCount} ricevuti</span>
                  <span>·</span>
                  <span>{lanShareStatus.sentCount} inviati</span>
                </div>

                {lanShareStatus.lastEvent && (
                  <div className="truncate text-[8px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {lanShareStatus.lastEvent}
                  </div>
                )}

                <button
                  type="button"
                  disabled={lanShareBusy}
                  onClick={() => onStopLanShare?.()}
                  className="w-full rounded-lg bg-rose-500/15 py-1 text-[9.5px] font-bold text-rose-600 transition hover:bg-rose-500/25 disabled:opacity-45 dark:text-rose-300 cursor-pointer"
                >
                  {lanShareBusy ? "Chiusura..." : "Termina sessione"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-1 text-center">
              <div className="text-[10.5px] font-bold">
                Scambio file Telefono ↔ PC
              </div>
              <div className="max-w-60 text-[8.5px] leading-snug opacity-70">
                Apre un link locale temporaneo con QR sulla tua rete Wi-Fi per inviare file alla mensola o scaricarli sul telefono.
              </div>
              <div className="flex items-center gap-1">
                {([5, 10, 30] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMins(m)}
                    className={`rounded-md px-2 py-0.5 text-[8.5px] font-bold transition cursor-pointer ${
                      durationMins === m
                        ? "wdi-accent-solid shadow-2xs"
                        : "bg-black/6 opacity-75 hover:opacity-100 dark:bg-white/10"
                    }`}
                  >
                    {m} min
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={lanShareBusy}
                onClick={() => onStartLanShare(durationMins)}
                className="wdi-accent-solid mt-0.5 rounded-xl px-3.5 py-1.5 text-[9.5px] font-bold shadow-xs transition disabled:opacity-45 cursor-pointer"
              >
                {lanShareBusy ? "Avvio server..." : "Avvia & genera QR"}
              </button>
              <div className="text-[7.5px] opacity-55">
                Solo LAN · scadenza automatica · senza cloud
              </div>
            </div>
          )}
        </div>
      ) : count === 0 ? (
        <div
          onClick={onPickFiles}
          className={`my-1.5 flex flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed px-2.5 py-4 text-center transition cursor-pointer ${
            isDragOverBar
              ? "wdi-accent-border-strong wdi-accent-soft"
              : "wdi-accent-dashed"
          }`}
        >
          <svg
            className="h-5 w-5 wdi-accent-icon"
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
          <div className="mt-1.5 max-h-36.5 flex-1 space-y-1 overflow-y-auto pr-0.5">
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
                  className="wdi-accent-row-hover group flex select-none items-center justify-between gap-1.5 rounded-xl border border-black/5 bg-white/70 px-2 py-1 transition dark:border-white/10 dark:bg-white/4 cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span
                      className={`shrink-0 rounded px-1 py-0.2 text-[7.5px] font-bold ${badge.color}`}
                    >
                      {badge.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[10.5px] font-semibold leading-tight wdi-group-hover-accent-text">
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
                      className="rounded p-1 text-[8.5px] font-semibold opacity-0 transition hover:bg-black/10 group-hover:opacity-80 hover:opacity-100! dark:hover:bg-white/15 cursor-pointer"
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
                      className="rounded p-1 opacity-0 transition hover:bg-black/10 group-hover:opacity-80 hover:opacity-100! dark:hover:bg-white/15 cursor-pointer"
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
          <div className="mt-2 flex items-center gap-1 border-t wdi-accent-divider pt-2">
            <button
              type="button"
              onClick={() => onCopyFilesToClipboard(null)}
              title="Copia tutti i file negli appunti di Windows per incollarli con Ctrl+V in Gmail, WhatsApp o cartelle"
              className="wdi-accent-solid flex min-w-0 flex-1 items-center justify-center truncate rounded-xl px-2 py-1.5 text-[9.5px] font-bold shadow-xs transition cursor-pointer"
            >
              <span>Copia ({count})</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={onCreateZipArchive}
              title="Crea un archivio .zip sul Desktop con tutti i file della mensola"
              className="wdi-accent-border-strong wdi-accent-text wdi-accent-row-hover shrink-0 rounded-xl border bg-white/80 px-2 py-1.5 text-[9.5px] font-bold transition disabled:opacity-40 dark:bg-zinc-900 cursor-pointer"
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
                className="wdi-accent-border-strong wdi-accent-text wdi-accent-row-hover shrink-0 rounded-xl border bg-white/80 px-2 py-1.5 text-[9.5px] font-bold transition dark:bg-zinc-900 cursor-pointer"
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
