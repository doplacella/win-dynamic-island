import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  KaraokeFontSize,
  KaraokeHighlightMode,
  LyricsPayload,
  MediaPayload,
  RadioNowPlayingPayload,
  WebRadioStation,
} from "../../types/plugins";
import { MediaPlayerColumn } from "./media/MediaPlayerColumn";
import { KaraokeStageColumn } from "./media/KaraokeStageColumn";
import { WebRadioColumn } from "./media/WebRadioColumn";

type MediaViewMode = "player" | "radio";
const LAST_MEDIA_VIEW_KEY = "wdi_media_last_view_v1";

interface MediaCompactProps {
  media: MediaPayload | null;
}

export const MediaCompact: React.FC<MediaCompactProps> = ({ media }) => {
  if (!media) {
    return (
      <div className="flex items-center gap-1.5 opacity-65">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
        <span className="max-w-[95px] truncate">Idle</span>
      </div>
    );
  }

  return (
    <div className="flex max-w-[145px] min-w-0 items-center gap-1.5">
      {media.thumbnail ? (
        <img
          src={media.thumbnail}
          alt=""
          className="wdi-accent-ring h-3.5 w-3.5 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
      )}

      <span className="truncate font-medium">{media.title}</span>

      <div className="flex h-2.5 shrink-0 items-end gap-[1.5px]">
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
            className="wdi-accent-bg h-2.5 w-0.5 rounded-full"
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
  dynamicMediaBackground?: boolean;
  animationsEnabled?: boolean;
  onToggleLyrics: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekMs: (positionMs: number) => void;
  onChangeOffsetMs?: (nextOffsetMs: number) => void;
  onRetryLyrics?: (customTitle?: string, customArtist?: string) => void;
  radioStations: WebRadioStation[];
  radioActiveStation: WebRadioStation | null;
  radioIsPlaying: boolean;
  radioIsBuffering: boolean;
  radioError: string | null;
  radioNowPlaying?: RadioNowPlayingPayload | null;
  onSelectRadioStation: (station: WebRadioStation) => void;
  onStopRadio: () => void;
}

export const MediaExpandedCard: React.FC<MediaExpandedCardProps> = ({
  media,
  lyrics,
  livePositionMs,
  showLyrics,
  karaokeHighlightMode = "fill",
  karaokeFontSize = "md",
  lyricsOffsetMs = 0,
  dynamicMediaBackground = true,
  animationsEnabled = true,
  onToggleLyrics,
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
  radioNowPlaying = null,
  onSelectRadioStation,
  onStopRadio,
}) => {
  const isRadioLive = radioIsPlaying || radioIsBuffering;
  const isMediaLive = Boolean(media?.isPlaying);

  const [activeView, setActiveView] = useState<MediaViewMode>(() => {
    if (isRadioLive) return "radio";
    if (isMediaLive) return "player";
    try {
      return localStorage.getItem(LAST_MEDIA_VIEW_KEY) === "radio"
        ? "radio"
        : "player";
    } catch {
      return "player";
    }
  });

  // Cambio automatico solo sulle transizioni di avvio (lascia libero il toggle manuale)
  const prevRadioLiveRef = useRef(isRadioLive);
  const prevMediaLiveRef = useRef(isMediaLive);
  useEffect(() => {
    const wasRadio = prevRadioLiveRef.current;
    const wasMedia = prevMediaLiveRef.current;
    prevRadioLiveRef.current = isRadioLive;
    prevMediaLiveRef.current = isMediaLive;

    if (!wasRadio && isRadioLive) {
      setActiveView("radio");
    } else if (!wasMedia && isMediaLive) {
      setActiveView("player");
    }
  }, [isRadioLive, isMediaLive]);

  const switchView = (next: MediaViewMode) => {
    setActiveView(next);
    try {
      localStorage.setItem(LAST_MEDIA_VIEW_KEY, next);
    } catch {
      // Ignora errori storage in ambienti ristretti
    }
  };

  const durationMs = media
    ? media.durationMs > 0
      ? media.durationMs
      : media.durationSec * 1000
    : 0;

  const clampedPosMs =
    durationMs > 0
      ? Math.min(durationMs, Math.max(0, livePositionMs))
      : Math.max(0, livePositionMs);

  const effectivePosMs = Math.max(0, clampedPosMs + lyricsOffsetMs);
  const elapsedSec = Math.floor(clampedPosMs / 1000);
  const remainingSec =
    durationMs > 0
      ? Math.max(0, Math.ceil((durationMs - clampedPosMs) / 1000))
      : 0;
  const progressPct =
    durationMs > 0 ? Math.min(100, (clampedPosMs / durationMs) * 100) : 0;

  const leftCardTitle = media ? media.title : "Nessun brano";

  const subtitleText = useMemo(() => {
    if (!media) {
      return "In attesa di riproduzione";
    }
    const parts = [media.artist, media.album]
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : media.appName || "Sconosciuto";
  }, [media]);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative flex flex-col gap-2"
    >
      {/* Switcher compatto solo icone: Player | Radio */}
      <div className="flex items-center justify-center">
        <div
          role="tablist"
          aria-label="Modalità Media"
          className="inline-flex items-center gap-0.5 rounded-full border border-black/8 bg-black/6 p-0.5 dark:border-white/10 dark:bg-white/6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "player"}
            aria-label="Player"
            title="Player"
            onClick={() => switchView("player")}
            className={`flex h-7 w-11 items-center justify-center rounded-full transition cursor-pointer ${
              activeView === "player"
                ? "wdi-accent-solid shadow-xs"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
            }`}
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 18V5l12-2v13"
              />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === "radio"}
            aria-label="Radio"
            title="Radio"
            onClick={() => switchView("radio")}
            className={`relative flex h-7 w-11 items-center justify-center rounded-full transition cursor-pointer ${
              activeView === "radio"
                ? "wdi-accent-solid shadow-xs"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
            }`}
          >
            <svg
              className="h-4 w-4"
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
            {isRadioLive && activeView !== "radio" && (
              <span className="absolute right-2 top-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
            )}
          </button>
        </div>
      </div>

      {activeView === "radio" ? (
        <WebRadioColumn
          radioStations={radioStations}
          radioActiveStation={radioActiveStation}
          radioIsPlaying={radioIsPlaying}
          radioIsBuffering={radioIsBuffering}
          radioError={radioError}
          radioNowPlaying={radioNowPlaying}
          onSelectRadioStation={onSelectRadioStation}
          onStopRadio={onStopRadio}
        />
      ) : (
        <div
          className={`grid items-stretch gap-2.5 ${
            showLyrics ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          <MediaPlayerColumn
            media={media}
            leftCardTitle={leftCardTitle}
            subtitleText={subtitleText}
            durationMs={durationMs}
            elapsedSec={elapsedSec}
            remainingSec={remainingSec}
            progressPct={progressPct}
            showLyrics={showLyrics}
            dynamicMediaBackground={dynamicMediaBackground}
            animationsEnabled={animationsEnabled}
            onToggleLyrics={onToggleLyrics}
            onTogglePlayPause={onTogglePlayPause}
            onNext={onNext}
            onPrev={onPrev}
            onSeekMs={onSeekMs}
          />

          {showLyrics && (
            <KaraokeStageColumn
              media={media}
              showingRadioInLeftCard={false}
              activeLyrics={lyrics}
              effectivePosMs={effectivePosMs}
              durationMs={durationMs}
              lyricsOffsetMs={lyricsOffsetMs}
              karaokeHighlightMode={karaokeHighlightMode}
              karaokeFontSize={karaokeFontSize}
              dynamicMediaBackground={dynamicMediaBackground}
              hasKaraokeTarget={Boolean(media)}
              canSeekKaraokeLine={durationMs > 0}
              radioActiveStation={null}
              radioIsPlaying={false}
              radioIsBuffering={false}
              radioNowPlaying={null}
              radioLivePositionMs={0}
              onSeekMs={onSeekMs}
              onChangeOffsetMs={onChangeOffsetMs}
              activeRetryHandler={onRetryLyrics}
            />
          )}
        </div>
      )}
    </div>
  );
};
