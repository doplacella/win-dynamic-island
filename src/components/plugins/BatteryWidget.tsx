import React from "react";
import { BatteryPayload, PowerProfileId } from "../../types/plugins";
import { GlassSlider } from "../ui/GlassSlider";

function formatRemaining(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0) return `${h}h ${m}m rimasti`;
  return `${m} min rimasti`;
}

interface BatteryExpandedCardProps {
  battery: BatteryPayload | null;
  profileError: string | null;
  brightnessError?: string | null;
  onSelectProfile: (profile: PowerProfileId) => void;
  onSetBrightness?: (percent: number) => void;
}

export const BatteryExpandedCard: React.FC<BatteryExpandedCardProps> = ({
  battery,
  profileError,
  brightnessError = null,
  onSelectProfile,
  onSetBrightness,
}) => {
  const pct = battery ? battery.percent : 100;
  const hasBat = battery ? battery.hasBattery : true;
  const charging = battery ? battery.isCharging : false;
  const brightness =
    battery?.brightnessPercent !== null &&
    battery?.brightnessPercent !== undefined
      ? battery.brightnessPercent
      : null;

  const barColor = charging
    ? "bg-emerald-500"
    : pct <= 20
    ? "bg-rose-500"
    : pct <= 45
    ? "bg-amber-500"
    : "bg-lime-500";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl bg-lime-500/[0.07] p-2.5 dark:bg-lime-400/[0.08]"
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[9px] font-bold uppercase tracking-wider text-lime-700 dark:text-lime-300">
          Energia & Schermo
        </span>
        {battery?.batterySaverActive && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[8.5px] font-bold text-amber-700 dark:text-amber-300">
            Risparmio attivo
          </span>
        )}
      </div>

      {/* Stato Batteria o Alimentazione CA */}
      <div className="mt-1 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold leading-none tabular-nums">
              {hasBat ? `${pct}%` : "CA"}
            </span>
            <span className="text-[10px] font-medium opacity-75">
              {!hasBat
                ? "Alimentazione rete"
                : charging
                ? "In carica ⚡"
                : battery?.isPluggedIn
                ? "Collegato"
                : "A batteria"}
            </span>
          </div>
          {battery?.remainingMinutes !== null &&
            battery?.remainingMinutes !== undefined && (
              <div className="mt-0.5 text-[9.5px] opacity-65">
                {formatRemaining(battery.remainingMinutes)}
              </div>
            )}
        </div>

        {hasBat && (
          <div className="flex items-center">
            <div className="h-4 w-9 overflow-hidden rounded border border-zinc-400/70 p-0.5 dark:border-white/30">
              <div
                className={`h-full rounded-[2px] transition-all duration-500 ${barColor}`}
                style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
              />
            </div>
            <div className="h-1.5 w-0.5 rounded-r bg-zinc-400/70 dark:bg-white/30" />
          </div>
        )}
      </div>

      {/* REGOLAZIONE LUMINOSITÀ MONITOR */}
      <div
        onWheel={(e) => {
          if (onSetBrightness) {
            e.stopPropagation();
            const cur = brightness ?? 70;
            const delta = e.deltaY < 0 ? 5 : -5;
            onSetBrightness(cur + delta);
          }
        }}
        title="Scorri la rotellina per regolare la luminosità dello schermo"
        className="mt-2 rounded-xl border border-lime-500/20 bg-white/60 p-2 dark:border-white/10 dark:bg-zinc-900/60"
      >
        <div className="flex items-center justify-between text-[9.5px]">
          <div className="flex items-center gap-1 font-semibold">
            <svg
              className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="4" />
              <path
                strokeLinecap="round"
                d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
              />
            </svg>
            <span>Luminosità Monitor</span>
          </div>
          <span className="font-bold tabular-nums">
            {brightness !== null ? `${brightness}%` : "Auto"}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-2">
          <GlassSlider
            min={0}
            max={100}
            value={brightness ?? 70}
            onChange={(val) => onSetBrightness?.(val)}
            accentColor="#f59e0b"
            size="sm"
            formatValue={(v) => `${v}%`}
            ariaLabel="Luminosità monitor"
            className="flex-1"
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-1 text-[8.5px] font-semibold">
          {[25, 50, 75, 100].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => onSetBrightness?.(val)}
              className={`flex-1 rounded py-0.5 transition cursor-pointer ${
                brightness === val
                  ? "bg-amber-500 text-zinc-950 shadow-xs"
                  : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
              }`}
            >
              {val}%
            </button>
          ))}
        </div>

        {brightnessError && (
          <div className="mt-1 text-[8.5px] text-rose-500 line-clamp-1">
            {brightnessError}
          </div>
        )}
      </div>

      {/* Selettore Profilo Energetico Windows */}
      <div className="mt-2">
        <div className="mb-1 text-[9px] font-semibold uppercase opacity-60">
          Profilo Energetico
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/5 p-0.5 text-[9.5px] font-semibold dark:bg-white/10">
          {(
            [
              { id: "power-saver", label: "Risparmio" },
              { id: "balanced", label: "Bilanciato" },
              { id: "high-performance", label: "Prestazioni" },
            ] as { id: PowerProfileId; label: string }[]
          ).map((plan) => {
            const active = battery?.powerProfile === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => onSelectProfile(plan.id)}
                className={`rounded-lg py-1 transition cursor-pointer ${
                  active
                    ? "bg-lime-600 text-white shadow-sm dark:bg-lime-500 dark:text-zinc-950"
                    : "opacity-75 hover:opacity-100"
                }`}
              >
                {plan.label}
              </button>
            );
          })}
        </div>
      </div>

      {profileError && (
        <div className="mt-1 text-[9px] text-rose-500 line-clamp-1">
          {profileError}
        </div>
      )}
    </div>
  );
};
