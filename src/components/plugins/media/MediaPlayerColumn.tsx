import React, { useEffect, useState } from "react";
import {
  MediaPayload,
  RadioNowPlayingPayload,
  WebRadioStation,
} from "../../../types/plugins";
import { StationIcon } from "../../StationIcon";
import { useCoverAccent, useIsDarkSurface } from "../../../hooks/useCoverAccent";
import { hexToAccentGlow } from "../../../utils/mediaAccentCore";
import {
  computeFiniteAudioProgress,
  resolveFiniteSeekTargetSec,
} from "../../../utils/newsCore";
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
  isRadioMode?: boolean;
  radioStation?: WebRadioStation | null;
  radioIsPlaying?: boolean;
  radioIsBuffering?: boolean;
  radioNowPlaying?: RadioNowPlayingPayload | null;
  radioError?: string | null;
  radioIsFinite?: boolean;
  radioPositionMs?: number;
  radioDurationMs?: number;
  radioCanSeek?: boolean;
  onSeekRadioMs?: (positionMs: number) => void;
  onStopRadio?: () => void;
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
  isRadioMode = false,
  radioStation = null,
  radioIsPlaying = false,
  radioIsBuffering = false,
  radioNowPlaying = null,
  radioError = null,
  radioIsFinite = false,
  radioPositionMs = 0,
  radioDurationMs = 0,
  radioCanSeek = false,
  onSeekRadioMs,
  onStopRadio,
  onToggleLyrics,
  onTogglePlayPause,
  onNext,
  onPrev,
  onSeekMs,
}) => {
  const isFiniteBulletin = Boolean(isRadioMode && radioStation && radioIsFinite);
  const finiteProgress = computeFiniteAudioProgress(
    radioPositionMs,
    radioDurationMs
  );
  const canSeekFinite = Boolean(
    isFiniteBulletin && radioCanSeek && onSeekRadioMs && radioDurationMs > 0
  );

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isRadioMode || !media || durationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekMs(ratio * durationMs);
  };

  const handleFiniteTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canSeekFinite || !onSeekRadioMs || radioDurationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (e.clientX - rect.left) / rect.width;
    const targetSec = resolveFiniteSeekTargetSec(ratio, radioDurationMs / 1000);
    if (targetSec !== null) {
      onSeekRadioMs(targetSec * 1000);
    }
  };

  const handleFiniteTimelineKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>
  ) => {
    if (!canSeekFinite || !onSeekRadioMs || radioDurationMs <= 0) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSeekRadioMs(Math.max(0, finiteProgress.clampedPosMs - 10_000));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onSeekRadioMs(
        Math.min(radioDurationMs, finiteProgress.clampedPosMs + 10_000)
      );
    }
  };

  const activeArtSrc = isRadioMode
    ? radioStation?.iconUrl?.trim() || null
    : media?.thumbnail || null;
  const [prevArtSrc, setPrevArtSrc] = useState<string | null>(null);
  const [curArtSrc, setCurArtSrc] = useState<string | null>(activeArtSrc);
  const [artFadeIn, setArtFadeIn] = useState<boolean>(true);
  const [ambientFailed, setAmbientFailed] = useState<boolean>(false);
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const isDarkSurface = useIsDarkSurface(rootEl);
  const coverAccentPair = useCoverAccent(ambientFailed ? null : activeArtSrc);
  const adaptiveCoverHex = coverAccentPair
    ? isDarkSurface
      ? coverAccentPair.dark
      : coverAccentPair.light
    : null;
  const trackAccentColor = !isRadioMode ? adaptiveCoverHex : null;
  const coverGlowHex = isRadioMode
    ? radioStation?.accentHex?.trim() || adaptiveCoverHex
    : adaptiveCoverHex;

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

  const isPlayingLive = isRadioMode ? radioIsPlaying : Boolean(media?.isPlaying);
  const canControl = isRadioMode ? Boolean(radioStation) : Boolean(media);
  const radioLiveOrWait = radioIsPlaying || radioIsBuffering;
  const hasRadioTrackTitle = Boolean(radioNowPlaying?.title?.trim());

  return (
    <div
      ref={setRootEl}
      className="wdi-accent-card relative flex h-full min-h-0 min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-2.5"
    >
      {dynamicMediaBackground ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
        >
          {isRadioMode && radioStation?.accentHex && (
            <div
              style={{
                background: `radial-gradient(circle at 20% 20%, ${radioStation.accentHex}38, transparent 62%)`,
              }}
              className="absolute inset-0"
            />
          )}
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
        activeArtSrc && (
          <img
            src={activeArtSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-5 -top-6 h-32 w-32 rounded-full object-cover opacity-15 blur-2xl dark:opacity-20"
          />
        )
      )}

      {/* Intestazione sorgente */}
      <div className="relative z-10 mb-1.5 flex min-h-4.5 items-center justify-between gap-1">
        {isRadioMode && radioStation ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                radioIsPlaying
                  ? isFiniteBulletin
                    ? "wdi-accent-chip"
                    : "bg-rose-500/18 text-rose-700 dark:text-rose-300"
                  : radioIsBuffering
                  ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                  : "bg-black/6 opacity-70 dark:bg-white/10"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  radioIsPlaying
                    ? isFiniteBulletin
                      ? "animate-pulse wdi-accent-bg"
                      : "animate-pulse bg-rose-500"
                    : radioIsBuffering
                    ? "animate-pulse bg-amber-500"
                    : "bg-zinc-400"
                }`}
              />
              {radioIsPlaying
                ? isFiniteBulletin
                  ? "Notiziario GR"
                  : "In diretta"
                : radioIsBuffering
                ? "Connessione…"
                : "In pausa"}
            </span>
          </div>
        ) : (
          <div />
        )}

        <div className="flex shrink-0 items-center gap-1">
          {isRadioMode && radioStation && onStopRadio && (
            <button
              type="button"
              onClick={onStopRadio}
              title="Ferma e chiudi Web Radio"
              aria-label="Ferma Web Radio"
              className="rounded bg-black/6 px-1.5 py-0.5 text-[10px] font-bold opacity-75 transition hover:bg-rose-500/18 hover:text-rose-600 hover:opacity-100 dark:bg-white/10 dark:hover:text-rose-300 cursor-pointer"
            >
              Stop
            </button>
          )}
          {isRadioMode ? (
            <span className="max-w-35 truncate rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold opacity-70 dark:bg-white/8">
              {isFiniteBulletin ? "News & GR" : "Web Radio"}
            </span>
          ) : media?.appName ? (
            <span className="max-w-35 truncate rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold opacity-70 dark:bg-white/8">
              {media.appName}
            </span>
          ) : null}
        </div>
      </div>

      {/* Copertina hero / icona stazione e metadati */}
      <div className="relative z-10 flex min-w-0 items-center gap-3">
        {isRadioMode && radioStation ? (
          <div
            style={
              radioIsPlaying && coverGlowHex
                ? {
                    boxShadow: `0 8px 20px -6px ${hexToAccentGlow(
                      coverGlowHex,
                      isDarkSurface ? 0.5 : 0.36
                    )}`,
                  }
                : undefined
            }
            className="relative shrink-0 rounded-2xl transition-shadow duration-300"
          >
            <StationIcon
              station={radioStation}
              sizeClass="h-16 w-16"
              roundedClass="rounded-2xl"
              fit="cover"
              textClass="text-lg"
            />
            {radioIsPlaying && (
              <span
                style={
                  isFiniteBulletin && coverGlowHex
                    ? { backgroundColor: coverGlowHex }
                    : undefined
                }
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-zinc-950 ${
                  isFiniteBulletin ? "wdi-accent-bg" : "bg-rose-500"
                }`}
              />
            )}
          </div>
        ) : media?.thumbnail ? (
          <div className="relative shrink-0">
            <img
              src={media.thumbnail}
              alt={media.album || media.title}
              style={
                media.isPlaying && coverGlowHex
                  ? {
                      boxShadow: `0 8px 20px -6px ${hexToAccentGlow(
                        coverGlowHex,
                        isDarkSurface ? 0.56 : 0.4
                      )}`,
                    }
                  : undefined
              }
              className={`h-16 w-16 rounded-2xl object-cover shadow-md ring-1 ring-black/10 transition-all duration-300 dark:ring-white/15 ${
                media.isPlaying ? "scale-100" : "scale-94 opacity-85"
              }`}
            />
            {media.isPlaying && (
              <span
                style={{
                  backgroundColor: trackAccentColor ?? "var(--wdi-accent)",
                }}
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
            className="truncate text-[14px] font-bold leading-tight text-zinc-950 dark:text-white"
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

      {/* Barra di avanzamento SMTC oppure barra stato LIVE radio */}
      {isRadioMode && radioStation ? (
        <div className="relative z-10 my-1.5">
          {radioError ? (
            <div
              title={radioError}
              className="line-clamp-2 wrap-break-word rounded-md bg-rose-500/14 px-2 py-0.5 text-[10px] font-semibold leading-snug text-rose-700 dark:text-rose-300"
            >
              {radioError}
            </div>
          ) : isFiniteBulletin ? (
            <>
              <div
                onClick={handleFiniteTimelineClick}
                onKeyDown={handleFiniteTimelineKeyDown}
                role={canSeekFinite ? "slider" : undefined}
                tabIndex={canSeekFinite ? 0 : undefined}
                aria-label={canSeekFinite ? "Avanzamento notiziario" : undefined}
                aria-valuemin={canSeekFinite ? 0 : undefined}
                aria-valuemax={
                  canSeekFinite ? Math.round(radioDurationMs / 1000) : undefined
                }
                aria-valuenow={
                  canSeekFinite ? finiteProgress.elapsedSec : undefined
                }
                title={
                  canSeekFinite
                    ? "Clicca o usa le frecce ←/→ (±10s) per spostarti nel notiziario"
                    : undefined
                }
                className={`group relative flex h-4 w-full items-center outline-none ${
                  canSeekFinite ? "cursor-pointer" : ""
                }`}
              >
                <div className="relative h-[3px] w-full rounded-full bg-black/12 transition-[height] duration-150 group-hover:h-1.5 dark:bg-white/15">
                  <div
                    className={`h-full rounded-full transition-[width,background-color] duration-200 ${
                      radioIsBuffering && radioDurationMs <= 0
                        ? "animate-pulse bg-amber-400"
                        : ""
                    }`}
                    style={{
                      width:
                        radioDurationMs > 0
                          ? `${finiteProgress.progressPct}%`
                          : radioIsPlaying || radioIsBuffering
                          ? "100%"
                          : "0%",
                      backgroundColor:
                        radioIsBuffering && radioDurationMs <= 0
                          ? undefined
                          : coverGlowHex ?? "var(--wdi-accent)",
                    }}
                  />
                  {canSeekFinite && (
                    <span
                      style={{
                        left: `${finiteProgress.progressPct}%`,
                        backgroundColor: coverGlowHex ?? "var(--wdi-accent)",
                      }}
                      className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full opacity-0 shadow-sm ring-2 ring-white transition-all duration-150 group-hover:scale-100 group-hover:opacity-100 dark:ring-zinc-950"
                    />
                  )}
                </div>
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
                <span>{formatTime(finiteProgress.elapsedSec)}</span>
                <span className="truncate pl-2 opacity-75">
                  {radioDurationMs > 0
                    ? `-${formatTime(finiteProgress.remainingSec)}`
                    : radioIsBuffering
                    ? "Buffer…"
                    : radioIsPlaying
                    ? "GR"
                    : "Pausa"}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex h-4 w-full items-center">
                <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-black/12 dark:bg-white/15">
                  <div
                    className={`h-full w-full rounded-full transition-opacity ${
                      radioIsPlaying
                        ? "bg-rose-500 opacity-90"
                        : radioIsBuffering
                        ? "animate-pulse bg-amber-400 opacity-85"
                        : "bg-zinc-400/50 opacity-50"
                    }`}
                  />
                </div>
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
                <span className={radioIsPlaying ? "font-bold text-rose-600 dark:text-rose-400" : ""}>
                  {radioIsPlaying ? "LIVE" : radioIsBuffering ? "Buffer…" : "Pausa"}
                </span>
                <span className="truncate pl-2 opacity-75">
                  {hasRadioTrackTitle ? radioStation.name : "Streaming"}
                </span>
              </div>
            </>
          )}
        </div>
      ) : (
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
                className="h-full rounded-full transition-[width,background-color] duration-200"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: trackAccentColor ?? "var(--wdi-accent)",
                }}
              />
              {durationMs > 0 && (
                <span
                  style={{
                    left: `${progressPct}%`,
                    backgroundColor: trackAccentColor ?? "var(--wdi-accent)",
                  }}
                  className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full opacity-0 shadow-sm ring-2 ring-white transition-all duration-150 group-hover:scale-100 group-hover:opacity-100 dark:ring-zinc-950"
                />
              )}
            </div>
          </div>

          <div className="mt-0.5 flex items-center justify-between text-[10px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
            <span>{media ? formatTime(elapsedSec) : "0:00"}</span>
            <span>
              {media && durationMs > 0 ? `-${formatTime(remainingSec)}` : "-0:00"}
            </span>
          </div>
        </div>
      )}

      {/* Comandi riproduzione SMTC / Web Radio + toggle Karaoke a destra */}
      <div className="relative z-10 grid grid-cols-[28px_minmax(0,1fr)_31px] items-center gap-1 pt-0.5">
        <div aria-hidden="true" />

        <div className="flex min-w-0 items-center justify-center gap-2">
          <button
            type="button"
            disabled={!canControl}
            onClick={onPrev}
            title={
              canSeekFinite
                ? "Indietro 10 secondi"
                : isRadioMode
                ? "Stazione precedente"
                : "Riavvolgi / Precedente"
            }
            aria-label={
              canSeekFinite
                ? "Indietro 10 secondi"
                : isRadioMode
                ? "Stazione precedente"
                : "Riavvolgi"
            }
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:scale-105 hover:bg-black/12 disabled:opacity-30 dark:bg-white/9 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
          >
            <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 24 24">
              <path d="M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z" />
            </svg>
          </button>

          <button
            type="button"
            disabled={!canControl}
            onClick={onTogglePlayPause}
            title={
              isRadioMode
                ? radioLiveOrWait
                  ? "Metti in pausa radio"
                  : "Riprendi radio"
                : media?.isPlaying
                ? "Pausa"
                : "Riproduci"
            }
            aria-label={
              isRadioMode
                ? radioLiveOrWait
                  ? "Pausa radio"
                  : "Riproduci radio"
                : media?.isPlaying
                ? "Pausa"
                : "Riproduci"
            }
            className="wdi-accent-solid flex h-14 w-14 shrink-0 items-center justify-center rounded-full shadow-md transition hover:scale-105 disabled:opacity-30 cursor-pointer"
          >
            {(isRadioMode ? radioLiveOrWait : media?.isPlaying) ? (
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
            disabled={!canControl}
            onClick={onNext}
            title={
              canSeekFinite
                ? "Avanti 10 secondi"
                : isRadioMode
                ? "Stazione successiva"
                : "Avanti veloce / Successivo"
            }
            aria-label={
              canSeekFinite
                ? "Avanti 10 secondi"
                : isRadioMode
                ? "Stazione successiva"
                : "Avanti veloce"
            }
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
