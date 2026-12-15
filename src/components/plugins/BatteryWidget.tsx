import React from "react";
import { BatteryPayload, PowerProfileId } from "../../types/plugins";

function formatRemaining(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0) return `${h}h ${m}m rimasti`;
  return `${m} min rimasti`;
}

interface BatteryExpandedCardProps {
  battery: BatteryPayload | null;
  profileError: string | null;
  onSelectProfile: (profile: PowerProfileId) => void;
}

export const BatteryExpandedCard: React.FC<BatteryExpandedCardProps> = ({
  battery,
  profileError,
  onSelectProfile,
}) => {
  const pct = battery ? battery.percent : 100;
  const hasBat = battery ? battery.hasBattery : true;
  const charging = battery ? battery.isCharging : false;

  const barColor =
    charging
      ? "bg-emerald-500"
      : pct <= 20
      ? "bg-rose-500"
      : pct <= 45
      ? "bg-amber-500"
      : "bg-lime-500";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-lime-500/65 bg-gradient-to-br from-white via-white to-lime-50/80 p-2.5 shadow-sm shadow-lime-500/10
                 dark:border-lime-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-lime-950/55"
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[9px] font-bold uppercase tracking-wider text-lime-700 dark:text-lime-300">
          Energia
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
