import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  KaraokeFontSize,
  KaraokeHighlightMode,
  LyricLine,
  LyricsPayload,
  MediaPayload,
} from "../../types/plugins";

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
  karaokeHighlightMode?: KaraokeHighlightMode;
  karaokeFontSize?: KaraokeFontSize;
  lyricsOffsetMs?: number;
  onToggleLyrics: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekMs: (positionMs: number) => void;
  onChangeOffsetMs?: (nextOffsetMs: number) => void;
  onRetryLyrics?: (customTitle?: string, customArtist?: string) => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function formatOffsetLabel(offsetMs: number): string {
  if (offsetMs === 0) return "0.0s";
  const sec = (offsetMs / 1000).toFixed(1);
  return offsetMs > 0 ? `+${sec}s` : `${sec}s`;
}

const ActiveKaraokeLineContent: React.FC<{
  line: LyricLine;
  effectivePosMs: number;
  highlightMode: KaraokeHighlightMode;
  fontSize: KaraokeFontSize;
}> = ({ line, effectivePosMs, highlightMode, fontSize }) => {
  const sizeClass =
    fontSize === "lg"
      ? "text-[14px]"
      : fontSize === "sm"
      ? "text-[11.5px]"
      : "text-[12.8px]";

  // 1. Modalità Enhanced LRC parola-per-parola se disponibile nel tracciato
  if (line.words && line.words.length > 0 && highlightMode === "fill") {
    return (
      <span
        className={`inline-flex flex-wrap items-center justify-center gap-x-1 leading-snug font-extrabold ${sizeClass}`}
      >
        {line.words.map((w, idx) => {
          const isSung = effectivePosMs >= w.timeMs;
          return (
            <span
              key={`${idx}-${w.timeMs}`}
              style={
                isSung
                  ? {
                      color: "var(--wdi-accent)",
                      textShadow: "0 0 12px var(--wdi-accent-soft)",
                    }
                  : undefined
              }
              className={`transition-colors duration-100 ${
                isSung ? "" : "opacity-45"
              }`}
            >
              {w.text}
            </span>
          );
        })}
      </span>
    );
  }

  // 2. Modalità Scorrimento Karaoke progressivo su tutta la riga (fill left-to-right)
  if (highlightMode === "fill") {
    const start = line.timeMs;
    const end = Math.max(start + 700, line.endTimeMs || start + 3500);
    const pct = Math.min(
      100,
      Math.max(0, ((effectivePosMs - start) / (end - start)) * 100)
    );

    return (
      <span
        style={{
          backgroundImage: `linear-gradient(90deg, var(--wdi-accent) 0%, currentColor ${pct.toFixed(
            1
          )}%, rgba(128,128,136,0.42) ${Math.min(100, pct + 4).toFixed(1)}%)`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
        className={`inline-block font-extrabold leading-snug ${sizeClass}`}
      >
        {line.text}
      </span>
    );
  }

  // 3. Modalità Evidenziazione Focus (bagliore nitido ad alto contrasto)
  return (
    <span
      style={{ textShadow: "0 0 14px var(--wdi-accent-soft)" }}
      className={`inline-block font-extrabold leading-snug text-zinc-950 dark:text-white ${sizeClass}`}
    >
      {line.text}
    </span>
  );
};

export const MediaExpandedCard: React.FC<MediaExpandedCardProps> = ({
  media,
  lyrics,
  livePositionMs,
  showLyrics,
  karaokeHighlightMode = "fill",
  karaokeFontSize = "md",
  lyricsOffsetMs = 0,
  onToggleLyrics,
  onTogglePlayPause,
  onNext,
  onPrev,
  onSeekMs,
  onChangeOffsetMs,
  onRetryLyrics,
}) => {
  const [showManualSearch, setShowManualSearch] = useState(false);
  const [queryTitle, setQueryTitle] = useState("");
  const [queryArtist, setQueryArtist] = useState("");

  const durationMs = media
    ? media.durationMs > 0
      ? media.durationMs
      : media.durationSec * 1000
    : 0;

  const clampedPosMs =
    durationMs > 0
      ? Math.min(durationMs, Math.max(0, livePositionMs))
      : Math.max(0, livePositionMs);

  // Posizione effettiva per il karaoke includendo eventuale anticipo/ritardo manuale
  const effectivePosMs = Math.max(0, clampedPosMs + lyricsOffsetMs);

  const elapsedSec = Math.floor(clampedPosMs / 1000);
  const remainingSec =
    durationMs > 0
      ? Math.max(0, Math.ceil((durationMs - clampedPosMs) / 1000))
      : 0;

  const progressPct =
    durationMs > 0 ? Math.min(100, (clampedPosMs / durationMs) * 100) : 0;

  const subtitleText = useMemo(() => {
    if (!media) return "In attesa di riproduzione";
    const parts = [media.artist, media.album]
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : media.appName || "Sconosciuto";
  }, [media]);

  // Calcolo indice della riga attualmente cantata e stato di pausa strumentale
  const { activeLineIndex, isInstrumentalBreak } = useMemo(() => {
    if (!lyrics.lines.length) {
      return { activeLineIndex: -1, isInstrumentalBreak: false };
    }

    const firstLineMs = lyrics.lines[0].timeMs;
    if (
      lyrics.status === "synced" &&
      !lyrics.instrumental &&
      firstLineMs > 4500 &&
      effectivePosMs + 300 < firstLineMs
    ) {
      return { activeLineIndex: 0, isInstrumentalBreak: true };
    }

    let idx = 0;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (effectivePosMs + 140 >= lyrics.lines[i].timeMs) {
        idx = i;
      } else {
        break;
      }
    }

    const curLine = lyrics.lines[idx];
    const nextLine = lyrics.lines[idx + 1];
    const gapToNext = nextLine
      ? nextLine.timeMs - curLine.timeMs
      : 0;
    const interlude =
      lyrics.status === "synced" &&
      !lyrics.instrumental &&
      gapToNext > 9500 &&
      effectivePosMs > curLine.endTimeMs + 900 &&
      nextLine &&
      effectivePosMs + 700 < nextLine.timeMs;

    return { activeLineIndex: idx, isInstrumentalBreak: Boolean(interlude) };
  }, [lyrics, effectivePosMs]);

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!media || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekMs(ratio * durationMs);
  };

  const handleOpenManualSearch = () => {
    setQueryTitle(media?.title ?? "");
    setQueryArtist(media?.artist ?? "");
    setShowManualSearch((v) => !v);
  };

  const handleSubmitManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRetryLyrics) return;
    onRetryLyrics(queryTitle, queryArtist);
    setShowManualSearch(false);
  };

  const sideFontSizeClass =
    karaokeFontSize === "lg"
      ? "text-[11px]"
      : karaokeFontSize === "sm"
      ? "text-[9.5px]"
      : "text-[10.5px]";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative flex items-stretch gap-3 overflow-hidden rounded-2xl bg-emerald-500/[0.06] p-2.5 dark:bg-emerald-400/[0.08]"
    >
      {/* Bagliore ambientale soffuso derivato dalla copertina dell'album */}
      {media?.thumbnail && (
        <img
          src={media.thumbnail}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 -top-8 h-44 w-44 rounded-full object-cover opacity-15 blur-2xl dark:opacity-20"
        />
      )}

      {/* SEZIONE DI SINISTRA: Controlli e informazioni brano */}
      <div
        className={`relative z-10 flex flex-col justify-between min-w-0 ${
          showLyrics ? "w-[196px] shrink-0" : "w-full"
        }`}
      >
        {/* 1. Copertina e metadati */}
        <div className="flex items-center gap-2.5 min-w-0">
          {media?.thumbnail ? (
            <div className="relative shrink-0">
              <img
                src={media.thumbnail}
                alt={media.album || media.title}
                className={`h-11 w-11 rounded-xl object-cover shadow-md ring-1 ring-black/10 transition-transform duration-300 dark:ring-white/15 ${
                  media.isPlaying ? "scale-[1.03]" : "opacity-90"
                }`}
              />
              {media.isPlaying && (
                <span
                  style={{ backgroundColor: "var(--wdi-accent)" }}
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-zinc-950"
                />
              )}
            </div>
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
            {media?.appName && (
              <div className="mt-1 inline-flex items-center gap-1 rounded bg-black/[0.05] px-1.5 py-0.2 text-[8.5px] font-semibold opacity-65 dark:bg-white/[0.07]">
                <span>{media.appName}</span>
              </div>
            )}
          </div>
        </div>

        {/* 2. Barra di avanzamento */}
        <div className="my-2">
          <div
            onClick={handleTimelineClick}
            title={durationMs > 0 ? "Clicca per spostarti nel brano" : undefined}
            className={`group relative h-1.5 w-full overflow-hidden rounded-full bg-black/12 dark:bg-white/15 ${
              durationMs > 0 ? "cursor-pointer" : ""
            }`}
          >
            <div
              className="h-full rounded-full transition-[width] duration-150"
              style={{
                width: `${progressPct}%`,
                backgroundColor: "var(--wdi-accent)",
              }}
            />
          </div>

          <div className="mt-1 flex items-center justify-between text-[9px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
            <span>{media ? formatTime(elapsedSec) : "0:00"}</span>
            <span>
              {media && durationMs > 0
                ? `-${formatTime(remainingSec)}`
                : "-0:00"}
            </span>
          </div>
        </div>

        {/* 3. Comandi di riproduzione */}
        <div className="flex items-center justify-between px-0.5">
          <button
            type="button"
            onClick={onToggleLyrics}
            title={
              showLyrics
                ? "Nascondi palco Karaoke"
                : "Mostra palco Karaoke sincronizzato"
            }
            aria-label="Attiva o disattiva Karaoke"
            style={
              showLyrics
                ? { backgroundColor: "var(--wdi-accent)", color: "#ffffff" }
                : undefined
            }
            className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
              showLyrics
                ? "shadow-sm"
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

      {/* SEZIONE DI DESTRA: Palco Karaoke Sincronizzato */}
      {showLyrics && (
        <>
          <div className="relative z-10 w-px shrink-0 bg-black/10 dark:bg-white/10" />

          <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between">
            {/* Barra superiore compatta stato Karaoke + controlli sincronia / ricerca */}
            <div className="mb-1 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-60">
                  Karaoke
                </span>
                {media && lyrics.status === "synced" && !lyrics.instrumental && (
                  <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[7.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
                    SYNC
                  </span>
                )}
                {media && lyrics.status === "plain" && (
                  <span
                    title="Testo non temporizzato: scorrimento stimato sulla durata del brano"
                    className="rounded bg-amber-500/20 px-1 py-0.2 text-[7.5px] font-extrabold text-amber-700 dark:text-amber-300"
                  >
                    TESTO
                  </span>
                )}
              </div>

              {media && (
                <div className="flex items-center gap-1 shrink-0">
                  {/* Controllo rapido anticipo/ritardo sincronia (-250ms / 0.0s / +250ms) */}
                  {onChangeOffsetMs &&
                    (lyrics.status === "synced" || lyrics.status === "plain") &&
                    !lyrics.instrumental && (
                      <div
                        title="Regola anticipo o ritardo del testo rispetto all'audio"
                        className="flex items-center rounded-md bg-black/[0.05] px-0.5 py-0.2 text-[8px] font-bold tabular-nums dark:bg-white/[0.08]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onChangeOffsetMs(
                              Math.max(-3000, lyricsOffsetMs - 250)
                            )
                          }
                          title="Ritarda testo (-0.25s)"
                          className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeOffsetMs(0)}
                          title="Ripristina sincronia a 0.0s"
                          className={`px-0.5 cursor-pointer ${
                            lyricsOffsetMs !== 0
                              ? "text-emerald-600 dark:text-emerald-300"
                              : "opacity-65"
                          }`}
                        >
                          {formatOffsetLabel(lyricsOffsetMs)}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeOffsetMs(
                              Math.min(3000, lyricsOffsetMs + 250)
                            )
                          }
                          title="Anticipa testo (+0.25s)"
                          className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    )}

                  {/* Ricerca manuale / Riprova testo */}
                  {onRetryLyrics && (
                    <button
                      type="button"
                      onClick={handleOpenManualSearch}
                      title="Cerca manualmente titolo/artista o ricarica il testo"
                      className={`rounded-md px-1.5 py-0.5 text-[8.5px] font-bold transition cursor-pointer ${
                        showManualSearch
                          ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                          : "bg-black/[0.05] opacity-75 hover:opacity-100 dark:bg-white/[0.08]"
                      }`}
                    >
                      ✎
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Popover ricerca manuale titolo/artista */}
            {showManualSearch && media ? (
              <form
                onSubmit={handleSubmitManualSearch}
                className="my-auto space-y-1.5 rounded-xl border border-black/10 bg-white/80 p-2 dark:border-white/15 dark:bg-zinc-900/90"
              >
                <div className="text-[9px] font-bold opacity-70">
                  Cerca testo su LRCLIB
                </div>
                <input
                  type="text"
                  value={queryTitle}
                  onChange={(e) => setQueryTitle(e.target.value)}
                  placeholder="Titolo brano..."
                  className="w-full rounded-lg border border-black/15 bg-white px-2 py-1 text-[10px] outline-none dark:border-white/15 dark:bg-zinc-950"
                />
                <input
                  type="text"
                  value={queryArtist}
                  onChange={(e) => setQueryArtist(e.target.value)}
                  placeholder="Artista..."
                  className="w-full rounded-lg border border-black/15 bg-white px-2 py-1 text-[10px] outline-none dark:border-white/15 dark:bg-zinc-950"
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setShowManualSearch(false)}
                    className="rounded-md px-2 py-0.5 text-[9px] opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    Chiudi
                  </button>
                  <button
                    type="submit"
                    style={{ backgroundColor: "var(--wdi-accent)" }}
                    className="rounded-md px-2.5 py-0.5 text-[9px] font-bold text-white cursor-pointer"
                  >
                    Cerca
                  </button>
                </div>
              </form>
            ) : (
              /* Palco scorrimento strofe a 5 livelli con maschera sfumata */
              <div
                style={{
                  WebkitMaskImage:
                    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.82) 18%, black 34%, black 66%, rgba(0,0,0,0.82) 82%, transparent 100%)",
                  maskImage:
                    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.82) 18%, black 34%, black 66%, rgba(0,0,0,0.82) 82%, transparent 100%)",
                }}
                className="relative flex h-[132px] w-full flex-col items-center justify-center overflow-hidden px-1 text-center select-none"
              >
                {!media ? (
                  <span className="text-[11px] font-medium text-zinc-500/75 dark:text-zinc-400/60">
                    Avvia un brano per attivare il Karaoke
                  </span>
                ) : lyrics.status === "loading" ? (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="flex items-end gap-1 h-3">
                      {[0, 0.2, 0.4].map((d, i) => (
                        <span
                          key={i}
                          style={{
                            animationDelay: `${d}s`,
                            backgroundColor: "var(--wdi-accent)",
                          }}
                          className="wdi-eq-active h-3 w-[2.5px] rounded-full"
                        />
                      ))}
                    </div>
                    <span className="text-[10.5px] font-medium opacity-75">
                      Sincronizzazione testo...
                    </span>
                  </div>
                ) : lyrics.lines.length === 0 ? (
                  <div className="flex flex-col items-center gap-1.5 px-2">
                    <span className="text-[10.5px] font-medium text-zinc-500/80 dark:text-zinc-400/70">
                      Testo non trovato per questo brano
                    </span>
                    {onRetryLyrics && (
                      <button
                        type="button"
                        onClick={handleOpenManualSearch}
                        style={{
                          backgroundColor: "var(--wdi-accent-soft)",
                          color: "var(--wdi-accent)",
                        }}
                        className="rounded-lg px-2 py-0.5 text-[9.5px] font-bold transition hover:opacity-85 cursor-pointer"
                      >
                        Cerca manualmente
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex w-full flex-col items-center justify-center gap-1">
                    {isInstrumentalBreak && (
                      <div
                        style={{ color: "var(--wdi-accent)" }}
                        className="mb-0.5 flex items-center gap-1.5 text-[9.5px] font-extrabold tracking-widest"
                      >
                        <span className="animate-pulse">♪</span>
                        <span className="animate-bounce">•</span>
                        <span
                          style={{ animationDelay: "0.15s" }}
                          className="animate-bounce"
                        >
                          •
                        </span>
                        <span
                          style={{ animationDelay: "0.3s" }}
                          className="animate-bounce"
                        >
                          •
                        </span>
                        <span className="animate-pulse">♪</span>
                      </div>
                    )}

                    {[-2, -1, 0, 1, 2].map((offset) => {
                      const targetIdx = activeLineIndex + offset;
                      const line =
                        targetIdx >= 0 && targetIdx < lyrics.lines.length
                          ? lyrics.lines[targetIdx]
                          : null;

                      const isCurrent = offset === 0 && !isInstrumentalBreak;
                      const distance = Math.abs(offset);
                      const targetOpacity = !line
                        ? 0
                        : isCurrent
                        ? 1
                        : distance === 1
                        ? 0.56
                        : 0.26;
                      const targetScale = isCurrent
                        ? 1
                        : distance === 1
                        ? 0.94
                        : 0.88;

                      return (
                        <motion.div
                          key={
                            line
                              ? `${targetIdx}-${line.timeMs}`
                              : `empty-${offset}`
                          }
                          initial={false}
                          animate={{
                            opacity: targetOpacity,
                            scale: targetScale,
                            y: 0,
                          }}
                          transition={{
                            duration: 0.22,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          onClick={() => {
                            if (line && durationMs > 0) {
                              onSeekMs(
                                Math.max(0, line.timeMs - lyricsOffsetMs)
                              );
                            }
                          }}
                          title={
                            line
                              ? `${line.text} (clicca per saltare a questo punto)`
                              : undefined
                          }
                          className={`w-full px-1 transition-colors ${
                            line && durationMs > 0 ? "cursor-pointer" : ""
                          } ${
                            isCurrent
                              ? "line-clamp-2"
                              : `line-clamp-1 font-medium text-zinc-600 dark:text-zinc-300 ${sideFontSizeClass}`
                          }`}
                        >
                          {!line ? (
                            "·"
                          ) : isCurrent ? (
                            <ActiveKaraokeLineContent
                              line={line}
                              effectivePosMs={effectivePosMs}
                              highlightMode={karaokeHighlightMode}
                              fontSize={karaokeFontSize}
                            />
                          ) : (
                            line.text
                          )}
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
