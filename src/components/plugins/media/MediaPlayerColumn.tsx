import React, { useEffect, useState } from "react";
import { MediaPayload } from "../../../types/plugins";
import { formatTime } from "./mediaUtils";

interface MediaPlayerColumnProps {
  media: MediaPayload | null;
  leftCardTitle: string;
  subtitleText: string;
  durationMs: number;
  elapsedSec: number;
  remainingSec: number;
  progressPct: number;
  showLyrics: boolean;
  dynamicMediaBackground?: boolean;
  animationsEnabled?: boolean;
  onToggleLyrics: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekMs: (positionMs: number) => void;
}

export const MediaPlayerColumn: React.FC<MediaPlayerColumnProps> = ({
  media,
  leftCardTitle,
  subtitleText,
  durationMs,
  elapsedSec,
  remainingSec,
  progressPct,
  showLyrics,
  dynamicMediaBackground = true,
  animationsEnabled = true,
  onToggleLyrics,
  onTogglePlayPause,
  onNext,
  onPrev,
  onSeekMs,
}) => {
  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!media || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekMs(ratio * durationMs);
  };

  const activeArtSrc = media?.thumbnail || null;
  const [prevArtSrc, setPrevArtSrc] = useState<string | null>(null);
  const [curArtSrc, setCurArtSrc] = useState<string | null>(activeArtSrc);
  const [artFadeIn, setArtFadeIn] = useState<boolean>(true);
  const [ambientFailed, setAmbientFailed] = useState<boolean>(false);

  useEffect(() => {
    setAmbientFailed(false);
    if (activeArtSrc === curArtSrc) return;
    setPrevArtSrc(curArtSrc);
    setCurArtSrc(activeArtSrc);
    setArtFadeIn(false);
    const raf = window.requestAnimationFrame(() => setArtFadeIn(true));
    const timer = window.setTimeout(() => setPrevArtSrc(null), 700);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [activeArtSrc, curArtSrc]);

  const isPlayingLive = Boolean(media?.isPlaying);

  return (
    <div className="wdi-accent-card relative flex h-full min-h-0 min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-2.5">
      {dynamicMediaBackground ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
        >
          {prevArtSrc && (
            <img
              src={prevArtSrc}
              alt=""
              referrerPolicy="no-referrer"
              className={`absolute inset-0 h-full w-full scale-125 object-cover blur-2xl saturate-150 transition-opacity duration-700 ${
                artFadeIn ? "opacity-0" : "opacity-55 dark:opacity-50"
              }`}
            />
          )}
          {curArtSrc && !ambientFailed && (
            <img
              src={curArtSrc}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setAmbientFailed(true)}
              className={`absolute inset-0 h-full w-full object-cover blur-2xl saturate-150 transition-opacity duration-700 ${
                artFadeIn ? "opacity-60 dark:opacity-55" : "opacity-0"
              } ${
                isPlayingLive && animationsEnabled
                  ? "wdi-cover-breathe"
                  : "scale-124"
              }`}
            />
          )}
          <div className="absolute inset-0 bg-linear-to-b from-white/74 via-white/58 to-white/80 dark:from-zinc-950/70 dark:via-zinc-950/54 dark:to-zinc-950/78" />
        </div>
      ) : (
        media?.thumbnail && (
          <img
            src={media.thumbnail}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-5 -top-6 h-32 w-32 rounded-full object-cover opacity-15 blur-2xl dark:opacity-20"
          />
        )
      )}

      <div className="relative z-10 mb-1.5 flex min-h-4.5 items-center justify-end gap-1">
        {media?.appName ? (
          <span className="max-w-35 truncate rounded bg-black/5 px-1.5 py-0.2 text-[8px] font-semibold opacity-70 dark:bg-white/8">
            {media.appName}
          </span>
        ) : null}
      </div>

      {/* Copertina hero e metadati */}
      <div className="relative z-10 flex min-w-0 items-center gap-3">
        {media?.thumbnail ? (
          <div className="relative shrink-0">
            <img
              src={media.thumbnail}
              alt={media.album || media.title}
              className={`h-16 w-16 rounded-2xl object-cover shadow-md ring-1 ring-black/10 transition-all duration-300 dark:ring-white/15 ${
                media.isPlaying ? "scale-100" : "scale-94 opacity-85"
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
          <div className="wdi-accent-chip flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl shadow-sm">
            <svg className="h-7 w-7" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
            </svg>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div
            title={leftCardTitle}
            className="truncate text-[13.5px] font-bold leading-tight text-zinc-950 dark:text-white"
          >
            {leftCardTitle}
          </div>
          <div
            title={subtitleText}
            className="mt-1 truncate text-[11px] font-medium leading-snug text-zinc-600 dark:text-zinc-400"
          >
            {subtitleText}
          </div>
        </div>
      </div>

      {/* Barra di avanzamento SMTC */}
      <div className="relative z-10 my-1.5">
        <div
          onClick={handleTimelineClick}
          title={durationMs > 0 ? "Clicca per spostarti nel brano" : undefined}
          className={`group relative flex h-4 w-full items-center ${
            durationMs > 0 ? "cursor-pointer" : ""
          }`}
        >
          <div className="relative h-[3px] w-full rounded-full bg-black/12 transition-[height] duration-150 group-hover:h-1.5 dark:bg-white/15">
            <div
              className="h-full rounded-full transition-[width] duration-150"
              style={{
                width: `${progressPct}%`,
                backgroundColor: "var(--wdi-accent)",
              }}
            />
            {durationMs > 0 && (
              <span
                style={{
                  left: `${progressPct}%`,
                  backgroundColor: "var(--wdi-accent)",
                }}
                className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full opacity-0 shadow-sm ring-2 ring-white transition-all duration-150 group-hover:scale-100 group-hover:opacity-100 dark:ring-zinc-950"
              />
            )}
          </div>
        </div>

        <div className="mt-0.5 flex items-center justify-between text-[9.5px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
          <span>{media ? formatTime(elapsedSec) : "0:00"}</span>
          <span>
            {media && durationMs > 0 ? `-${formatTime(remainingSec)}` : "-0:00"}
          </span>
        </div>
      </div>

      {/* Comandi riproduzione SMTC + toggle Karaoke a destra */}
      <div className="relative z-10 grid grid-cols-[28px_minmax(0,1fr)_31px] items-center gap-1 pt-0.5">
        <div aria-hidden="true" />

        <div className="flex min-w-0 items-center justify-center gap-2">
          <button
            type="button"
            disabled={!media}
            onClick={onPrev}
            title="Riavvolgi / Precedente"
            aria-label="Riavvolgi"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:scale-105 hover:bg-black/12 disabled:opacity-30 dark:bg-white/9 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
          >
            <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 24 24">
              <path d="M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z" />
            </svg>
          </button>

          <button
            type="button"
            disabled={!media}
            onClick={onTogglePlayPause}
            title={media?.isPlaying ? "Pausa" : "Riproduci"}
            aria-label={media?.isPlaying ? "Pausa" : "Riproduci"}
            className="wdi-accent-solid flex h-14 w-14 shrink-0 items-center justify-center rounded-full shadow-md transition hover:scale-105 disabled:opacity-30 cursor-pointer"
          >
            {media?.isPlaying ? (
              <svg className="h-7 w-7" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg
                className="h-7 w-7 translate-x-px"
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
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:scale-105 hover:bg-black/12 disabled:opacity-30 dark:bg-white/9 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
          >
            <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 24 24">
              <path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" />
            </svg>
          </button>
        </div>

        <div className="flex shrink-0 items-center justify-center border-l border-black/10 pl-1.5 dark:border-white/12">
          <button
            type="button"
            onClick={onToggleLyrics}
            title={
              showLyrics
                ? "Nascondi palco Karaoke"
                : "Mostra palco Karaoke sincronizzato"
            }
            aria-label="Attiva o disattiva Karaoke"
            className={`flex h-6 w-6 items-center justify-center rounded-full transition cursor-pointer ${
              showLyrics
                ? "wdi-accent-solid shadow-xs"
                : "wdi-accent-hover-text text-zinc-600 hover:bg-black/10 dark:text-zinc-400 dark:hover:bg-white/12"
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
        </div>
      </div>
    </div>
  );
};
