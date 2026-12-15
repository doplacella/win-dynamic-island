import React from "react";
import { SysMonPayload, SysMonPreferences } from "../../types/plugins";

function loadColor(pct: number): string {
  if (pct >= 85) return "bg-rose-500";
  if (pct >= 60) return "bg-amber-500";
  return "bg-teal-400";
}

export const SysMonCompact: React.FC<{
  sysmon: SysMonPayload | null;
  prefs: SysMonPreferences;
}> = ({ sysmon, prefs }) => {
  if (!prefs.showCpuCompact && !prefs.showRamCompact) {
    return null;
  }

  if (!sysmon) {
    return <span className="text-[10.5px] opacity-60">CPU --%</span>;
  }

  const cpuRounded = Math.round(sysmon.cpuPercent);
  const dotClass =
    cpuRounded >= 85
      ? "bg-rose-500"
      : cpuRounded >= 60
      ? "bg-amber-400"
      : "bg-teal-400";

  return (
    <div className="flex items-center gap-1 text-[10.5px] font-medium tabular-nums">
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${dotClass}`} />
      {prefs.showCpuCompact && <span>{cpuRounded}%</span>}
      {prefs.showCpuCompact && prefs.showRamCompact && (
        <span className="opacity-40">/</span>
      )}
      {prefs.showRamCompact && <span>{sysmon.ramPercent}%</span>}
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
      className="flex flex-col justify-between rounded-xl border-[1.5px] border-teal-500/65 bg-gradient-to-br from-white via-white to-teal-50/80 p-2 shadow-sm shadow-teal-500/10
                 dark:border-teal-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-teal-950/55"
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-[9px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-300">
          Risorse PC
        </span>
        <span className="rounded bg-teal-500/15 px-1 text-[8px] font-bold text-teal-600 dark:text-teal-300">
          LIVE
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-[10.5px] tabular-nums">
          <span className="w-7 font-semibold opacity-80">CPU</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(cpu)}`}
              style={{ width: `${cpu}%` }}
            />
          </div>
          <span className="w-10 text-right font-bold">
            {sysmon ? `${sysmon.cpuPercent.toFixed(0)}%` : "--%"}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10.5px] tabular-nums">
          <span className="w-7 font-semibold opacity-80">RAM</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(ram)}`}
              style={{ width: `${ram}%` }}
            />
          </div>
          <span className="w-10 text-right font-bold">
            {sysmon ? `${sysmon.ramPercent}%` : "--%"}
          </span>
        </div>
      </div>

      <div className="mt-1 text-right text-[9px] tabular-nums opacity-65">
        {sysmon
          ? `Memoria: ${sysmon.ramUsedGb.toFixed(1)} / ${sysmon.ramTotalGb.toFixed(0)} GB`
          : "Lettura memoria..."}
      </div>
    </div>
  );
};
