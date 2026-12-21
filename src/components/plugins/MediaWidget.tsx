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
      className="relative flex flex-col gap-1.5"
    >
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

      {/* Indicatori pill-and-dot inferiori: Player | Radio */}
      <div
        role="tablist"
        aria-label="Modalità Media"
        className="flex items-center justify-center gap-1 pt-0.5"
      >
        {(["player", "radio"] as const).map((view) => {
          const isActive = activeView === view;
          const isRadioDotLive = view === "radio" && isRadioLive && !isActive;
          const label = view === "player" ? "Player" : "Radio";
          return (
            <button
              key={view}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={label}
              title={label}
              onClick={() => switchView(view)}
              className="flex h-4 items-center justify-center px-0.5 cursor-pointer"
            >
              <span
                className={`block h-1.5 rounded-full ${
                  animationsEnabled ? "transition-all duration-200 ease-out" : ""
                } ${
                  isActive
                    ? "w-6 wdi-accent-bg"
                    : isRadioDotLive
                    ? "w-1.5 animate-pulse bg-rose-500"
                    : "w-1.5 bg-black/22 hover:bg-black/40 dark:bg-white/28 dark:hover:bg-white/50"
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
