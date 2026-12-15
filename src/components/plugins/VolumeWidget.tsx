import React from "react";
import { VolumePayload } from "../../types/plugins";

const SpeakerIcon: React.FC<{
  percent: number;
  muted: boolean;
  className?: string;
}> = ({ percent, muted, className = "h-3.5 w-3.5" }) => {
  if (muted || percent === 0) {
    return (
      <svg className={`${className} text-rose-500`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
      </svg>
    );
  }
  if (percent < 50) {
    return (
      <svg className={`${className} text-sky-400`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07" />
      </svg>
    );
  }
  return (
    <svg className={`${className} text-sky-400`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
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
      className="flex items-center gap-1 text-[11px] font-semibold tabular-nums"
    >
      <SpeakerIcon percent={volume.volumePercent} muted={volume.isMuted} />
      <span>{volume.isMuted ? "Muto" : `${volume.volumePercent}%`}</span>
    </div>
  );
};

interface VolumeExpandedCardProps {
  volume: VolumePayload | null;
  onSetVolumePercent: (percent: number) => void;
  onToggleMute: () => void;
}

export const VolumeExpandedCard: React.FC<VolumeExpandedCardProps> = ({
  volume,
  onSetVolumePercent,
  onToggleMute,
}) => {
  const pct = volume ? volume.volumePercent : 0;
  const muted = volume ? volume.isMuted : false;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-sky-500/65 bg-gradient-to-br from-white via-white to-sky-50/80 p-3 shadow-sm shadow-sky-500/10
                 dark:border-sky-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-sky-950/55"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-300">
          Audio · Volume Master
        </span>
        <span className="text-xs font-bold tabular-nums">
          {volume ? (muted ? "Muto" : `${pct}%`) : "--%"}
        </span>
      </div>

      <div className="my-2 flex items-center gap-2.5">
        <button
          disabled={!volume}
          onClick={onToggleMute}
          title={muted ? "Riattiva audio" : "Disattiva audio"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 transition hover:bg-sky-500/25 disabled:opacity-30"
        >
          <SpeakerIcon percent={pct} muted={muted} className="h-4 w-4" />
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

      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold">
        {[
          { label: "Muto", action: onToggleMute, active: muted },
          { label: "25%", action: () => onSetVolumePercent(25), active: !muted && pct === 25 },
          { label: "50%", action: () => onSetVolumePercent(50), active: !muted && pct === 50 },
          { label: "100%", action: () => onSetVolumePercent(100), active: !muted && pct === 100 },
        ].map((btn) => (
          <button
            key={btn.label}
            disabled={!volume}
            onClick={btn.action}
            className={`flex-1 rounded-lg py-1 transition ${
              btn.active
                ? "bg-sky-500 text-white shadow-sm shadow-sky-500/30"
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
