import React from "react";
import { VolumePayload, VolumeSpectrumPayload } from "../../types/plugins";

const SpeakerIcon: React.FC<{
  percent: number;
  muted: boolean;
  className?: string;
}> = ({ percent, muted, className = "h-3.5 w-3.5" }) => {
  if (muted || percent === 0) {
    return (
      <svg
        className={`${className} text-rose-500`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"
        />
      </svg>
    );
  }
  if (percent < 50) {
    return (
      <svg
        className={`${className} text-sky-400`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07"
        />
      </svg>
    );
  }
  return (
    <svg
      className={`${className} text-sky-400`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"
      />
    </svg>
  );
};

interface VolumeCompactProps {
  volume: VolumePayload | null;
  wheelStep: number;
  onStepVolume: (delta: number) => void;
}

export const VolumeCompact: React.FC<VolumeCompactProps> = ({
  volume,
  wheelStep,
  onStepVolume,
}) => {
  if (!volume) {
    return null;
  }

  return (
    <div
      onWheel={(e) => {
        e.stopPropagation();
        onStepVolume(e.deltaY < 0 ? wheelStep : -wheelStep);
      }}
      title="Scorri la rotellina per regolare il volume"
      className="flex items-center gap-1 text-[10.5px] font-semibold tabular-nums"
    >
      <SpeakerIcon
        percent={volume.volumePercent}
        muted={volume.isMuted}
        className="h-3 w-3"
      />
      <span>{volume.isMuted ? "0%" : `${volume.volumePercent}%`}</span>
    </div>
  );
};

interface VolumeExpandedCardProps {
  volume: VolumePayload | null;
  spectrum?: VolumeSpectrumPayload;
  wheelStep?: number;
  onSetVolumePercent: (percent: number) => void;
  onToggleMute: () => void;
}

const DEFAULT_BANDS = new Array(16).fill(0);

export const VolumeExpandedCard: React.FC<VolumeExpandedCardProps> = ({
  volume,
  spectrum,
  wheelStep = 5,
  onSetVolumePercent,
  onToggleMute,
}) => {
  const pct = volume ? volume.volumePercent : 0;
  const muted = volume ? volume.isMuted : false;
  const rawBands =
    spectrum && spectrum.bands.length > 0 ? spectrum.bands : DEFAULT_BANDS;
  const isPlayingStream = Boolean(spectrum?.isActive && !muted && pct > 0);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      title={`Usa la rotellina del mouse per regolare il volume (±${wheelStep}%)`}
      className="flex flex-col justify-between rounded-2xl bg-sky-500/[0.06] p-2.5 dark:bg-sky-400/[0.08]"
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-300">
            Volume
          </span>
          <span className="rounded bg-sky-500/15 px-1.5 py-0.2 text-[8px] font-semibold text-sky-700 dark:text-sky-300">
            Rotellina ±{wheelStep}%
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {isPlayingStream && (
            <span className="flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.2 text-[8px] font-bold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              AUDIO LIVE
            </span>
          )}
          <span className="text-[11px] font-bold tabular-nums">
            {volume ? (muted ? "Muto" : `${pct}%`) : "--%"}
          </span>
        </div>
      </div>

      {/* EQUALIZZATORE GRAFICO SINCRONIZZATO AL FLUSSO AUDIO */}
      <div className="mt-2 rounded-xl border border-sky-500/15 bg-white/65 px-2.5 pt-2 pb-1.5 dark:border-white/10 dark:bg-zinc-900/75">
        <div className="flex h-11 items-end justify-between gap-[3px]">
          {rawBands.map((level, idx) => {
            const effectiveLevel = muted || pct === 0 ? 0 : level;
            const heightPct = Math.max(8, Math.min(100, effectiveLevel));
            const isHot = effectiveLevel >= 72;
            const isMid = effectiveLevel >= 40;

            return (
              <div
                key={idx}
                className="relative flex h-full flex-1 flex-col justify-end"
              >
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-t-[3px] transition-[height] duration-75 ease-out ${
                    effectiveLevel <= 2
                      ? "bg-zinc-400/30 dark:bg-white/15"
                      : isHot
                      ? "bg-gradient-to-t from-sky-500 via-cyan-400 to-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.45)]"
                      : isMid
                      ? "bg-gradient-to-t from-sky-600 via-sky-400 to-cyan-300"
                      : "bg-gradient-to-t from-sky-600/85 to-sky-400/90"
                  }`}
                />
              </div>
            );
          })}
        </div>

        <div className="mt-1 flex items-center justify-between text-[7.5px] font-semibold uppercase tracking-wider opacity-45">
          <span>Bassi</span>
          <span>Medi</span>
          <span>Acuti</span>
        </div>
      </div>

      {/* Slider e pulsante Muto */}
      <div className="my-2 flex items-center gap-2">
        <button
          disabled={!volume}
          onClick={onToggleMute}
          title={muted ? "Riattiva audio" : "Disattiva audio"}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 transition hover:bg-sky-500/25 disabled:opacity-30 cursor-pointer"
        >
          <SpeakerIcon percent={pct} muted={muted} className="h-3.5 w-3.5" />
        </button>

        <input
          type="range"
          min={0}
          max={100}
          disabled={!volume}
          value={muted ? 0 : pct}
          onChange={(e) => onSetVolumePercent(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer accent-sky-500"
        />
      </div>

      {/* Preset rapidi */}
      <div className="flex items-center justify-between gap-1 text-[9px] font-semibold">
        {[
          { label: "Muto", action: onToggleMute, active: muted },
          {
            label: "25%",
            action: () => onSetVolumePercent(25),
            active: !muted && pct === 25,
          },
          {
            label: "50%",
            action: () => onSetVolumePercent(50),
            active: !muted && pct === 50,
          },
          {
            label: "100%",
            action: () => onSetVolumePercent(100),
            active: !muted && pct === 100,
          },
        ].map((btn) => (
          <button
            key={btn.label}
            disabled={!volume}
            onClick={btn.action}
            className={`flex-1 rounded-md py-0.5 transition cursor-pointer ${
              btn.active
                ? "bg-sky-500 text-white shadow-sm"
                : "bg-black/5 opacity-80 hover:opacity-100 dark:bg-white/10"
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
};
