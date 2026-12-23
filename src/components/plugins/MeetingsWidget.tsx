import React, { useEffect, useRef, useState } from "react";
import {
  CalendarEventItem,
  MeetingsStatePayload,
} from "../../types/plugins";
import { GlassSlider } from "../ui/GlassSlider";

interface MeetingsExpandedCardProps {
  meetings: MeetingsStatePayload;
  upcomingMeetEvent: CalendarEventItem | null;
  onOpenCalendar?: () => void;
  onToggleMicMute: () => void;
  onSetMicVolume: (percent: number) => void;
  onLaunchPlatform: (
    platform: "zoom" | "meet" | "teams",
    customUrl?: string | null
  ) => void;
  onRefresh: () => void;
}

export const MeetingsExpandedCard: React.FC<MeetingsExpandedCardProps> = ({
  meetings,
  upcomingMeetEvent,
  onOpenCalendar,
  onToggleMicMute,
  onSetMicVolume,
  onLaunchPlatform,
  onRefresh,
}) => {
  const micLabel = meetings.micInUse
    ? meetings.micApps.join(", ")
    : "Non in uso";
  const camLabel = meetings.cameraInUse
    ? meetings.cameraApps.join(", ")
    : "Spenta";

  const [mirrorOpen, setMirrorOpen] = useState(false);
  const [mirrorError, setMirrorError] = useState<string | null>(null);
  const [mirrorAspect, setMirrorAspect] = useState<number>(16 / 9);
  const [mirrorResolution, setMirrorResolution] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const applyVideoMetrics = (width: number, height: number) => {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return;
    }
    const rawRatio = width / height;
    const clampedRatio = Math.min(16 / 9, Math.max(4 / 3, rawRatio));
    setMirrorAspect(clampedRatio);
    setMirrorResolution(`${Math.round(width)}×${Math.round(height)}`);
  };

  useEffect(() => {
    if (!mirrorOpen) {
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) {
          t.stop();
        }
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setMirrorAspect(16 / 9);
      setMirrorResolution(null);
      return;
    }

    let cancelled = false;
    setMirrorError(null);
    setMirrorResolution(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMirrorError("Anteprima webcam non disponibile in questo ambiente.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getSettings === "function") {
          const settings = videoTrack.getSettings();
          if (settings.width && settings.height) {
            applyVideoMetrics(settings.width, settings.height);
          }
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        setMirrorError(
          msg.toLowerCase().includes("denied") || msg.toLowerCase().includes("notallowed")
            ? "Permesso fotocamera negato."
            : "Impossibile aprire la webcam per lo specchio."
        );
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) {
          t.stop();
        }
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [mirrorOpen]);

  const mirrorMaxHeightCss = upcomingMeetEvent
    ? "clamp(128px, calc(100vh - 295px), 248px)"
    : "clamp(128px, calc(100vh - 275px), 268px)";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between px-0.5"
    >
      {/* Intestazione minimale */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
            Riunioni & Privacy
          </span>
          {(meetings.micInUse || meetings.cameraInUse) && (
            <span className="flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.2 text-[8px] font-bold text-amber-700 dark:text-amber-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
              IN CALL
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMirrorOpen((v) => !v)}
            aria-pressed={mirrorOpen}
            title={mirrorOpen ? "Chiudi specchio webcam" : "Apri specchio webcam pre-call"}
            className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[9px] font-bold transition cursor-pointer ${
              mirrorOpen
                ? "wdi-accent-solid shadow-2xs"
                : "bg-black/6 opacity-80 hover:opacity-100 dark:bg-white/10"
            }`}
          >
            <svg
              className="h-3 w-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <rect x="2" y="6" width="14" height="12" rx="2" />
              <path strokeLinecap="round" strokeLinejoin="round" d="m16 10 6-3v10l-6-3" />
            </svg>
            <span>{mirrorOpen ? "Chiudi" : "Specchio"}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            title="Aggiorna stato microfono e fotocamera"
          className="rounded-full p-1 opacity-75 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
        >
          <svg
            className="h-3 w-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
            />
          </svg>
          </button>
        </div>
      </div>

      {mirrorOpen && (
        <div className="relative mb-1.5 flex items-center justify-center overflow-hidden rounded-xl border border-black/10 bg-zinc-950 dark:border-white/15">
          {mirrorError ? (
            <div className="flex h-36 w-full items-center justify-center px-3 text-center text-[10px] font-medium text-rose-300">
              {mirrorError}
            </div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={(e) => {
                applyVideoMetrics(
                  e.currentTarget.videoWidth,
                  e.currentTarget.videoHeight
                );
              }}
              onResize={(e) => {
                applyVideoMetrics(
                  e.currentTarget.videoWidth,
                  e.currentTarget.videoHeight
                );
              }}
              style={{
                aspectRatio: String(mirrorAspect),
                height: mirrorMaxHeightCss,
                width: "auto",
                maxWidth: "100%",
              }}
              className="block -scale-x-100 object-cover"
            />
          )}
          <span className="pointer-events-none absolute left-2 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white/90">
            Specchio pre-call
            {mirrorResolution ? ` · ${mirrorResolution}` : ""}
          </span>
        </div>
      )}

      {/* INDICATORI PRIVACY HARDWARE: MICROFONO & FOTOCAMERA */}
      <div className="grid grid-cols-2 gap-1.5">
        {/* Stato Microfono */}
        <div
          className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${
            meetings.micMuted
              ? "bg-rose-500/12"
              : meetings.micInUse
              ? "bg-amber-500/14"
              : "bg-black/4 dark:bg-white/5"
          }`}
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              meetings.micMuted
                ? "bg-rose-500"
                : meetings.micInUse
                ? "animate-pulse bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)]"
                : "bg-zinc-400/45"
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="text-[9.5px] font-bold leading-tight">
              {meetings.micMuted ? "Microfono Muto" : "Microfono"}
            </div>
            <div className="truncate text-[8.5px] opacity-70" title={micLabel}>
              {micLabel}
            </div>
          </div>
        </div>

        {/* Stato Fotocamera */}
        <div
          className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${
            meetings.cameraInUse
              ? "bg-emerald-500/14"
              : "bg-black/4 dark:bg-white/5"
          }`}
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              meetings.cameraInUse
                ? "animate-pulse bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                : "bg-zinc-400/45"
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="text-[9.5px] font-bold leading-tight">
              Fotocamera
            </div>
            <div className="truncate text-[8.5px] opacity-70" title={camLabel}>
              {camLabel}
            </div>
          </div>
        </div>
      </div>

      {/* CONTROLLO RAPIDO MICROFONO (MUTE UNIVERSALE & GUADAGNO) */}
      {meetings.micAvailable && (
        <div className="mt-1.5 flex items-center gap-2 rounded-xl bg-black/4 px-2.5 py-1.5 dark:bg-white/5">
          <button
            type="button"
            onClick={onToggleMicMute}
            className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[9.5px] font-bold transition cursor-pointer ${
              meetings.micMuted
                ? "bg-rose-500 text-white shadow-xs hover:bg-rose-600"
                : "wdi-accent-chip wdi-accent-chip-hover"
            }`}
          >
            <svg
              className="h-3 w-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              {meetings.micMuted ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M1 1l22 22M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23M12 19v4m-4 0h8"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v4m-4 0h8"
                />
              )}
            </svg>
            <span>{meetings.micMuted ? "Riattiva Mic" : "Silenzia Mic"}</span>
          </button>

          <GlassSlider
            min={0}
            max={100}
            value={meetings.micMuted ? 0 : meetings.micVolumePercent}
            onChange={onSetMicVolume}
            size="sm"
            formatValue={(v) => `${v}%`}
            ariaLabel="Volume ingresso microfono"
            className="flex-1"
          />

          <span className="w-7 text-right text-[9px] font-bold tabular-nums opacity-75">
            {meetings.micMuted ? "0%" : `${meetings.micVolumePercent}%`}
          </span>
        </div>
      )}

      {/* PROSSIMO EVENTO / CALL DAL CALENDARIO */}
      {upcomingMeetEvent && (
        <div
          className={`mt-1.5 flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
            upcomingMeetEvent.meetLink
              ? "bg-emerald-500/12"
              : "wdi-accent-soft"
          }`}
        >
          <div className="min-w-0 flex-1">
            <div
              className={`text-[8.5px] font-bold uppercase tracking-wider ${
                upcomingMeetEvent.meetLink
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "wdi-accent-text"
              }`}
            >
              {upcomingMeetEvent.meetLink ? "Prossima Call" : "Prossimo Evento"} ·{" "}
              {upcomingMeetEvent.isAllDay
                ? "Tutto il giorno"
                : upcomingMeetEvent.timeRange.split(" - ")[0]}
            </div>
            <div className="truncate text-[10.5px] font-semibold">
              {upcomingMeetEvent.title}
            </div>
          </div>
          {upcomingMeetEvent.meetLink ? (
            <button
              type="button"
              onClick={() =>
                onLaunchPlatform("meet", upcomingMeetEvent.meetLink)
              }
              className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[9.5px] font-bold text-white shadow-xs transition hover:bg-emerald-500 cursor-pointer"
            >
              Partecipa
            </button>
          ) : (
            onOpenCalendar && (
              <button
                type="button"
                onClick={onOpenCalendar}
                className="shrink-0 rounded-lg wdi-accent-solid px-2.5 py-1 text-[9.5px] font-bold shadow-xs transition cursor-pointer"
              >
                Apri Calendar
              </button>
            )
          )}
        </div>
      )}

      {/* ACCESSO RAPIDO: ZOOM · GOOGLE MEET · MICROSOFT TEAMS */}
      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
        {/* Zoom */}
        <button
          type="button"
          onClick={() => onLaunchPlatform("zoom")}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-black/4 px-2 py-2 text-[10px] font-bold transition hover:bg-black/8 dark:bg-white/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-blue-500 text-[9px] font-extrabold text-white">
            Z
          </span>
          <span>Zoom</span>
        </button>

        {/* Google Meet */}
        <button
          type="button"
          onClick={() => onLaunchPlatform("meet")}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-black/4 px-2 py-2 text-[10px] font-bold transition hover:bg-black/8 dark:bg-white/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-emerald-500 text-[9px] font-extrabold text-white">
            M
          </span>
          <span>Meet</span>
        </button>

        {/* Microsoft Teams */}
        <button
          type="button"
          onClick={() => onLaunchPlatform("teams")}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-black/4 px-2 py-2 text-[10px] font-bold transition hover:bg-black/8 dark:bg-white/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-indigo-500 text-[9px] font-extrabold text-white">
            T
          </span>
          <span>Teams</span>
        </button>
      </div>
    </div>
  );
};
