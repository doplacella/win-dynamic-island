import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  KaraokeFontSize,
  KaraokeHighlightMode,
  LyricLine,
  LyricsPayload,
  MediaPayload,
  RadioNowPlayingPayload,
  WebRadioStation,
} from "../../types/plugins";
import { StationIcon } from "../StationIcon";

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
  showRadio: boolean;
  karaokeHighlightMode?: KaraokeHighlightMode;
  karaokeFontSize?: KaraokeFontSize;
  lyricsOffsetMs?: number;
  onToggleLyrics: () => void;
  onToggleRadio: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekMs: (positionMs: number) => void;
  onChangeOffsetMs?: (nextOffsetMs: number) => void;
  onRetryLyrics?: (customTitle?: string, customArtist?: string) => void;
  // Web Radio Italiane
  radioStations: WebRadioStation[];
  radioActiveStation: WebRadioStation | null;
  radioIsPlaying: boolean;
  radioIsBuffering: boolean;
  radioError: string | null;
  radioVolumePercent: number;
  isSyncingRadioIcons: boolean;
  onSelectRadioStation: (station: WebRadioStation) => void;
  onToggleRadioPlayPause: () => void;
  onStopRadio: () => void;
  onSkipRadioStation: (delta: -1 | 1) => void;
  onChangeRadioVolume: (percent: number) => void;
  onSyncRadioIcons: () => void;
  onOpenRadioSettings: () => void;
  radioNowPlaying?: RadioNowPlayingPayload | null;
  radioLyrics?: LyricsPayload;
  radioLivePositionMs?: number;
  onSeekRadioLyricsMs?: (positionMs: number) => void;
  onRetryRadioLyrics?: (customTitle?: string, customArtist?: string) => void;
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
      ? "text-[13.5px]"
      : fontSize === "sm"
      ? "text-[11px]"
      : "text-[12px]";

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
  showRadio,
  karaokeHighlightMode = "fill",
  karaokeFontSize = "md",
  lyricsOffsetMs = 0,
  onToggleLyrics,
  onToggleRadio,
  onTogglePlayPause,
  onNext,
  onPrev,
  onSeekMs,
  onChangeOffsetMs,
  onRetryLyrics,
  radioStations,
  radioActiveStation,
  radioIsPlaying,
  radioIsBuffering,
  radioError,
  radioVolumePercent,
  isSyncingRadioIcons,
  onSelectRadioStation,
  onToggleRadioPlayPause,
  onStopRadio,
  onSkipRadioStation,
  onChangeRadioVolume,
  onSyncRadioIcons,
  onOpenRadioSettings,
  radioNowPlaying = null,
  radioLyrics,
  radioLivePositionMs = 0,
  onSeekRadioLyricsMs,
  onRetryRadioLyrics,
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

  const showingRadioInLeftCard = radioActiveStation !== null;

  const activeLyrics: LyricsPayload =
    showingRadioInLeftCard && radioLyrics ? radioLyrics : lyrics;

  const effectivePosMs = showingRadioInLeftCard
    ? Math.max(0, radioLivePositionMs)
    : Math.max(0, clampedPosMs + lyricsOffsetMs);

  const hasKaraokeTarget = showingRadioInLeftCard
    ? radioIsPlaying || radioIsBuffering || Boolean(radioNowPlaying?.title) || activeLyrics.lines.length > 0
    : Boolean(media);

  const canSeekKaraokeLine = showingRadioInLeftCard
    ? Boolean(onSeekRadioLyricsMs)
    : durationMs > 0;

  const activeRetryHandler = showingRadioInLeftCard
    ? onRetryRadioLyrics
    : onRetryLyrics;

  const elapsedSec = Math.floor(clampedPosMs / 1000);
  const remainingSec =
    durationMs > 0
      ? Math.max(0, Math.ceil((durationMs - clampedPosMs) / 1000))
      : 0;

  const progressPct =
    durationMs > 0 ? Math.min(100, (clampedPosMs / durationMs) * 100) : 0;

  const leftCardTitle = showingRadioInLeftCard
    ? radioNowPlaying?.title || radioActiveStation?.name || "Web Radio"
    : media
    ? media.title
    : "Nessun brano";

  const subtitleText = useMemo(() => {
    if (showingRadioInLeftCard) {
      if (radioError) return radioError;
      if (radioNowPlaying?.title) {
        const parts = [radioNowPlaying.artist, radioActiveStation?.name]
          .map((s) => (s ?? "").trim())
          .filter(Boolean);
        return parts.join(" · ") || "In diretta · Web Radio";
      }
      return radioIsBuffering
        ? "Connessione diretta..."
        : radioIsPlaying
        ? "In diretta · Web Radio"
        : "In pausa · Web Radio";
    }
    if (!media) {
      return "In attesa di riproduzione";
    }
    const parts = [media.artist, media.album]
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : media.appName || "Sconosciuto";
  }, [
    showingRadioInLeftCard,
    radioError,
    radioNowPlaying,
    radioActiveStation,
    radioIsBuffering,
    radioIsPlaying,
    media,
  ]);

  const { activeLineIndex, isInstrumentalBreak } = useMemo(() => {
    if (!activeLyrics.lines.length) {
      return { activeLineIndex: -1, isInstrumentalBreak: false };
    }

    const firstLineMs = activeLyrics.lines[0].timeMs;
    if (
      activeLyrics.status === "synced" &&
      !activeLyrics.instrumental &&
      firstLineMs > 4500 &&
      effectivePosMs + 300 < firstLineMs
    ) {
      return { activeLineIndex: 0, isInstrumentalBreak: true };
    }

    let idx = 0;
    for (let i = 0; i < activeLyrics.lines.length; i++) {
      if (effectivePosMs + 140 >= activeLyrics.lines[i].timeMs) {
        idx = i;
      } else {
        break;
      }
    }

    const curLine = activeLyrics.lines[idx];
    const nextLine = activeLyrics.lines[idx + 1];
    const gapToNext = nextLine ? nextLine.timeMs - curLine.timeMs : 0;
    const interlude =
      activeLyrics.status === "synced" &&
      !activeLyrics.instrumental &&
      gapToNext > 9500 &&
      effectivePosMs > curLine.endTimeMs + 900 &&
      nextLine &&
      effectivePosMs + 700 < nextLine.timeMs;

    return { activeLineIndex: idx, isInstrumentalBreak: Boolean(interlude) };
  }, [activeLyrics, effectivePosMs]);

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!media || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekMs(ratio * durationMs);
  };

  const handleOpenManualSearch = () => {
    if (showingRadioInLeftCard) {
      setQueryTitle(radioNowPlaying?.title ?? "");
      setQueryArtist(radioNowPlaying?.artist ?? "");
    } else {
      setQueryTitle(media?.title ?? "");
      setQueryArtist(media?.artist ?? "");
    }
    setShowManualSearch((v) => !v);
  };

  const handleSubmitManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRetryHandler) return;
    activeRetryHandler(queryTitle, queryArtist);
    setShowManualSearch(false);
  };

  const sideFontSizeClass =
    karaokeFontSize === "lg"
      ? "text-[10.5px]"
      : karaokeFontSize === "sm"
      ? "text-[9px]"
      : "text-[10px]";

  const sectionCount = 1 + (showLyrics ? 1 : 0) + (showRadio ? 1 : 0);
  const gridColsClass =
    sectionCount === 3
      ? "grid-cols-3"
      : sectionCount === 2
      ? "grid-cols-2"
      : "grid-cols-1";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`relative grid ${gridColsClass} items-stretch gap-2.5`}
    >
      {/* SEZIONE 1 (SINISTRA): Controlli Multimediali */}
      <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.06] p-2.5 dark:border-emerald-400/15 dark:bg-emerald-400/[0.08]">
        {!showingRadioInLeftCard && media?.thumbnail && (
          <img
            src={media.thumbnail}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-5 -top-6 h-32 w-32 rounded-full object-cover opacity-15 blur-2xl dark:opacity-20"
          />
        )}

        <div className="relative z-10 mb-1.5 flex items-center justify-between gap-1">
          <span
            className={`text-[8.5px] font-bold uppercase tracking-wider ${
              showingRadioInLeftCard
                ? "text-rose-700/85 dark:text-rose-300/85"
                : "text-emerald-700/80 dark:text-emerald-300/80"
            }`}
          >
            Player
          </span>
          {showingRadioInLeftCard ? (
            <span className="rounded bg-rose-500/20 px-1.5 py-0.2 text-[7.5px] font-extrabold text-rose-600 dark:text-rose-300">
              {radioIsBuffering ? "..." : radioIsPlaying ? "LIVE" : "PAUSA"}
            </span>
          ) : media?.appName ? (
            <span className="truncate max-w-[110px] rounded bg-black/[0.05] px-1.5 py-0.2 text-[8px] font-semibold opacity-70 dark:bg-white/[0.08]">
              {media.appName}
            </span>
          ) : null}
        </div>

        {/* Copertina e metadati */}
        <div className="relative z-10 flex items-center gap-2 min-w-0">
          {showingRadioInLeftCard && radioActiveStation ? (
            <StationIcon
              station={radioActiveStation}
              sizeClass="h-11 w-11"
              textClass="text-[11px]"
            />
          ) : media?.thumbnail ? (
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
              title={leftCardTitle}
              className="truncate text-[11.5px] font-bold leading-snug text-zinc-950 dark:text-white"
            >
              {leftCardTitle}
            </div>
            <div
              title={subtitleText}
              className={`mt-0.5 truncate text-[9.5px] font-medium leading-tight ${
                showingRadioInLeftCard && radioError
                  ? "text-rose-600 dark:text-rose-300"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              {subtitleText}
            </div>
          </div>
        </div>

        {/* Barra di avanzamento (SMTC) o controllo volume (Web Radio) */}
        {showingRadioInLeftCard ? (
          <div className="relative z-10 my-2.5">
            <div className="flex h-1.5 w-full items-center">
              <input
                type="range"
                min={0}
                max={100}
                value={radioVolumePercent}
                onChange={(e) => onChangeRadioVolume(Number(e.target.value))}
                aria-label="Volume Web Radio"
                title={`Volume Web Radio: ${radioVolumePercent}%`}
                style={{ accentColor: "#f43f5e" }}
                className="h-1.5 w-full cursor-pointer"
              />
            </div>

            <div className="mt-1 flex items-center justify-between text-[8.5px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              <span>
                {radioIsBuffering
                  ? "CONNESSIONE..."
                  : radioIsPlaying
                  ? "DIRETTA"
                  : "IN PAUSA"}
              </span>
              <span>Vol. {radioVolumePercent}%</span>
            </div>
          </div>
        ) : (
          <div className="relative z-10 my-2.5">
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

            <div className="mt-1 flex items-center justify-between text-[8.5px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              <span>{media ? formatTime(elapsedSec) : "0:00"}</span>
              <span>
                {media && durationMs > 0
                  ? `-${formatTime(remainingSec)}`
                  : "-0:00"}
              </span>
            </div>
          </div>
        )}

        {/* Comandi riproduzione + toggle Karaoke & Web Radio */}
        <div className="relative z-10 flex items-center justify-between gap-0.5">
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
            className={`flex h-6.5 w-6.5 items-center justify-center rounded-full transition cursor-pointer ${
              showLyrics
                ? "shadow-xs"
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
            disabled={showingRadioInLeftCard ? radioStations.length < 2 : !media}
            onClick={() => {
              if (showingRadioInLeftCard) {
                onSkipRadioStation(-1);
              } else {
                onPrev();
              }
            }}
            title={
              showingRadioInLeftCard
                ? "Stazione precedente"
                : "Riavvolgi / Precedente"
            }
            aria-label={
              showingRadioInLeftCard ? "Stazione precedente" : "Riavvolgi"
            }
            className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-800 transition hover:bg-black/10 disabled:opacity-30 dark:text-zinc-200 dark:hover:bg-white/12 cursor-pointer"
          >
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z" />
            </svg>
          </button>

          <button
            type="button"
            disabled={!media && !showingRadioInLeftCard}
            onClick={() => {
              if (showingRadioInLeftCard) {
                onToggleRadioPlayPause();
              } else {
                onTogglePlayPause();
              }
            }}
            title={
              showingRadioInLeftCard
                ? radioIsPlaying || radioIsBuffering
                  ? "Metti in pausa radio"
                  : "Riprendi radio"
                : media?.isPlaying
                ? "Pausa"
                : "Riproduci"
            }
            aria-label={
              showingRadioInLeftCard
                ? radioIsPlaying || radioIsBuffering
                  ? "Metti in pausa radio"
                  : "Riprendi radio"
                : media?.isPlaying
                ? "Pausa"
                : "Riproduci"
            }
            className={`flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm transition hover:scale-105 disabled:opacity-30 cursor-pointer ${
              showingRadioInLeftCard
                ? "bg-rose-500 hover:bg-rose-600"
                : "bg-zinc-900 dark:bg-white dark:text-zinc-950"
            }`}
          >
            {showingRadioInLeftCard ? (
              radioIsPlaying || radioIsBuffering ? (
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
              )
            ) : media?.isPlaying ? (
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

          {showingRadioInLeftCard && (
            <button
              type="button"
              onClick={onStopRadio}
              title="Interrompi Web Radio"
              aria-label="Interrompi Web Radio"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 transition hover:bg-rose-500 hover:text-white dark:text-rose-300 dark:hover:bg-rose-500 dark:hover:text-white cursor-pointer"
            >
              <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            </button>
          )}

          <button
            type="button"
            disabled={showingRadioInLeftCard ? radioStations.length < 2 : !media}
            onClick={() => {
              if (showingRadioInLeftCard) {
                onSkipRadioStation(1);
              } else {
                onNext();
              }
            }}
            title={
              showingRadioInLeftCard
                ? "Stazione successiva"
                : "Avanti veloce / Successivo"
            }
            aria-label={
              showingRadioInLeftCard ? "Stazione successiva" : "Avanti veloce"
            }
            className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-800 transition hover:bg-black/10 disabled:opacity-30 dark:text-zinc-200 dark:hover:bg-white/12 cursor-pointer"
          >
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onToggleRadio}
            title={
              showRadio
                ? "Nascondi elenco Web Radio Italiane"
                : "Mostra elenco Web Radio Italiane"
            }
            aria-label="Attiva o disattiva Web Radio"
            style={
              showRadio
                ? { backgroundColor: "var(--wdi-accent)", color: "#ffffff" }
                : undefined
            }
            className={`flex h-6.5 w-6.5 items-center justify-center rounded-full transition cursor-pointer ${
              showRadio
                ? "shadow-xs"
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
                d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M19.1 4.9c3.9 3.9 3.9 10.3 0 14.2M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"
              />
              <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
            </svg>
          </button>
        </div>
      </div>

      {/* SEZIONE 2 (CENTRO): Palco Karaoke Sincronizzato */}
      {showLyrics && (
        <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.06] p-2.5 dark:border-emerald-400/15 dark:bg-emerald-400/[0.08]">
          <div className="mb-1 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-[8.5px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-300/80">
                Karaoke
              </span>
              {hasKaraokeTarget && activeLyrics.status === "synced" && !activeLyrics.instrumental && (
                <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[7.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  SYNC
                </span>
              )}
              {hasKaraokeTarget && activeLyrics.status === "plain" && (
                <span
                  title="Testo non temporizzato: scorrimento stimato sulla durata del brano"
                  className="rounded bg-amber-500/20 px-1 py-0.2 text-[7.5px] font-extrabold text-amber-700 dark:text-amber-300"
                >
                  TESTO
                </span>
              )}
            </div>

            {hasKaraokeTarget && (
              <div className="flex items-center gap-1 shrink-0">
                {showingRadioInLeftCard &&
                  onSeekRadioLyricsMs &&
                  (activeLyrics.status === "synced" || activeLyrics.status === "plain") &&
                  !activeLyrics.instrumental && (
                    <div
                      title="Sincronizza la diretta radio: −1s / posizione / +1s (oppure clicca la strofa cantata)"
                      className="flex items-center rounded-md bg-black/[0.05] px-0.5 py-0.2 text-[8px] font-bold tabular-nums dark:bg-white/[0.08]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onSeekRadioLyricsMs(Math.max(0, radioLivePositionMs - 1000))
                        }
                        title="Indietro di 1s"
                        className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="px-0.5 opacity-70">
                        {formatTime(radioLivePositionMs / 1000)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onSeekRadioLyricsMs(radioLivePositionMs + 1000)
                        }
                        title="Avanti di 1s"
                        className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  )}

                {!showingRadioInLeftCard &&
                  onChangeOffsetMs &&
                  (activeLyrics.status === "synced" || activeLyrics.status === "plain") &&
                  !activeLyrics.instrumental && (
                    <div
                      title="Regola anticipo o ritardo del testo rispetto all'audio"
                      className="flex items-center rounded-md bg-black/[0.05] px-0.5 py-0.2 text-[8px] font-bold tabular-nums dark:bg-white/[0.08]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onChangeOffsetMs(Math.max(-3000, lyricsOffsetMs - 250))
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
                          onChangeOffsetMs(Math.min(3000, lyricsOffsetMs + 250))
                        }
                        title="Anticipa testo (+0.25s)"
                        className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  )}

                {activeRetryHandler && (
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

          {showManualSearch && hasKaraokeTarget ? (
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
            <div
              style={{
                WebkitMaskImage:
                  "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.82) 18%, black 34%, black 66%, rgba(0,0,0,0.82) 82%, transparent 100%)",
                maskImage:
                  "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.82) 18%, black 34%, black 66%, rgba(0,0,0,0.82) 82%, transparent 100%)",
              }}
              className="relative flex h-[132px] w-full flex-col items-center justify-center overflow-hidden px-1 text-center select-none"
            >
              {!hasKaraokeTarget ? (
                <span className="text-[10.5px] font-medium text-zinc-500/75 dark:text-zinc-400/60">
                  Avvia un brano o una radio per il Karaoke
                </span>
              ) : activeLyrics.status === "loading" ? (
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
                  <span className="text-[10px] font-medium opacity-75">
                    Sincronizzazione testo...
                  </span>
                </div>
              ) : activeLyrics.lines.length === 0 ? (
                <div className="flex flex-col items-center gap-1.5 px-2">
                  {showingRadioInLeftCard && !radioNowPlaying?.title ? (
                    <>
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-300">
                        ♪ {radioActiveStation?.name}
                      </span>
                      <span className="text-[9.5px] font-medium text-zinc-500/80 dark:text-zinc-400/70">
                        {radioIsBuffering
                          ? "Connessione allo stream..."
                          : radioNowPlaying && !radioNowPlaying.supportsIcy
                          ? "Lo stream non invia titolo brano"
                          : radioIsPlaying
                          ? "In attesa del titolo brano in onda"
                          : "Radio in pausa"}
                      </span>
                    </>
                  ) : (
                    <span className="text-[10px] font-medium text-zinc-500/80 dark:text-zinc-400/70">
                      Testo non trovato
                    </span>
                  )}
                  {activeRetryHandler && (
                    <button
                      type="button"
                      onClick={handleOpenManualSearch}
                      style={{
                        backgroundColor: "var(--wdi-accent-soft)",
                        color: "var(--wdi-accent)",
                      }}
                      className="rounded-lg px-2 py-0.5 text-[9px] font-bold transition hover:opacity-85 cursor-pointer"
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
                      className="mb-0.5 flex items-center gap-1.5 text-[9px] font-extrabold tracking-widest"
                    >
                      <span>♪</span>
                      <span>• • •</span>
                      <span>♪</span>
                    </div>
                  )}

                  {[-2, -1, 0, 1, 2].map((offset) => {
                    const targetIdx = activeLineIndex + offset;
                    const line =
                      targetIdx >= 0 && targetIdx < activeLyrics.lines.length
                        ? activeLyrics.lines[targetIdx]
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
                          line ? `${targetIdx}-${line.timeMs}` : `empty-${offset}`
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
                          if (!line) return;
                          if (showingRadioInLeftCard && onSeekRadioLyricsMs) {
                            onSeekRadioLyricsMs(line.timeMs);
                          } else if (durationMs > 0) {
                            onSeekMs(Math.max(0, line.timeMs - lyricsOffsetMs));
                          }
                        }}
                        title={
                          line
                            ? showingRadioInLeftCard
                              ? `${line.text} (clicca per sincronizzare la diretta a questa strofa)`
                              : `${line.text} (clicca per saltare a questo punto)`
                            : undefined
                        }
                        className={`w-full px-1 transition-colors ${
                          line && canSeekKaraokeLine ? "cursor-pointer" : ""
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
      )}

      {/* SEZIONE 3 (DESTRA): Elenco Web Radio Italiane (icone maginetweb-arch/TVITALIA) */}
      {showRadio && (
        <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-rose-500/15 bg-rose-500/[0.05] p-2.5 dark:border-rose-400/15 dark:bg-rose-400/[0.07]">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 min-w-0">
              <span className="truncate text-[8.5px] font-bold uppercase tracking-wider text-rose-700/85 dark:text-rose-300/85">
                Web Radio
              </span>
              {radioActiveStation && (radioIsPlaying || radioIsBuffering) && (
                <span className="shrink-0 rounded bg-rose-500/20 px-1 py-0.2 text-[7px] font-extrabold text-rose-600 dark:text-rose-300">
                  {radioIsBuffering ? "..." : "ON"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                disabled={isSyncingRadioIcons}
                onClick={onSyncRadioIcons}
                title="Sincronizza icone radio da maginetweb-arch/TVITALIA"
                className="rounded-md px-1 py-0.5 text-[9px] font-bold opacity-70 transition hover:bg-black/10 hover:opacity-100 disabled:opacity-35 dark:hover:bg-white/10 cursor-pointer"
              >
                {isSyncingRadioIcons ? "…" : "↻"}
              </button>
              <button
                type="button"
                onClick={onOpenRadioSettings}
                title="Scegli quali stazioni mostrare nelle Impostazioni"
                className="rounded-md px-1 py-0.5 text-[9px] font-bold opacity-70 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
              >
                ⚙
              </button>
            </div>
          </div>

          {radioStations.length === 0 ? (
            <div className="my-auto flex flex-col items-center gap-1.5 px-2 py-4 text-center">
              <span className="text-[10px] opacity-65">
                Nessuna stazione selezionata
              </span>
              <button
                type="button"
                onClick={onOpenRadioSettings}
                style={{
                  backgroundColor: "var(--wdi-accent-soft)",
                  color: "var(--wdi-accent)",
                }}
                className="rounded-lg px-2 py-0.5 text-[9px] font-bold cursor-pointer"
              >
                Scegli stazioni
              </button>
            </div>
          ) : (
            <div className="max-h-[144px] flex-1 space-y-1 overflow-y-auto pr-0.5">
              {radioStations.map((st) => {
                const isSelected = radioActiveStation?.id === st.id;
                const isLive = isSelected && radioIsPlaying;
                const isWait = isSelected && radioIsBuffering;
                const isPausedSel = isSelected && !radioIsPlaying && !radioIsBuffering;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectRadioStation(st)}
                    title={
                      isLive
                        ? `${st.name} in riproduzione (usa i controlli del Player a sinistra)`
                        : isPausedSel
                        ? `Riprendi ${st.name}`
                        : `Ascolta ${st.name}`
                    }
                    className={`flex w-full items-center gap-1.5 rounded-xl px-1.5 py-1 text-left transition cursor-pointer ${
                      isSelected
                        ? "bg-rose-500/18 ring-1 ring-rose-500/40 dark:bg-rose-400/20"
                        : "bg-white/60 hover:bg-white/95 dark:bg-white/[0.045] dark:hover:bg-white/[0.1]"
                    }`}
                  >
                    <StationIcon
                      station={st}
                      sizeClass="h-5.5 w-5.5"
                      textClass="text-[7.5px]"
                    />
                    <span className="min-w-0 flex-1 truncate text-[10px] font-semibold leading-tight">
                      {st.name}
                    </span>

                    {isLive ? (
                      <span
                        aria-hidden="true"
                        className="flex h-2.5 shrink-0 items-end gap-[1.5px] pr-0.5"
                      >
                        {[0, 0.2, 0.4].map((d, i) => (
                          <span
                            key={i}
                            style={{
                              animationDelay: `${d}s`,
                              backgroundColor: "#f43f5e",
                            }}
                            className="wdi-eq-active h-2.5 w-[2px] rounded-full"
                          />
                        ))}
                      </span>
                    ) : isWait ? (
                      <span className="shrink-0 text-[8.5px] font-bold opacity-60">
                        …
                      </span>
                    ) : isPausedSel ? (
                      <svg
                        className="h-3 w-3 shrink-0 text-rose-500 dark:text-rose-300"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                      </svg>
                    ) : (
                      <svg
                        className="h-3 w-3 shrink-0 opacity-45"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
