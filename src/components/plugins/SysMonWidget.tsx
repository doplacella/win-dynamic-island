import React, { useId, useState } from "react";
import {
  BatteryPayload,
  NetworkPayload,
  SysMonPayload,
  SysMonPreferences,
} from "../../types/plugins";
import { formatSpeed } from "./NetworkWidget";

function loadColor(pct: number): string {
  if (pct >= 85) return "bg-rose-500";
  if (pct >= 60) return "bg-amber-500";
  return "wdi-accent-bg";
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
  const h = 18;
  const pts = samples.map((val, idx) => {
    const x = samples.length > 1 ? (idx / (samples.length - 1)) * w : w;
    const ratio = Math.min(1, Math.max(0, val / 100));
    const y = h - 1.5 - ratio * (h - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${pts.join(" L ")}`;
  const areaPath = `M 0,${h} L ${pts.join(" L ")} L ${w},${h} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="mt-1.5 h-[18px] w-full overflow-visible"
    >
      <defs>
        <linearGradient id={`hwGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#hwGrad-${uid})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.5"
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
  network?: NetworkPayload | null;
  battery?: BatteryPayload | null;
  onSelectTab?: (tab: "sysmon" | "network" | "battery") => void;
}> = ({
  sysmon,
  prefs,
  cpuHistory = [],
  ramHistory = [],
  killError = null,
  onTerminateProcess,
  network = null,
  battery = null,
  onSelectTab,
}) => {
  const [procSort, setProcSort] = useState<"cpu" | "ram">("cpu");
  const [confirmPid, setConfirmPid] = useState<number | null>(null);

  const cpu = sysmon ? Math.min(100, Math.max(0, sysmon.cpuPercent)) : 0;
  const ram = sysmon ? Math.min(100, Math.max(0, sysmon.ramPercent)) : 0;
  const showDisk = prefs ? prefs.showDiskSection : true;
  const showProcs = prefs ? prefs.showTopProcesses : true;

  const disks = sysmon?.disks ?? [];
  const primaryDisk = disks[0] ?? null;
  const extraDisks = disks.slice(1);
  const topProcesses =
    procSort === "cpu"
      ? sysmon?.topCpuProcesses ?? []
      : sysmon?.topRamProcesses ?? [];

  const batPct = battery?.hasBattery ? battery.percent : 100;
  const batColor = battery?.isCharging
    ? "bg-emerald-500"
    : batPct <= 20
    ? "bg-rose-500"
    : batPct <= 45
    ? "bg-amber-500"
    : "bg-emerald-500";
  const netConnected = network?.isConnected ?? false;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="wdi-accent-card flex flex-col justify-between rounded-2xl border p-3"
    >
      {/* Griglia panoramica borderless stile System Analytics (3×2) */}
      <div className="grid grid-cols-3 gap-x-4 gap-y-3">
        {/* CPU */}
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[9.5px] font-medium opacity-60">
            <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <rect x="6" y="6" width="12" height="12" rx="2" />
              <path strokeLinecap="round" d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
            </svg>
            <span className="truncate">CPU</span>
          </div>
          <div className="mt-0.5 text-[15px] font-extrabold leading-tight tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {sysmon ? `${sysmon.cpuPercent.toFixed(0)}%` : "--%"}
          </div>
          <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/12">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(cpu)}`}
              style={{ width: `${cpu}%` }}
            />
          </div>
          {cpuHistory.length > 1 ? (
            <HardwareSparkline
              samples={cpuHistory}
              strokeColor={loadStroke(cpu)}
            />
          ) : (
            <div className="mt-1 text-[9px] opacity-55">
              Carico di sistema
            </div>
          )}
        </div>

        {/* RAM */}
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[9.5px] font-medium opacity-60">
            <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <rect x="3" y="7" width="18" height="10" rx="2" />
              <path strokeLinecap="round" d="M7 11v2M11 11v2M15 11v2M17 7v-2M7 7v-2M12 17v2" />
            </svg>
            <span className="truncate">Memoria</span>
          </div>
          <div className="mt-0.5 text-[15px] font-extrabold leading-tight tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {sysmon ? `${sysmon.ramPercent}%` : "--%"}
          </div>
          <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/12">
            <div
              className={`h-full rounded-full transition-all duration-500 ${loadColor(ram)}`}
              style={{ width: `${ram}%` }}
            />
          </div>
          {ramHistory.length > 1 ? (
            <div className="mt-0.5">
              <HardwareSparkline samples={ramHistory} strokeColor="#0ea5e9" />
              <div className="mt-0.5 truncate text-[8.5px] tabular-nums opacity-55">
                {sysmon ? `${sysmon.ramUsedGb.toFixed(1)} / ${sysmon.ramTotalGb.toFixed(0)} GB` : "--"}
              </div>
            </div>
          ) : (
            <div className="mt-1 truncate text-[9px] tabular-nums opacity-55">
              {sysmon
                ? `${sysmon.ramUsedGb.toFixed(1)} / ${sysmon.ramTotalGb.toFixed(0)} GB`
                : "Rilevamento..."}
            </div>
          )}
        </div>

        {/* Disco principale */}
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[9.5px] font-medium opacity-60">
            <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path strokeLinecap="round" d="M3 13h18M7 16h.01" />
            </svg>
            <span className="truncate">
              {primaryDisk ? `Disco ${primaryDisk.drive}` : "Archiviazione"}
            </span>
          </div>
          <div className="mt-0.5 text-[15px] font-extrabold leading-tight tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {primaryDisk ? `${primaryDisk.percent}%` : "--%"}
          </div>
          <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/12">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                primaryDisk ? loadColor(primaryDisk.percent) : "wdi-accent-bg"
              }`}
              style={{ width: `${primaryDisk ? primaryDisk.percent : 0}%` }}
            />
          </div>
          <div className="mt-1.5 truncate text-[9px] tabular-nums opacity-60">
            {primaryDisk
              ? `${primaryDisk.freeGb.toFixed(0)} GB liberi di ${primaryDisk.totalGb.toFixed(0)}`
              : "Nessun volume rilevato"}
          </div>
        </div>

        {/* Rete Down/Up */}
        <button
          type="button"
          onClick={() => onSelectTab?.("network")}
          title="Apri dettagli Rete"
          className="group min-w-0 rounded-lg text-left transition hover:opacity-100 cursor-pointer"
        >
          <div className="flex items-center gap-1 text-[9.5px] font-medium opacity-60 group-hover:opacity-85">
            <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" />
            </svg>
            <span className="truncate">Rete</span>
          </div>
          <div className="mt-0.5 truncate text-[14px] font-extrabold leading-tight tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {network
              ? netConnected
                ? formatSpeed(network.downloadBytesPerSec)
                : "Offline"
              : "--"}
          </div>
          <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/12">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                netConnected ? "bg-emerald-500" : "bg-rose-500"
              }`}
              style={{ width: netConnected ? "100%" : "20%" }}
            />
          </div>
          <div className="mt-1 truncate text-[9px] tabular-nums opacity-60">
            {network
              ? netConnected
                ? `↑ ${formatSpeed(network.uploadBytesPerSec)}`
                : "Non connesso"
              : "Rilevamento..."}
          </div>
        </button>

        {/* Ping / Latenza */}
        <button
          type="button"
          onClick={() => onSelectTab?.("network")}
          title="Apri dettagli connessione e latenza"
          className="group min-w-0 rounded-lg text-left transition hover:opacity-100 cursor-pointer"
        >
          <div className="flex items-center gap-1 text-[9.5px] font-medium opacity-60 group-hover:opacity-85">
            <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2 12h4l3-7 4 14 3-7h6" />
            </svg>
            <span className="truncate">Latenza</span>
          </div>
          <div className="mt-0.5 text-[14px] font-extrabold leading-tight tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {network?.pingMs !== null && network?.pingMs !== undefined
              ? `${network.pingMs} ms`
              : "-- ms"}
          </div>
          <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/12">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                network?.pingMs == null
                  ? "bg-zinc-400/50"
                  : network.pingMs <= 45
                  ? "bg-emerald-500"
                  : network.pingMs <= 110
                  ? "bg-amber-500"
                  : "bg-rose-500"
              }`}
              style={{
                width:
                  network?.pingMs == null
                    ? "0%"
                    : `${Math.max(12, Math.min(100, 100 - network.pingMs / 2))}%`,
              }}
            />
          </div>
          <div className="mt-1 truncate text-[9px] opacity-60">
            {network?.connectionType || "Stato sconosciuto"}
          </div>
        </button>

        {/* Batteria / CA */}
        <button
          type="button"
          onClick={() => onSelectTab?.("battery")}
          title="Apri dettagli Batteria e Luminosità"
          className="group min-w-0 rounded-lg text-left transition hover:opacity-100 cursor-pointer"
        >
          <div className="flex items-center gap-1 text-[9.5px] font-medium opacity-60 group-hover:opacity-85">
            <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <rect x="2" y="7" width="18" height="10" rx="2" />
              <path strokeLinecap="round" d="M22 10.5v3" />
            </svg>
            <span className="truncate">Batteria</span>
          </div>
          <div className="mt-0.5 text-[14px] font-extrabold leading-tight tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {battery ? (battery.hasBattery ? `${battery.percent}%` : "CA") : "--"}
          </div>
          <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/12">
            <div
              className={`h-full rounded-full transition-all duration-500 ${batColor}`}
              style={{ width: `${battery?.hasBattery ? Math.max(4, batPct) : 100}%` }}
            />
          </div>
          <div className="mt-1 truncate text-[9px] opacity-60">
            {!battery
              ? "Rilevamento..."
              : !battery.hasBattery
              ? "Rete elettrica"
              : battery.isCharging
              ? "In carica ⚡"
              : battery.isPluggedIn
              ? "Collegato"
              : "A batteria"}
          </div>
        </button>
      </div>

      {/* Volumi aggiuntivi (se presenti più dischi) — senza card annidata */}
      {showDisk && extraDisks.length > 0 && (
        <div className="mt-2.5 border-t wdi-accent-divider pt-2">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {extraDisks.map((d) => (
              <div key={d.drive} className="min-w-0">
                <div className="flex items-center justify-between gap-1.5 text-[9px] tabular-nums">
                  <span className="truncate font-medium opacity-75">
                    {d.drive} {d.label ? `(${d.label})` : ""}
                  </span>
                  <span className="shrink-0 font-bold opacity-90">
                    {d.freeGb.toFixed(0)} GB liberi
                  </span>
                </div>
                <div className="mt-0.5 h-[2.5px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/12">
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

      {/* Top 3 processi — borderless con hairline superiore */}
      {showProcs && topProcesses.length > 0 && (
        <div className="mt-2.5 border-t wdi-accent-divider pt-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
              Processi principali
            </span>
            <div className="flex items-center rounded-md bg-black/5 p-0.5 text-[8px] font-bold dark:bg-white/10">
              <button
                type="button"
                onClick={() => setProcSort("cpu")}
                className={`rounded px-1.5 py-0.2 transition cursor-pointer ${
                  procSort === "cpu"
                    ? "wdi-accent-solid"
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
                    ? "wdi-accent-solid"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                RAM
              </button>
            </div>
          </div>

          <div className="space-y-0.5">
            {topProcesses.map((proc) => {
              const isConfirming = confirmPid === proc.pid;
              return (
                <div
                  key={proc.pid}
                  className="group flex items-center justify-between gap-2 rounded-lg px-1.5 py-0.5 text-[9.5px] transition wdi-accent-row-hover"
                >
                  <span
                    title={`${proc.name} · PID ${proc.pid} · CPU ${proc.cpuPercent.toFixed(1)}% · RAM ${proc.ramMb >= 1024 ? `${(proc.ramMb / 1024).toFixed(2)} GB` : `${Math.round(proc.ramMb)} MB`}`}
                    className="min-w-0 flex-1 truncate font-medium"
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
                    <div className="flex shrink-0 items-center gap-1">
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
                      className="shrink-0 rounded px-1 py-0.2 text-[8.5px] font-bold text-rose-600 opacity-0 transition hover:bg-rose-500/15 group-hover:opacity-85 hover:!opacity-100 dark:text-rose-400 cursor-pointer"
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
