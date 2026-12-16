import React, { useId } from "react";
import { SysMonPayload, SysMonPreferences } from "../../types/plugins";

function loadColor(pct: number): string {
  if (pct >= 85) return "bg-rose-500";
  if (pct >= 60) return "bg-amber-500";
  return "bg-teal-400";
}

function loadStroke(pct: number): string {
  if (pct >= 85) return "#f43f5e";
  if (pct >= 60) return "#f59e0b";
  return "#14b8a6";
}

const HardwareSparkline: React.FC<{
  samples: number[];
  strokeColor: string;
}> = ({ samples, strokeColor }) => {
  const uid = useId().replace(/:/g, "");
  const w = 110;
  const h = 24;
  const pts = samples.map((val, idx) => {
    const x = samples.length > 1 ? (idx / (samples.length - 1)) * w : w;
    const ratio = Math.min(1, Math.max(0, val / 100));
    const y = h - 2 - ratio * (h - 5);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${pts.join(" L ")}`;
  const areaPath = `M 0,${h} L ${pts.join(" L ")} L ${w},${h} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="mt-1.5 h-6 w-full overflow-visible"
    >
      <defs>
        <linearGradient id={`hwGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.35" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#hwGrad-${uid})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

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

export const SysMonExpandedCard: React.FC<{
  sysmon: SysMonPayload | null;
  prefs?: SysMonPreferences;
  cpuHistory?: number[];
  ramHistory?: number[];
}> = ({ sysmon, prefs, cpuHistory = [], ramHistory = [] }) => {
  const cpu = sysmon ? Math.min(100, Math.max(0, sysmon.cpuPercent)) : 0;
  const ram = sysmon ? Math.min(100, Math.max(0, sysmon.ramPercent)) : 0;
  const disk = sysmon ? Math.min(100, Math.max(0, sysmon.diskPercent ?? 0)) : 0;
  const showDisk = prefs ? prefs.showDiskSection : true;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl bg-teal-500/[0.06] p-2.5 dark:bg-teal-400/[0.08]"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[9px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-300">
          Risorse PC
        </span>
        <span className="rounded bg-teal-500/15 px-1.5 py-0.2 text-[8px] font-bold text-teal-600 dark:text-teal-300">
          LIVE
        </span>
      </div>

      {/* Due schede affiancate con sparkline in tempo reale */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded-xl border border-teal-500/20 bg-teal-500/[0.05] px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9.5px] tabular-nums">
            <span className="font-semibold opacity-75">CPU</span>
            <span className="font-bold">
              {sysmon ? `${sysmon.cpuPercent.toFixed(0)}%` : "--%"}
            </span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(cpu)}`}
              style={{ width: `${cpu}%` }}
            />
          </div>
          {cpuHistory.length > 1 && (
            <HardwareSparkline
              samples={cpuHistory}
              strokeColor={loadStroke(cpu)}
            />
          )}
        </div>

        <div className="rounded-xl border border-teal-500/20 bg-teal-500/[0.05] px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9.5px] tabular-nums">
            <span className="font-semibold opacity-75">RAM</span>
            <span className="font-bold">
              {sysmon ? `${sysmon.ramPercent}%` : "--%"}
            </span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(ram)}`}
              style={{ width: `${ram}%` }}
            />
          </div>
          {ramHistory.length > 1 && (
            <HardwareSparkline
              samples={ramHistory}
              strokeColor="#0ea5e9"
            />
          )}
        </div>
      </div>

      {/* Spazio Disco Usato / Residuo */}
      {showDisk && (
        <div className="mt-1.5 rounded-xl border border-teal-500/20 bg-teal-500/[0.05] px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9.5px] tabular-nums">
            <span className="font-semibold opacity-80">
              Disco {sysmon?.diskDrive ?? "C:"}
            </span>
            <span className="font-bold">{sysmon ? `${disk}%` : "--%"}</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(disk)}`}
              style={{ width: `${disk}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[8.5px] tabular-nums opacity-75">
            <span>
              Usato:{" "}
              <strong>
                {sysmon ? `${sysmon.diskUsedGb.toFixed(1)} GB` : "-- GB"}
              </strong>
            </span>
            <span>
              Residuo:{" "}
              <strong>
                {sysmon ? `${sysmon.diskFreeGb.toFixed(1)} GB` : "-- GB"}
              </strong>
            </span>
          </div>
        </div>
      )}

      <div className="mt-1 text-right text-[8.5px] tabular-nums opacity-65">
        {sysmon
          ? `RAM: ${sysmon.ramUsedGb.toFixed(1)} / ${sysmon.ramTotalGb.toFixed(0)} GB`
          : "Lettura memoria..."}
      </div>
    </div>
  );
};
