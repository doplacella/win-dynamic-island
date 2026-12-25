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
import { normalizeWheelDeltaY } from "../island/constants";
import { MediaPlayerColumn } from "./media/MediaPlayerColumn";
import { KaraokeStageColumn } from "./media/KaraokeStageColumn";
import { WebRadioColumn } from "./media/WebRadioColumn";

type MediaViewMode = "player" | "radio";
const LAST_MEDIA_VIEW_KEY = "wdi_media_last_view_v1";
const MEDIA_VIEW_WHEEL_THRESHOLD = 20;
const MEDIA_VIEW_WHEEL_COOLDOWN_MS = 300;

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
  isShuffleActive?: boolean | null;
  onToggleShuffle?: () => void;
  onStopMedia?: () => void;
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
  radioLyrics?: LyricsPayload | null;
  radioLivePositionMs?: number;
  radioIsFinite?: boolean;
  radioPositionMs?: number;
  radioDurationMs?: number;
  radioCanSeek?: boolean;
  onSeekRadioMs?: (positionMs: number) => void;
  onSelectRadioStation: (station: WebRadioStation) => void;
  onTogglePlayPauseRadio?: () => void;
  onSkipRadioStation?: (delta: -1 | 1) => void;
  onShuffleRadioStation?: () => void;
  onSeekRadioLyricsMs?: (positionMs: number) => void;
  onRetryRadioLyrics?: (customTitle?: string, customArtist?: string) => void;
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
  isShuffleActive = null,
  onToggleShuffle,
  onStopMedia,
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
  radioLyrics = null,
  radioLivePositionMs = 0,
  radioIsFinite = false,
  radioPositionMs = 0,
  radioDurationMs = 0,
  radioCanSeek = false,
  onSeekRadioMs,
  onSelectRadioStation,
  onTogglePlayPauseRadio,
  onSkipRadioStation,
  onShuffleRadioStation,
  onSeekRadioLyricsMs,
  onRetryRadioLyrics,
  onStopRadio,
}) => {
  const isRadioLive = radioIsPlaying || radioIsBuffering;
  const isMediaLive = Boolean(media?.isPlaying);
  const showRadioInPlayer = Boolean(
    radioActiveStation && (isRadioLive || !isMediaLive)
  );

  const [activeView, setActiveView] = useState<MediaViewMode>(() => {
    if (isRadioLive || isMediaLive) return "player";
    try {
      return localStorage.getItem(LAST_MEDIA_VIEW_KEY) === "radio"
        ? "radio"
        : "player";
    } catch {
      return "player";
    }
  });

  // Quando parte una sorgente SMTC esterna torna alla vista Player;
  // la radio resta visibile sia nella vista Player sia nella griglia Radio
  const prevMediaLiveRef = useRef(isMediaLive);
  useEffect(() => {
    const wasMedia = prevMediaLiveRef.current;
    prevMediaLiveRef.current = isMediaLive;

    if (!wasMedia && isMediaLive) {
      setActiveView("player");
    }
  }, [isMediaLive]);

  const wheelAccumRef = useRef<number>(0);
  const wheelCooldownUntilRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
    };
  }, []);

  const switchView = (next: MediaViewMode) => {
    setActiveView(next);
    try {
      localStorage.setItem(LAST_MEDIA_VIEW_KEY, next);
    } catch {
      // Ignora errori storage in ambienti ristretti
    }
  };

  const handlePillWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const scale = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 360 : 1;
    const dx = e.deltaX * scale;
    const dy = normalizeWheelDeltaY(e);
    const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    if (delta === 0) return;

    e.stopPropagation();

    const nowMs = Date.now();
    if (nowMs < wheelCooldownUntilRef.current) {
      return;
    }

    if (
      (wheelAccumRef.current > 0 && delta < 0) ||
      (wheelAccumRef.current < 0 && delta > 0)
    ) {
      wheelAccumRef.current = 0;
    }

    wheelAccumRef.current += delta;
    if (wheelResetTimerRef.current !== null) {
      window.clearTimeout(wheelResetTimerRef.current);
    }
    wheelResetTimerRef.current = window.setTimeout(() => {
      wheelAccumRef.current = 0;
      wheelResetTimerRef.current = null;
    }, 160);

    if (Math.abs(wheelAccumRef.current) >= MEDIA_VIEW_WHEEL_THRESHOLD) {
      wheelAccumRef.current = 0;
      wheelCooldownUntilRef.current = nowMs + MEDIA_VIEW_WHEEL_COOLDOWN_MS;
      switchView(activeView === "player" ? "radio" : "player");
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

  const leftCardTitle =
    showRadioInPlayer && radioActiveStation
      ? radioNowPlaying?.title?.trim() || radioActiveStation.name
      : media
      ? media.title
      : "Nessun brano";

  const subtitleText = useMemo(() => {
    if (showRadioInPlayer && radioActiveStation) {
      if (radioNowPlaying?.title?.trim()) {
        const artistPart = (radioNowPlaying.artist ?? "").trim();
        return artistPart
          ? `${artistPart} · ${radioActiveStation.name}`
          : radioActiveStation.name;
      }
      if (radioIsBuffering) return "Connessione allo stream…";
      if (radioNowPlaying?.icyName?.trim()) return radioNowPlaying.icyName.trim();
      if (radioIsFinite) return radioIsPlaying ? "Notiziario on-demand" : "In pausa";
      return radioIsPlaying ? "" : "In pausa";
    }
    if (!media) {
      return "In attesa di riproduzione";
    }
    const parts = [media.artist, media.album]
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : media.appName || "Sconosciuto";
  }, [
    showRadioInPlayer,
    radioActiveStation,
    radioNowPlaying,
    radioIsBuffering,
    radioIsFinite,
    radioIsPlaying,
    media,
  ]);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative flex flex-col gap-1.5"
    >
      <div className="h-54 min-h-0 w-full">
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
            className={`grid h-full min-h-0 items-stretch gap-2.5 ${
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
            isRadioMode={showRadioInPlayer}
            radioStation={showRadioInPlayer ? radioActiveStation : null}
            radioIsPlaying={radioIsPlaying}
            radioIsBuffering={radioIsBuffering}
            radioNowPlaying={radioNowPlaying}
            radioError={radioError}
            radioIsFinite={showRadioInPlayer && radioIsFinite}
            radioPositionMs={radioPositionMs}
            radioDurationMs={radioDurationMs}
            radioCanSeek={showRadioInPlayer && radioCanSeek}
            onSeekRadioMs={onSeekRadioMs}
            isShuffleActive={isShuffleActive}
            canShuffleRadio={radioStations.length >= 2}
            onToggleShuffle={onToggleShuffle}
            onShuffleRadio={onShuffleRadioStation}
            onStop={onStopMedia}
            onStopRadio={onStopRadio}
            onToggleLyrics={onToggleLyrics}
            onTogglePlayPause={
              showRadioInPlayer && onTogglePlayPauseRadio
                ? onTogglePlayPauseRadio
                : onTogglePlayPause
            }
            onNext={
              showRadioInPlayer && radioIsFinite && radioCanSeek && onSeekRadioMs
                ? () =>
                    onSeekRadioMs(
                      radioDurationMs > 0
                        ? Math.min(radioDurationMs, radioPositionMs + 10_000)
                        : radioPositionMs + 10_000
                    )
                : showRadioInPlayer && onSkipRadioStation
                ? () => onSkipRadioStation(1)
                : onNext
            }
            onPrev={
              showRadioInPlayer && radioIsFinite && radioCanSeek && onSeekRadioMs
                ? () => onSeekRadioMs(Math.max(0, radioPositionMs - 10_000))
                : showRadioInPlayer && onSkipRadioStation
                ? () => onSkipRadioStation(-1)
                : onPrev
            }
            onSeekMs={onSeekMs}
          />

          {showLyrics && (
            <KaraokeStageColumn
              media={media}
              showingRadioInLeftCard={showRadioInPlayer}
              activeLyrics={
                showRadioInPlayer && radioLyrics ? radioLyrics : lyrics
              }
              effectivePosMs={
                showRadioInPlayer ? radioLivePositionMs : effectivePosMs
              }
              durationMs={showRadioInPlayer ? 0 : durationMs}
              lyricsOffsetMs={lyricsOffsetMs}
              karaokeHighlightMode={karaokeHighlightMode}
              karaokeFontSize={karaokeFontSize}
              dynamicMediaBackground={dynamicMediaBackground}
              hasKaraokeTarget={
                showRadioInPlayer ? Boolean(radioActiveStation) : Boolean(media)
              }
              canSeekKaraokeLine={!showRadioInPlayer && durationMs > 0}
              radioActiveStation={showRadioInPlayer ? radioActiveStation : null}
              radioIsPlaying={showRadioInPlayer && radioIsPlaying}
              radioIsBuffering={showRadioInPlayer && radioIsBuffering}
              radioNowPlaying={showRadioInPlayer ? radioNowPlaying : null}
              radioLivePositionMs={showRadioInPlayer ? radioLivePositionMs : 0}
              onSeekMs={onSeekMs}
              onChangeOffsetMs={onChangeOffsetMs}
              onSeekRadioLyricsMs={
                showRadioInPlayer ? onSeekRadioLyricsMs : undefined
              }
              activeRetryHandler={
                showRadioInPlayer ? onRetryRadioLyrics : onRetryLyrics
              }
            />
          )}
          </div>
        )}
      </div>

      {/* Indicatori pill-and-dot inferiori: Player | Web Radio (clic o rotellina mouse) */}
      <div
        role="tablist"
        aria-label="Modalità Media Player"
        title="Scorri con la rotellina o clicca per cambiare sezione (Player / Web Radio)"
        onWheel={handlePillWheel}
        className="mx-auto flex w-fit items-center justify-center gap-1 px-3 pt-0.5"
      >
        {(["player", "radio"] as const).map((view) => {
          const isActive = activeView === view;
          const isRadioDotLive = view === "radio" && isRadioLive && !isActive;
          const label = view === "player" ? "Player" : "Web Radio";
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
