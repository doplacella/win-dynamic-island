import React, { useMemo } from "react";
import { motion } from "motion/react";
import { LyricsPayload, MediaPayload } from "../../types/plugins";

interface MediaCompactProps {
  media: MediaPayload | null;
}

export const MediaCompact: React.FC<MediaCompactProps> = ({ media }) => {
  if (!media) {
    return (
      <div className="flex items-center gap-1.5 opacity-65">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
        <span className="truncate max-w-[95px]">Idle</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 min-w-0 max-w-[145px]">
      {media.thumbnail ? (
        <img
          src={media.thumbnail}
          alt=""
          className="h-3.5 w-3.5 shrink-0 rounded-full object-cover ring-1 ring-emerald-400/60"
        />
      ) : (
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
      )}

      <span className="truncate font-medium">{media.title}</span>

      <div className="flex h-2.5 items-end gap-[1.5px] shrink-0">
        {[0.4, 0.9, 0.6].map((base, idx) => (
          <motion.span
            key={idx}
            animate={
              media.isPlaying
                ? { scaleY: [base, 1, 0.35, base] }
                : { scaleY: 0.3 }
            }
            transition={
              media.isPlaying
                ? {
                    repeat: Infinity,
                    duration: 0.8 + idx * 0.15,
                    ease: "easeInOut",
                  }
                : { duration: 0.2 }
            }
            style={{ originY: 1 }}
            className="h-2.5 w-[2px] rounded-full bg-emerald-500"
          />
        ))}
      </div>
    </div>
  );
};

interface MediaExpandedCardProps {
  media: MediaPayload | null;
  lyrics: LyricsPayload;
  livePositionMs: number;
  showLyrics: boolean;
  onToggleLyrics: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekMs: (positionMs: number) => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export const MediaExpandedCard: React.FC<MediaExpandedCardProps> = ({
  media,
  lyrics,
  livePositionMs,
  showLyrics,
  onToggleLyrics,
  onTogglePlayPause,
  onNext,
  onPrev,
  onSeekMs,
}) => {
  const durationMs = media
    ? media.durationMs > 0
      ? media.durationMs
      : media.durationSec * 1000
    : 0;

  const clampedPosMs =
    durationMs > 0 ? Math.min(durationMs, Math.max(0, livePositionMs)) : Math.max(0, livePositionMs);

  const elapsedSec = Math.floor(clampedPosMs / 1000);
  const remainingSec =
    durationMs > 0 ? Math.max(0, Math.ceil((durationMs - clampedPosMs) / 1000)) : 0;

  const progressPct =
    durationMs > 0 ? Math.min(100, (clampedPosMs / durationMs) * 100) : 0;

  const subtitleText = useMemo(() => {
    if (!media) return "In attesa di riproduzione";
    const parts = [media.artist, media.album]
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : media.appName || "Sconosciuto";
  }, [media]);

  // Calcolo indice della riga attualmente cantata in base al timestamp corrente
  const activeLineIndex = useMemo(() => {
    if (!lyrics.lines.length) return -1;
    let idx = 0;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (clampedPosMs + 180 >= lyrics.lines[i].timeMs) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics.lines, clampedPosMs]);

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!media || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekMs(ratio * durationMs);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex items-stretch gap-3 rounded-2xl bg-emerald-500/[0.06] p-2.5 dark:bg-emerald-400/[0.08]"
    >
      {/* SEZIONE DI SINISTRA: Controlli e informazioni brano */}
      <div
        className={`flex flex-col justify-between min-w-0 ${
          showLyrics ? "w-[205px] shrink-0" : "w-full"
        }`}
      >
        {/* 1. Copertina e metadati (in alto) */}
        <div className="flex items-center gap-2.5 min-w-0">
          {media?.thumbnail ? (
            <img
              src={media.thumbnail}
              alt={media.album || media.title}
              className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-md ring-1 ring-black/10 dark:ring-white/15"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-600 shadow-sm dark:text-emerald-300">
              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
              </svg>
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div
              title={media?.title || "Nessun brano"}
              className="truncate text-[12px] font-bold leading-snug text-zinc-950 dark:text-white"
            >
              {media ? media.title : "Nessun brano"}
            </div>
            <div
              title={subtitleText}
              className="mt-0.5 truncate text-[10px] font-medium leading-tight text-zinc-600 dark:text-zinc-400"
            >
              {subtitleText}
            </div>
          </div>
        </div>

        {/* 2. Barra di avanzamento (al centro: tempo trascorso a sinistra, rimanente a destra) */}
        <div className="my-2.5">
          <div
            onClick={handleTimelineClick}
            title={durationMs > 0 ? "Clicca per spostarti nel brano" : undefined}
            className={`group relative h-1.5 w-full overflow-hidden rounded-full bg-black/12 dark:bg-white/15 ${
              durationMs > 0 ? "cursor-pointer" : ""
            }`}
          >
            <div
              className="h-full rounded-full bg-zinc-900 transition-[width] duration-150 dark:bg-white"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-1 flex items-center justify-between text-[9px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
            <span>{media ? formatTime(elapsedSec) : "0:00"}</span>
            <span>
              {media && durationMs > 0 ? `-${formatTime(remainingSec)}` : "-0:00"}
            </span>
          </div>
        </div>

        {/* 3. Comandi di riproduzione minimalisti (in basso: fumetto testi, riavvolgi, pausa, avanti veloce) */}
        <div className="flex items-center justify-between px-1">
          {/* Icona a forma di fumetto per attivare/disattivare i testi */}
          <button
            type="button"
            onClick={onToggleLyrics}
            title={
              showLyrics
                ? "Nascondi testo sincronizzato"
                : "Mostra testo sincronizzato"
            }
            aria-label="Attiva o disattiva testi"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
              showLyrics
                ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-950"
                : "text-zinc-600 hover:bg-black/10 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/12 dark:hover:text-white"
            }`}
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
              />
              <path strokeLinecap="round" d="M8.5 10.5h7M8.5 13.5h4.5" />
            </svg>
          </button>

          {/* Riavvolgi */}
          <button
            type="button"
            disabled={!media}
            onClick={onPrev}
            title="Riavvolgi / Precedente"
            aria-label="Riavvolgi"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-800 transition hover:bg-black/10 disabled:opacity-30 dark:text-zinc-200 dark:hover:bg-white/12 cursor-pointer"
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z" />
            </svg>
          </button>

          {/* Pausa / Riproduci */}
          <button
            type="button"
            disabled={!media}
            onClick={onTogglePlayPause}
            title={media?.isPlaying ? "Pausa" : "Riproduci"}
            aria-label={media?.isPlaying ? "Pausa" : "Riproduci"}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-white shadow-sm transition hover:scale-105 disabled:opacity-30 dark:bg-white dark:text-zinc-950 cursor-pointer"
          >
            {media?.isPlaying ? (
              <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg
                className="h-3.5 w-3.5 translate-x-[0.5px]"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>

          {/* Avanti veloce */}
          <button
            type="button"
            disabled={!media}
            onClick={onNext}
            title="Avanti veloce / Successivo"
            aria-label="Avanti veloce"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-800 transition hover:bg-black/10 disabled:opacity-30 dark:text-zinc-200 dark:hover:bg-white/12 cursor-pointer"
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" />
            </svg>
          </button>
        </div>
      </div>

      {/* SEZIONE DI DESTRA: Testo sincronizzato / Karaoke */}
      {showLyrics && (
        <>
          <div className="w-px shrink-0 bg-black/10 dark:bg-white/10" />

          <div
            style={{
              WebkitMaskImage:
                "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 22%, black 38%, black 62%, rgba(0,0,0,0.85) 78%, transparent 100%)",
              maskImage:
                "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 22%, black 38%, black 62%, rgba(0,0,0,0.85) 78%, transparent 100%)",
            }}
            className="relative flex h-[116px] flex-1 min-w-0 flex-col items-center justify-center overflow-hidden px-1.5 text-center select-none"
          >
            {!media ? (
              <span className="text-[10.5px] font-medium text-zinc-500/75 dark:text-zinc-400/60">
                Nessun brano in riproduzione
              </span>
            ) : lyrics.status === "loading" ? (
              <span className="animate-pulse text-[10.5px] font-medium text-zinc-500/80 dark:text-zinc-400/70">
                Ricerca testo sincronizzato...
              </span>
            ) : lyrics.lines.length === 0 ? (
              <span className="text-[10.5px] font-medium text-zinc-500/75 dark:text-zinc-400/60">
                Testo non disponibile per questo brano
              </span>
            ) : (
              <div className="flex w-full flex-col items-center justify-center gap-1.5">
                {[-1, 0, 1].map((offset) => {
                  const targetIdx = activeLineIndex + offset;
                  const line =
                    targetIdx >= 0 && targetIdx < lyrics.lines.length
                      ? lyrics.lines[targetIdx]
                      : null;

                  const isCurrent = offset === 0;

                  return (
                    <motion.div
                      key={line ? `${targetIdx}-${line.timeMs}` : `empty-${offset}`}
                      initial={false}
                      animate={{
                        opacity: !line ? 0 : isCurrent ? 1 : 0.48,
                        scale: isCurrent ? 1 : 0.94,
                        y: 0,
                      }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      onClick={() => {
                        if (line && durationMs > 0) {
                          onSeekMs(line.timeMs);
                        }
                      }}
                      title={line?.text}
                      className={`w-full px-1 leading-snug transition-colors ${
                        line && durationMs > 0 ? "cursor-pointer" : ""
                      } ${
                        isCurrent
                          ? "line-clamp-2 text-[11.5px] font-bold text-zinc-950 dark:text-white dark:drop-shadow-[0_0_10px_rgba(255,255,255,0.28)]"
                          : "line-clamp-1 text-[10px] font-medium text-zinc-500/80 dark:text-zinc-400/70"
                      }`}
                    >
                      {line ? line.text : "·"}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
