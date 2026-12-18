import React, { useId, useState } from "react";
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

export const SysMonExpandedCard: React.FC<{
  sysmon: SysMonPayload | null;
  prefs?: SysMonPreferences;
  cpuHistory?: number[];
  ramHistory?: number[];
  killError?: string | null;
  onTerminateProcess?: (pid: number) => void;
}> = ({
  sysmon,
  prefs,
  cpuHistory = [],
  ramHistory = [],
  killError = null,
  onTerminateProcess,
}) => {
  const [procSort, setProcSort] = useState<"cpu" | "ram">("cpu");
  const [confirmPid, setConfirmPid] = useState<number | null>(null);

  const cpu = sysmon ? Math.min(100, Math.max(0, sysmon.cpuPercent)) : 0;
  const ram = sysmon ? Math.min(100, Math.max(0, sysmon.ramPercent)) : 0;
  const showDisk = prefs ? prefs.showDiskSection : true;
  const showProcs = prefs ? prefs.showTopProcesses : true;

  const disks = sysmon?.disks ?? [];
  const topProcesses =
    procSort === "cpu"
      ? sysmon?.topCpuProcesses ?? []
      : sysmon?.topRamProcesses ?? [];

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

      {/* CPU & RAM con sparkline */}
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
              {sysmon
                ? `${sysmon.ramPercent}% (${sysmon.ramUsedGb.toFixed(1)}/${sysmon.ramTotalGb.toFixed(0)}G)`
                : "--%"}
            </span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(ram)}`}
              style={{ width: `${ram}%` }}
            />
          </div>
          {ramHistory.length > 1 && (
            <HardwareSparkline samples={ramHistory} strokeColor="#0ea5e9" />
          )}
        </div>
      </div>

      {/* SUPPORTO MULTI-DISCO (Unità fisse ed esterne collegate) */}
      {showDisk && disks.length > 0 && (
        <div className="mt-1.5 rounded-xl border border-teal-500/20 bg-teal-500/[0.05] px-2.5 py-1.5">
          <div className="mb-1 flex items-center justify-between text-[8.5px] font-bold uppercase tracking-wider opacity-65">
            <span>Unità Archiviazione ({disks.length})</span>
            <span>Usato / Residuo</span>
          </div>
          <div className="max-h-[82px] space-y-1.5 overflow-y-auto pr-0.5">
            {disks.map((d) => (
              <div key={d.drive}>
                <div className="flex items-center justify-between gap-1.5 text-[9px] tabular-nums">
                  <span className="truncate font-semibold">
                    {d.drive} <span className="opacity-65">({d.label})</span>
                  </span>
                  <span className="shrink-0 font-bold">
                    {d.usedGb.toFixed(0)}/{d.totalGb.toFixed(0)} GB ·{" "}
                    <span className="text-teal-700 dark:text-teal-300">
                      {d.freeGb.toFixed(0)} GB liberi
                    </span>
                  </span>
                </div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${loadColor(d.percent)}`}
                    style={{ width: `${d.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TOP 3 PROCESSI PER CPU O RAM + CHIUSURA RAPIDA */}
      {showProcs && topProcesses.length > 0 && (
        <div className="mt-1.5 rounded-xl border border-teal-500/20 bg-teal-500/[0.05] px-2.5 py-1.5">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-65">
              Top 3 Processi
            </span>
            <div className="flex items-center rounded-md bg-black/5 p-0.5 text-[8px] font-bold dark:bg-white/10">
              <button
                type="button"
                onClick={() => setProcSort("cpu")}
                className={`rounded px-1.5 py-0.2 transition cursor-pointer ${
                  procSort === "cpu"
                    ? "bg-teal-500 text-white"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                CPU
              </button>
              <button
                type="button"
                onClick={() => setProcSort("ram")}
                className={`rounded px-1.5 py-0.2 transition cursor-pointer ${
                  procSort === "ram"
                    ? "bg-teal-500 text-white"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                RAM
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {topProcesses.map((proc) => {
              const isConfirming = confirmPid === proc.pid;
              return (
                <div
                  key={proc.pid}
                  className="flex items-center justify-between gap-1.5 rounded-lg bg-white/55 px-2 py-0.5 text-[9.5px] dark:bg-white/[0.04]"
                >
                  <span
                    title={`${proc.name} · PID ${proc.pid} · CPU ${proc.cpuPercent.toFixed(1)}% · RAM ${proc.ramMb >= 1024 ? `${(proc.ramMb / 1024).toFixed(2)} GB` : `${Math.round(proc.ramMb)} MB`}`}
                    className="min-w-0 flex-1 truncate font-semibold"
                  >
                    {proc.name}
                  </span>

                  <span className="shrink-0 font-bold tabular-nums opacity-80">
                    {procSort === "cpu"
                      ? `${proc.cpuPercent.toFixed(1)}%`
                      : proc.ramMb >= 1024
                      ? `${(proc.ramMb / 1024).toFixed(1)} GB`
                      : `${Math.round(proc.ramMb)} MB`}
                  </span>

                  {isConfirming ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmPid(null);
                          onTerminateProcess?.(proc.pid);
                        }}
                        className="rounded bg-rose-500 px-1.5 py-0.2 text-[8px] font-bold text-white hover:bg-rose-600 cursor-pointer"
                      >
                        Chiudi
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmPid(null)}
                        className="rounded bg-black/10 px-1 py-0.2 text-[8px] font-bold dark:bg-white/15 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmPid(proc.pid)}
                      title={`Termina ${proc.name}`}
                      className="shrink-0 rounded px-1 py-0.2 text-[8.5px] font-bold text-rose-600 opacity-75 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
                    >
                      Termina
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {killError && (
            <div className="mt-1 text-[8.5px] text-rose-500 line-clamp-1">
              {killError}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
