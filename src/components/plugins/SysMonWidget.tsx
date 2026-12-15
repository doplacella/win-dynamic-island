import React from "react";
import { SysMonPayload, SysMonPreferences } from "../../types/plugins";

function loadColor(pct: number): string {
  if (pct >= 85) return "bg-rose-500 text-rose-500";
  if (pct >= 60) return "bg-amber-500 text-amber-500";
  return "bg-teal-400 text-teal-400";
}

export const SysMonCompact: React.FC<{
  sysmon: SysMonPayload | null;
  prefs: SysMonPreferences;
}> = ({ sysmon, prefs }) => {
  if (!prefs.showCpuCompact && !prefs.showRamCompact) {
    return null;
  }

  if (!sysmon) {
    return <span className="text-[11px] opacity-60">CPU --%</span>;
  }

  const cpuRounded = Math.round(sysmon.cpuPercent);
  const dotClass =
    cpuRounded >= 85
      ? "bg-rose-500"
      : cpuRounded >= 60
      ? "bg-amber-400"
      : "bg-teal-400";

  return (
    <div className="flex items-center gap-1.5 text-[11px] font-medium tabular-nums">
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${dotClass}`} />
      {prefs.showCpuCompact && <span>CPU {cpuRounded}%</span>}
      {prefs.showCpuCompact && prefs.showRamCompact && (
        <span className="opacity-45">·</span>
      )}
      {prefs.showRamCompact && <span>RAM {sysmon.ramPercent}%</span>}
    </div>
  );
};

export const SysMonExpandedCard: React.FC<{ sysmon: SysMonPayload | null }> = ({
  sysmon,
}) => {
  const cpu = sysmon ? Math.min(100, Math.max(0, sysmon.cpuPercent)) : 0;
  const ram = sysmon ? Math.min(100, Math.max(0, sysmon.ramPercent)) : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-teal-500/65 bg-gradient-to-br from-white via-white to-teal-50/80 p-3 shadow-sm shadow-teal-500/10
                 dark:border-teal-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-teal-950/55"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-300">
          Sistema · Risorse
        </span>
        <span className="rounded-full bg-teal-500/15 px-1.5 py-0.5 text-[9px] font-bold text-teal-600 dark:text-teal-300">
          LIVE
        </span>
      </div>

      <div className="mt-2">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-semibold">CPU</span>
          <span className="font-bold tabular-nums">
            {sysmon ? `${sysmon.cpuPercent.toFixed(1)}%` : "--%"}
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              loadColor(cpu).split(" ")[0]
            }`}
            style={{ width: `${cpu}%` }}
          />
        </div>
      </div>

      <div className="mt-2.5">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-semibold">RAM</span>
          <span className="tabular-nums text-[11px]">
            {sysmon ? (
              <>
                <span className="font-bold">{sysmon.ramPercent}%</span>{" "}
                <span className="opacity-70">
                  ({sysmon.ramUsedGb.toFixed(1)}/{sysmon.ramTotalGb.toFixed(0)} GB)
                </span>
              </>
            ) : (
              "--%"
            )}
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              loadColor(ram).split(" ")[0]
            }`}
            style={{ width: `${ram}%` }}
          />
        </div>
      </div>
    </div>
  );
};
