import React, { useEffect, useState } from "react";
import {
  AudioOutputDevice,
  MediaPayload,
  WebRadioStation,
} from "../../../types/plugins";
import { StationIcon } from "../../StationIcon";
import { formatTime, isHlsStreamUrl, isLegacyPlaylistUrl } from "./mediaUtils";
import { GlassSelect } from "../../ui/GlassSelect";
import { GlassSlider } from "../../ui/GlassSlider";

interface MediaPlayerColumnProps {
  media: MediaPayload | null;
  showingRadioInLeftCard: boolean;
  leftCardTitle: string;
  subtitleText: string;
  durationMs: number;
  elapsedSec: number;
  remainingSec: number;
  progressPct: number;
  showLyrics: boolean;
  showRadio: boolean;
  radioStationsCount: number;
  radioActiveStation: WebRadioStation | null;
  radioIsPlaying: boolean;
  radioIsBuffering: boolean;
  radioError: string | null;
  radioVolumePercent: number;
  audioOutputDevices?: AudioOutputDevice[];
  activeAudioDeviceId?: string;
  dynamicMediaBackground?: boolean;
  animationsEnabled?: boolean;
  onSelectAudioOutputDevice?: (deviceId: string) => void;
  onToggleLyrics: () => void;
  onToggleRadio: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekMs: (positionMs: number) => void;
  onToggleRadioPlayPause: () => void;
  onStopRadio: () => void;
  onSkipRadioStation: (delta: -1 | 1) => void;
  onChangeRadioVolume: (percent: number) => void;
}

export const MediaPlayerColumn: React.FC<MediaPlayerColumnProps> = ({
  media,
  showingRadioInLeftCard,
  leftCardTitle,
  subtitleText,
  durationMs,
  elapsedSec,
  remainingSec,
  progressPct,
  showLyrics,
  showRadio,
  radioStationsCount,
  radioActiveStation,
  radioIsPlaying,
  radioIsBuffering,
  radioError,
  radioVolumePercent,
  audioOutputDevices = [],
  activeAudioDeviceId = "",
  dynamicMediaBackground = true,
  animationsEnabled = true,
  onSelectAudioOutputDevice,
  onToggleLyrics,
  onToggleRadio,
  onTogglePlayPause,
  onNext,
  onPrev,
  onSeekMs,
  onToggleRadioPlayPause,
  onStopRadio,
  onSkipRadioStation,
  onChangeRadioVolume,
}) => {
  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!media || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekMs(ratio * durationMs);
  };

  const activeArtSrc = showingRadioInLeftCard
    ? radioActiveStation?.iconUrl?.trim() || null
    : media?.thumbnail || null;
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

  const isPlayingLive = showingRadioInLeftCard
    ? radioIsPlaying
    : Boolean(media?.isPlaying);
  const isCurrentHls =
    showingRadioInLeftCard && isHlsStreamUrl(radioActiveStation?.streamUrl);
  const isCurrentLegacyPlaylist =
    showingRadioInLeftCard && isLegacyPlaylistUrl(radioActiveStation?.streamUrl);

  return (
    <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.06] p-2.5 dark:border-emerald-400/15 dark:bg-emerald-400/[0.08]">
      {dynamicMediaBackground ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
        >
          {showingRadioInLeftCard && radioActiveStation?.accentHex && (
            <div
              style={{
                background: `radial-gradient(120% 95% at 18% 20%, ${radioActiveStation.accentHex}55 0%, transparent 65%), radial-gradient(95% 90% at 88% 85%, ${radioActiveStation.accentHex}38 0%, transparent 70%)`,
              }}
              className="absolute inset-0 opacity-70 transition-opacity duration-500 dark:opacity-55"
            />
          )}
          {prevArtSrc && (
            <img
              src={prevArtSrc}
              alt=""
              referrerPolicy="no-referrer"
              className={`absolute inset-0 h-full w-full object-cover blur-2xl saturate-150 transition-opacity duration-700 ${
                artFadeIn ? "opacity-0" : "opacity-55 dark:opacity-50"
              } scale-125`}
            />
          )}
          {curArtSrc && !ambientFailed && (
            <img
              src={curArtSrc}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setAmbientFailed(true)}
              className={`absolute inset-0 h-full w-full object-cover blur-2xl saturate-150 transition-opacity duration-700 ${
                artFadeIn
                  ? showingRadioInLeftCard
                    ? "opacity-40 dark:opacity-35"
                    : "opacity-60 dark:opacity-55"
                  : "opacity-0"
              } ${
                isPlayingLive && animationsEnabled
                  ? "wdi-cover-breathe"
                  : "scale-[1.24]"
              }`}
            />
          )}
          {/* Scrim calibrato per mantenere alta leggibilità di titoli e controlli su qualsiasi copertina */}
          <div className="absolute inset-0 bg-gradient-to-b from-white/74 via-white/58 to-white/80 dark:from-zinc-950/70 dark:via-zinc-950/54 dark:to-zinc-950/78" />
        </div>
      ) : (
        !showingRadioInLeftCard &&
        media?.thumbnail && (
          <img
            src={media.thumbnail}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-5 -top-6 h-32 w-32 rounded-full object-cover opacity-15 blur-2xl dark:opacity-20"
          />
        )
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
          <div className="flex items-center gap-1">
            {isCurrentHls && (
              <span
                title="Flusso HLS (.m3u8) riprodotto tramite hls.js"
                className="rounded bg-sky-500/20 px-1 py-0.2 text-[7px] font-extrabold text-sky-700 dark:text-sky-300"
              >
                HLS
              </span>
            )}
            {isCurrentLegacyPlaylist && (
              <span
                title="Playlist legacy (.pls/.asx): usa un URL MP3/AAC/M3U8 diretto se non parte"
                className="rounded bg-amber-500/20 px-1 py-0.2 text-[7px] font-extrabold text-amber-800 dark:text-amber-300"
              >
                PLS!
              </span>
            )}
            <span className="rounded bg-rose-500/20 px-1.5 py-0.2 text-[7.5px] font-extrabold text-rose-600 dark:text-rose-300">
              {radioIsBuffering ? "..." : radioIsPlaying ? "LIVE" : "PAUSA"}
            </span>
          </div>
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
        <div className="relative z-10 my-2">
          <GlassSlider
            min={0}
            max={100}
            value={radioVolumePercent}
            onChange={onChangeRadioVolume}
            accentColor="#f43f5e"
            size="sm"
            formatValue={(v) => `${v}%`}
            ariaLabel="Volume Web Radio"
            title={`Volume Web Radio: ${radioVolumePercent}%`}
          />

          <div className="mt-1 flex items-center justify-between text-[8.5px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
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
        <div className="relative z-10 my-2">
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

          <div className="mt-1 flex items-center justify-between text-[8.5px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
            <span>{media ? formatTime(elapsedSec) : "0:00"}</span>
            <span>
              {media && durationMs > 0
                ? `-${formatTime(remainingSec)}`
                : "-0:00"}
            </span>
          </div>
        </div>
      )}

      {/* Selettore rapido dispositivo di uscita audio */}
      {audioOutputDevices.length > 0 && onSelectAudioOutputDevice && (
        <div className="relative z-10 mb-2 flex items-center gap-1">
          <svg
            className="h-3 w-3 shrink-0 text-emerald-700/80 dark:text-emerald-300/80"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 18v-6a9 9 0 0 1 18 0v6" />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"
            />
          </svg>
          <GlassSelect
            value={activeAudioDeviceId}
            onChange={onSelectAudioOutputDevice}
            options={audioOutputDevices.map((dev) => ({ value: dev.id, label: dev.name }))}
            ariaLabel="Dispositivo di uscita audio"
            size="xs"
            className="min-w-0 flex-1"
          />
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
          disabled={showingRadioInLeftCard ? radioStationsCount < 2 : !media}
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
          disabled={showingRadioInLeftCard ? radioStationsCount < 2 : !media}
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
  );
};
