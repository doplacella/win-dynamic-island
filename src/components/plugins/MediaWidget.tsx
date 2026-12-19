import React, { useMemo } from "react";
import { motion } from "motion/react";
import {
  AudioOutputDevice,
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
  dynamicMediaBackground?: boolean;
  animationsEnabled?: boolean;
  audioOutputDevices?: AudioOutputDevice[];
  activeAudioDeviceId?: string;
  onSelectAudioOutputDevice?: (deviceId: string) => void;
  onToggleLyrics: () => void;
  onToggleRadio: () => void;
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

export const MediaExpandedCard: React.FC<MediaExpandedCardProps> = ({
  media,
  lyrics,
  livePositionMs,
  showLyrics,
  showRadio,
  karaokeHighlightMode = "fill",
  karaokeFontSize = "md",
  lyricsOffsetMs = 0,
  dynamicMediaBackground = true,
  animationsEnabled = true,
  audioOutputDevices = [],
  activeAudioDeviceId = "",
  onSelectAudioOutputDevice,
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
    ? radioIsPlaying ||
      radioIsBuffering ||
      Boolean(radioNowPlaying?.title) ||
      activeLyrics.lines.length > 0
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
      <MediaPlayerColumn
        media={media}
        showingRadioInLeftCard={showingRadioInLeftCard}
        leftCardTitle={leftCardTitle}
        subtitleText={subtitleText}
        durationMs={durationMs}
        elapsedSec={elapsedSec}
        remainingSec={remainingSec}
        progressPct={progressPct}
        showLyrics={showLyrics}
        showRadio={showRadio}
        radioStationsCount={radioStations.length}
        radioActiveStation={radioActiveStation}
        radioIsPlaying={radioIsPlaying}
        radioIsBuffering={radioIsBuffering}
        radioError={radioError}
        radioVolumePercent={radioVolumePercent}
        audioOutputDevices={audioOutputDevices}
        activeAudioDeviceId={activeAudioDeviceId}
        dynamicMediaBackground={dynamicMediaBackground}
        animationsEnabled={animationsEnabled}
        onSelectAudioOutputDevice={onSelectAudioOutputDevice}
        onToggleLyrics={onToggleLyrics}
        onToggleRadio={onToggleRadio}
        onTogglePlayPause={onTogglePlayPause}
        onNext={onNext}
        onPrev={onPrev}
        onSeekMs={onSeekMs}
        onToggleRadioPlayPause={onToggleRadioPlayPause}
        onStopRadio={onStopRadio}
        onSkipRadioStation={onSkipRadioStation}
        onChangeRadioVolume={onChangeRadioVolume}
      />

      {showLyrics && (
        <KaraokeStageColumn
          media={media}
          showingRadioInLeftCard={showingRadioInLeftCard}
          activeLyrics={activeLyrics}
          effectivePosMs={effectivePosMs}
          durationMs={durationMs}
          lyricsOffsetMs={lyricsOffsetMs}
          karaokeHighlightMode={karaokeHighlightMode}
          karaokeFontSize={karaokeFontSize}
          dynamicMediaBackground={dynamicMediaBackground}
          hasKaraokeTarget={hasKaraokeTarget}
          canSeekKaraokeLine={canSeekKaraokeLine}
          radioActiveStation={radioActiveStation}
          radioIsPlaying={radioIsPlaying}
          radioIsBuffering={radioIsBuffering}
          radioNowPlaying={radioNowPlaying}
          radioLivePositionMs={radioLivePositionMs}
          onSeekMs={onSeekMs}
          onChangeOffsetMs={onChangeOffsetMs}
          onSeekRadioLyricsMs={onSeekRadioLyricsMs}
          activeRetryHandler={activeRetryHandler}
        />
      )}

      {showRadio && (
        <WebRadioColumn
          radioStations={radioStations}
          radioActiveStation={radioActiveStation}
          radioIsPlaying={radioIsPlaying}
          radioIsBuffering={radioIsBuffering}
          isSyncingRadioIcons={isSyncingRadioIcons}
          onSelectRadioStation={onSelectRadioStation}
          onSyncRadioIcons={onSyncRadioIcons}
          onOpenRadioSettings={onOpenRadioSettings}
        />
      )}
    </div>
  );
};
