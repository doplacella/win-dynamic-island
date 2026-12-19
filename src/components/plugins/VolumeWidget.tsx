import React from "react";
import { VolumePayload, VolumeSpectrumPayload } from "../../types/plugins";
import { GlassSelect } from "../ui/GlassSelect";
import { GlassSlider } from "../ui/GlassSlider";
import { SpectrumCanvas } from "./volume/SpectrumCanvas";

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

interface VolumeExpandedCardProps {
  volume: VolumePayload | null;
  spectrum?: VolumeSpectrumPayload;
  wheelStep?: number;
  dynamicCanvasEffects?: boolean;
  animationsEnabled?: boolean;
  onSetVolumePercent: (percent: number) => void;
  onToggleMute: () => void;
  onSelectOutputDevice?: (deviceId: string) => void;
  onSetAppVolumePercent?: (pid: number, percent: number) => void;
  onToggleAppMute?: (pid: number) => void;
}

const DEFAULT_BANDS = new Array(16).fill(0);

export const VolumeExpandedCard: React.FC<VolumeExpandedCardProps> = ({
  volume,
  spectrum,
  wheelStep = 5,
  dynamicCanvasEffects = true,
  animationsEnabled = true,
  onSetVolumePercent,
  onToggleMute,
  onSelectOutputDevice,
  onSetAppVolumePercent,
  onToggleAppMute,
}) => {
  const pct = volume ? volume.volumePercent : 0;
  const muted = volume ? volume.isMuted : false;
  const rawBands =
    spectrum && spectrum.bands.length > 0 ? spectrum.bands : DEFAULT_BANDS;
  const isPlayingStream = Boolean(spectrum?.isActive && !muted && pct > 0);
  const devices = volume?.outputDevices ?? [];
  const sessions = volume?.appSessions ?? [];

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
            Volume & Audio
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

      {/* SELETTORE DISPOSITIVO DI USCITA AUDIO */}
      {devices.length > 0 && (
        <div className="mt-1.5 flex items-center gap-1.5">
          <svg
            className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 18v-6a9 9 0 0 1 18 0v6"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"
            />
          </svg>
          <GlassSelect
            value={volume?.activeDeviceId ?? ""}
            onChange={(val) => onSelectOutputDevice?.(val)}
            options={devices.map((dev) => ({ value: dev.id, label: dev.name }))}
            ariaLabel="Dispositivo di uscita audio"
            size="sm"
            className="w-full"
          />
        </div>
      )}

      {/* EQUALIZZATORE GRAFICO SINCRONIZZATO AL FLUSSO AUDIO */}
      <div className="mt-2 rounded-xl border border-sky-500/15 bg-white/65 px-2.5 pt-2 pb-1.5 dark:border-white/10 dark:bg-zinc-900/75">
        {dynamicCanvasEffects ? (
          <SpectrumCanvas
            bands={rawBands}
            muted={muted}
            volumePercent={pct}
            animationsEnabled={animationsEnabled}
          />
        ) : (
          <div className="flex h-9 items-end justify-between gap-[3px]">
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
        )}

        <div className="mt-1 flex items-center justify-between text-[7.5px] font-semibold uppercase tracking-wider opacity-70">
          <span>Bassi</span>
          <span>Medi</span>
          <span>Acuti</span>
        </div>
      </div>

      {/* Slider Master e pulsante Muto */}
      <div className="my-2 flex items-center gap-2">
        <button
          disabled={!volume}
          onClick={onToggleMute}
          title={muted ? "Riattiva audio" : "Disattiva audio"}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 transition hover:bg-sky-500/25 disabled:opacity-30 cursor-pointer"
        >
          <SpeakerIcon percent={pct} muted={muted} className="h-3.5 w-3.5" />
        </button>

        <GlassSlider
          min={0}
          max={100}
          disabled={!volume}
          value={muted ? 0 : pct}
          onChange={onSetVolumePercent}
          accentColor="#0ea5e9"
          size="sm"
          formatValue={(v) => `${v}%`}
          ariaLabel="Volume master"
          className="flex-1"
        />
      </div>

      {/* Preset rapidi */}
      <div className="flex items-center justify-between gap-1 text-[9px] font-semibold">
        {[
          { label: "Muto", action: onToggleMute, active: muted },
          {
            label: "Notte 25%",
            action: () => onSetVolumePercent(25),
            active: !muted && pct === 25,
          },
          {
            label: "50%",
            action: () => onSetVolumePercent(50),
            active: !muted && pct === 50,
          },
          {
            label: "Call 70%",
            action: () => onSetVolumePercent(70),
            active: !muted && pct === 70,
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

      {/* MIXER PER SINGOLA APPLICAZIONE */}
      {sessions.length > 0 && (
        <div className="mt-2 border-t border-sky-500/15 pt-2">
          <div className="mb-1 flex items-center justify-between text-[8.5px] font-bold uppercase tracking-wider opacity-60">
            <span>Mixer Applicazioni</span>
            <span>{sessions.length} attive</span>
          </div>
          <div className="max-h-[96px] space-y-1.5 overflow-y-auto pr-0.5">
            {sessions.map((app) => (
              <div
                key={`${app.pid}-${app.name}`}
                className="flex items-center gap-2 rounded-lg bg-white/55 px-2 py-1 dark:bg-white/[0.04]"
              >
                <button
                  type="button"
                  onClick={() => onToggleAppMute?.(app.pid)}
                  title={
                    app.isMuted
                      ? `Riattiva ${app.name}`
                      : `Silenzia ${app.name}`
                  }
                  className="shrink-0 cursor-pointer"
                >
                  <SpeakerIcon
                    percent={app.volumePercent}
                    muted={app.isMuted}
                    className="h-3 w-3"
                  />
                </button>
                <span
                  title={app.name}
                  className="w-24 truncate text-[9.5px] font-semibold"
                >
                  {app.name}
                </span>
                <GlassSlider
                  min={0}
                  max={100}
                  value={app.isMuted ? 0 : app.volumePercent}
                  onChange={(val) => onSetAppVolumePercent?.(app.pid, val)}
                  accentColor="#0ea5e9"
                  size="xs"
                  formatValue={(v) => `${v}%`}
                  ariaLabel={`Volume ${app.name}`}
                  className="flex-1"
                />
                <span className="w-7 text-right text-[9px] font-bold tabular-nums opacity-75">
                  {app.isMuted ? "0%" : `${app.volumePercent}%`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
