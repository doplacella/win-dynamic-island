import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  ScreenshotItem,
  ScreenshotPreferences,
  ScreenshotStatePayload,
} from "../../types/plugins";

interface ScreenshotExpandedCardProps {
  screenshots: ScreenshotStatePayload;
  prefs: ScreenshotPreferences;
  copiedId: string | null;
  onCaptureNow: () => void;
  onRefresh: () => void;
  onOpenFolder: () => void;
  onOpenFile: (filePath: string) => void;
  onDeleteFile?: (filePath: string) => void;
  onSendToShelf?: (filePath: string) => void;
  onSendToFileTools?: (filePath: string) => void;
  onCopyToClipboard: (id: string, filePath: string) => void;
  ocrBusy?: boolean;
  ocrFeedback?: string | null;
  onExtractText?: (filePath: string) => void;
}

export const ScreenshotExpandedCard: React.FC<ScreenshotExpandedCardProps> = ({
  screenshots,
  prefs,
  copiedId,
  onCaptureNow,
  onRefresh,
  onOpenFolder,
  onOpenFile,
  onDeleteFile,
  onSendToShelf,
  onSendToFileTools,
  onCopyToClipboard,
  ocrBusy = false,
  ocrFeedback = null,
  onExtractText,
}) => {
  const visibleItems: ScreenshotItem[] = screenshots.items.slice(
    0,
    prefs.maxItems
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  useEffect(() => {
    if (selectedIndex >= visibleItems.length) {
      setSelectedIndex(Math.max(0, visibleItems.length - 1));
    }
  }, [visibleItems.length, selectedIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (visibleItems.length === 0) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev - 1 < 0 ? visibleItems.length - 1 : prev - 1
        );
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev + 1 >= visibleItems.length ? 0 : prev + 1
        );
      } else if (e.key === "Delete" && onDeleteFile) {
        const cur = visibleItems[selectedIndex];
        if (!cur) return;
        e.preventDefault();
        setConfirmDeletePath(cur.filePath);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visibleItems, selectedIndex, onDeleteFile]);

  const currentItem = visibleItems[selectedIndex] ?? null;

  const stepCover = (delta: number) => {
    if (visibleItems.length === 0) return;
    setSelectedIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return visibleItems.length - 1;
      if (next >= visibleItems.length) return 0;
      return next;
    });
  };

  const handleCoverPrimaryAction = (item: ScreenshotItem) => {
    if (prefs.defaultCoverAction === "open") {
      onOpenFile(item.filePath);
    } else {
      onCopyToClipboard(item.id, item.filePath);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="grid grid-cols-2 items-stretch gap-2.5"
    >
      {/* SEZIONE DI SINISTRA: Titolo/contatore, Stato vuoto / Palco Cover-Flow 3D, Puntini e Barra inferiore */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl border wdi-accent-card p-2.5">
        {visibleItems.length > 0 && (
          <div className="mb-1.5 flex items-center justify-end gap-1.5">
            <span className="shrink-0 rounded wdi-accent-chip px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums">
              {selectedIndex + 1}/{visibleItems.length}
            </span>
          </div>
        )}

        {/* GALLERIA STILE RACCOLTA CD (COVER FLOW) */}
        {visibleItems.length === 0 ? (
          <div className="my-auto flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed wdi-accent-dashed px-3 py-4 text-center">
            <div className="text-[11px] font-semibold opacity-80">
              Nessuno screenshot salvato
            </div>
            <div className="mt-0.5 text-[9.5px] opacity-60">
              Premi Cattura o Win + Shift + S per riempire la raccolta CD.
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col justify-between">
            {/* Palco Cover-Flow 3D contenuto nella colonna sinistra */}
            <div
              onWheel={(e) => {
                e.stopPropagation();
                if (e.deltaY > 0 || e.deltaX > 0) stepCover(1);
                else stepCover(-1);
              }}
              style={{ perspective: "760px" }}
              className="relative flex h-27 w-full items-center justify-center overflow-hidden rounded-xl bg-linear-to-b from-black/4 to-black/11 dark:from-white/3 dark:to-black/45"
            >
              {/* Frecce laterali navigazione dischi */}
              {visibleItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => stepCover(-1)}
                    title="Screenshot precedente"
                    className="absolute left-1 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-xs font-bold text-white shadow backdrop-blur-sm transition hover:bg-black/80 cursor-pointer"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => stepCover(1)}
                    title="Screenshot successivo"
                    className="absolute right-1 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-xs font-bold text-white shadow backdrop-blur-sm transition hover:bg-black/80 cursor-pointer"
                  >
                    ›
                  </button>
                </>
              )}

              {/* Custodie CD / Cover Flow */}
              {visibleItems.map((item, idx) => {
                const offset = idx - selectedIndex;
                if (Math.abs(offset) > 2) return null;

                const isCenter = offset === 0;
                const translateX = offset * 40;
                const scale = isCenter ? 1 : Math.abs(offset) === 1 ? 0.8 : 0.64;
                const rotateY = offset === 0 ? 0 : offset < 0 ? 28 : -28;
                const opacity = isCenter ? 1 : Math.abs(offset) === 1 ? 0.8 : 0.42;
                const zIndex = 20 - Math.abs(offset) * 5;

                return (
                  <motion.div
                    key={item.id}
                    initial={false}
                    animate={{
                      x: translateX,
                      scale,
                      rotateY,
                      opacity,
                    }}
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    style={{ zIndex, transformStyle: "preserve-3d" }}
                    onClick={() => {
                      if (isCenter) {
                        handleCoverPrimaryAction(item);
                      } else {
                        setSelectedIndex(idx);
                      }
                    }}
                    title={
                      isCenter
                        ? `${item.fileName} (${
                            prefs.defaultCoverAction === "open"
                              ? "clic per aprire"
                              : "clic per copiare"
                          })`
                        : `Seleziona ${item.fileName}`
                    }
                    className={`absolute flex h-21 w-33.5 overflow-hidden rounded-lg border shadow-lg cursor-pointer select-none ${
                      isCenter
                        ? "wdi-accent-border-strong wdi-accent-ring-2 shadow-black/35"
                        : "border-white/25 shadow-black/25"
                    }`}
                  >
                    {/* Costina sinistra stile custodia CD */}
                    <div className="h-full w-2 shrink-0 border-r border-white/20 bg-linear-to-b from-zinc-200 via-zinc-400 to-zinc-300 dark:from-zinc-700 dark:via-zinc-900 dark:to-zinc-800" />

                    {/* Copertina immagine screenshot */}
                    <div className="relative h-full flex-1 bg-zinc-900">
                      <img
                        src={item.thumbnailDataUrl}
                        alt={item.fileName}
                        draggable={false}
                        className="h-full w-full object-cover"
                      />
                      {/* Riflesso lucido diagonale tipo custodia CD */}
                      <div className="pointer-events-none absolute inset-0 bg-linear-to-tr from-transparent via-white/10 to-white/25" />
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Indicatori puntini raccolta */}
            {visibleItems.length > 1 && (
              <div className="mt-1.5 flex items-center justify-center gap-1">
                {visibleItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    aria-label={`Screenshot ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === selectedIndex
                        ? "wdi-accent-bg w-4"
                        : "w-1.5 bg-zinc-400/45 hover:bg-zinc-400"
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Barra metadati + azioni rapide sullo screenshot selezionato */}
            {currentItem && (
              <div className="mt-1.5 space-y-1 border-t wdi-accent-divider pt-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10px] font-semibold leading-tight">
                      {currentItem.fileName}
                    </div>
                    <div className="text-[8.5px] tabular-nums opacity-65">
                      {currentItem.timeLabel} · {currentItem.width}×{currentItem.height}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onCopyToClipboard(currentItem.id, currentItem.filePath)
                      }
                      className={`rounded-lg px-2 py-0.5 text-[9px] font-bold transition cursor-pointer ${
                        copiedId === currentItem.id
                          ? "bg-emerald-500 text-white"
                          : "wdi-accent-chip wdi-accent-chip-hover"
                      }`}
                    >
                      {copiedId === currentItem.id ? "Copiato!" : "Copia"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFile(currentItem.filePath)}
                      className="rounded-lg border border-black/15 px-1.5 py-0.5 text-[9px] font-semibold opacity-80 transition hover:opacity-100 dark:border-white/20 cursor-pointer"
                    >
                      Apri
                    </button>
                  </div>
                </div>

                {(onExtractText || onSendToShelf || onSendToFileTools || onDeleteFile) && (
                  <div className="flex flex-wrap items-center gap-1">
                    {onExtractText && (
                      <button
                        type="button"
                        disabled={ocrBusy}
                        onClick={() => onExtractText(currentItem.filePath)}
                        title="Estrai testo offline (Windows OCR) e copia negli appunti"
                        className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700 transition hover:bg-emerald-500/25 disabled:opacity-50 dark:text-emerald-300 cursor-pointer"
                      >
                        {ocrBusy ? "OCR…" : "Testo OCR"}
                      </button>
                    )}
                    {onSendToShelf && (
                      <button
                        type="button"
                        onClick={() => onSendToShelf(currentItem.filePath)}
                        className="flex-1 rounded-md wdi-accent-chip wdi-accent-chip-hover px-1.5 py-0.5 text-[8px] font-bold transition cursor-pointer"
                      >
                        → Mensola
                      </button>
                    )}
                    {onSendToFileTools && (
                      <button
                        type="button"
                        onClick={() => onSendToFileTools(currentItem.filePath)}
                        className="flex-1 rounded-md bg-black/6 px-1.5 py-0.5 text-[8px] font-bold opacity-85 transition hover:opacity-100 dark:bg-white/10 cursor-pointer"
                      >
                        → Strumenti
                      </button>
                    )}
                    {onDeleteFile && (
                      confirmDeletePath === currentItem.filePath ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteFile(currentItem.filePath);
                            setConfirmDeletePath(null);
                          }}
                          className="rounded-md bg-rose-500 px-1.5 py-0.5 text-[8px] font-bold text-white cursor-pointer"
                        >
                          Conferma
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePath(currentItem.filePath)}
                          title="Elimina screenshot (o tasto Canc)"
                          className="rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[8px] font-bold text-rose-600 hover:bg-rose-500/25 dark:text-rose-400 cursor-pointer"
                        >
                          Elimina
                        </button>
                      )
                    )}
                  </div>
                )}
                {ocrFeedback && (
                  <div
                    role="status"
                    className="truncate rounded-md bg-black/5 px-1.5 py-0.5 text-[8px] font-semibold opacity-85 dark:bg-white/10"
                    title={ocrFeedback}
                  >
                    {ocrFeedback}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SEZIONE DI DESTRA: Tile pulsanti Cattura, Apri cartella e Aggiorna */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl border wdi-accent-card p-2.5">
        <div className="grid flex-1 grid-cols-2 gap-2">
          {/* Tile Cattura */}
          <button
            type="button"
            onClick={onCaptureNow}
            title="Avvia Strumento di cattura (Win + Shift + S)"
            className="wdi-accent-border-strong wdi-accent-soft wdi-accent-soft-hover group col-span-2 flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition active:scale-99 cursor-pointer"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl wdi-accent-solid shadow-sm transition-transform group-hover:scale-105">
              <svg
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
                />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold leading-tight wdi-accent-text">
                Cattura
              </div>
              <div className="mt-0.5 text-[9px] leading-tight opacity-70">
                Strumento di cattura (Win + Shift + S)
              </div>
            </div>
          </button>

          {/* Tile Apri cartella */}
          <button
            type="button"
            onClick={onOpenFolder}
            title="Apri cartella Screenshot"
            className="wdi-accent-hover-border group flex flex-col items-center justify-center rounded-xl border border-black/8 bg-white/65 p-2.5 text-center transition hover:bg-white/95 active:scale-98 dark:border-white/10 dark:bg-white/4 dark:hover:bg-white/9 cursor-pointer"
          >
            <div className="wdi-accent-chip mb-1.5 flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-105">
              <svg
                className="h-5 w-5"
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
            </div>
            <div className="text-[10px] font-bold leading-tight">Cartella</div>
            <div className="mt-0.5 text-[8.5px] leading-tight opacity-65">
              Apri percorso
            </div>
          </button>

          {/* Tile Aggiorna */}
          <button
            type="button"
            onClick={onRefresh}
            title="Aggiorna raccolta"
            className="wdi-accent-hover-border group flex flex-col items-center justify-center rounded-xl border border-black/8 bg-white/65 p-2.5 text-center transition hover:bg-white/95 active:scale-98 dark:border-white/10 dark:bg-white/4 dark:hover:bg-white/9 cursor-pointer"
          >
            <div className="wdi-accent-chip mb-1.5 flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-105">
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
                />
              </svg>
            </div>
            <div className="text-[10px] font-bold leading-tight">Aggiorna</div>
            <div className="mt-0.5 text-[8.5px] leading-tight opacity-65">
              Ricarica raccolta
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
