import React, { useId } from "react";
import { NetworkPayload, NetworkPreferences } from "../../types/plugins";

export function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec < 1024) {
    return `${bytesPerSec} B/s`;
  }
  const kb = bytesPerSec / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(kb < 10 ? 1 : 0)} KB/s`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${mb.toFixed(mb < 10 ? 1 : 0)} MB/s`;
  }
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB/s`;
}

export function formatBytesTotal(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) {
    return `${mb.toFixed(1)} MB`;
  }
  return `${(mb / 1024).toFixed(2)} GB`;
}

const MiniSparkline: React.FC<{
  samples: number[];
  strokeColor: string;
  fillColor: string;
}> = ({ samples, strokeColor, fillColor }) => {
  const uid = useId().replace(/:/g, "");
  const w = 110;
  const h = 24;
  const maxVal = Math.max(1024, ...samples);
  const pts = samples.map((val, idx) => {
    const x = samples.length > 1 ? (idx / (samples.length - 1)) * w : w;
    const ratio = Math.min(1, Math.max(0, val / maxVal));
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
        <linearGradient id={`netGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillColor} stopOpacity="0.35" />
          <stop offset="100%" stopColor={fillColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#netGrad-${uid})`} />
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

interface NetworkExpandedCardProps {
  network: NetworkPayload | null;
  dlHistory?: number[];
  ulHistory?: number[];
  prefs: NetworkPreferences;
  onResetSession: () => void;
}

export const NetworkExpandedCard: React.FC<NetworkExpandedCardProps> = ({
  network,
  dlHistory = [],
  ulHistory = [],
  prefs,
  onResetSession,
}) => {
  const connected = network?.isConnected ?? false;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl bg-blue-500/[0.06] p-2.5 dark:bg-blue-400/[0.08]"
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-300">
            Rete Live
          </span>
          <span
            className={`rounded px-1.5 py-0.2 text-[8.5px] font-bold ${
              connected
                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/20 text-rose-600 dark:text-rose-300"
            }`}
          >
            {network ? network.connectionType : "..."}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[9.5px] font-bold tabular-nums">
          {network?.pingMs !== null && network?.pingMs !== undefined ? (
            <span
              className={
                network.pingMs <= 45
                  ? "text-emerald-600 dark:text-emerald-300"
                  : network.pingMs <= 110
                  ? "text-amber-600 dark:text-amber-300"
                  : "text-rose-500"
              }
            >
              {network.pingMs} ms
            </span>
          ) : (
            <span className="opacity-50">-- ms</span>
          )}
        </div>
      </div>

      {/* Velocità Download & Upload con Sparkline Live */}
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.06] px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9px] font-semibold opacity-75">
            <span className="flex items-center gap-1">
              <span className="text-emerald-500 font-bold">↓</span>
              <span>Download</span>
            </span>
          </div>
          <div className="mt-0.5 text-xs font-bold tabular-nums">
            {network ? formatSpeed(network.downloadBytesPerSec) : "0 B/s"}
          </div>
          {dlHistory.length > 1 && (
            <MiniSparkline
              samples={dlHistory}
              strokeColor="#10b981"
              fillColor="#10b981"
            />
          )}
        </div>

        <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.06] px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9px] font-semibold opacity-75">
            <span className="flex items-center gap-1">
              <span className="text-sky-500 font-bold">↑</span>
              <span>Upload</span>
            </span>
          </div>
          <div className="mt-0.5 text-xs font-bold tabular-nums">
            {network ? formatSpeed(network.uploadBytesPerSec) : "0 B/s"}
          </div>
          {ulHistory.length > 1 && (
            <MiniSparkline
              samples={ulHistory}
              strokeColor="#0ea5e9"
              fillColor="#0ea5e9"
            />
          )}
        </div>
      </div>

      {/* Nome scheda di rete e IP locale */}
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[9px] opacity-75">
        <span className="truncate">
          {network ? network.adapterName : "Rilevamento interfaccia..."}
        </span>
        {network?.localIp && (
          <span className="shrink-0 rounded bg-black/5 px-1.5 py-0.2 font-mono font-semibold dark:bg-white/10">
            {network.localIp}
          </span>
        )}
      </div>

      {/* Totali sessione */}
      {prefs.showSessionTotals && network && (
        <div className="mt-1 flex items-center justify-between border-t border-blue-500/20 pt-1 text-[9px] tabular-nums opacity-75">
          <span>
            Sessione: ↓{formatBytesTotal(network.sessionDownloadBytes)} · ↑
            {formatBytesTotal(network.sessionUploadBytes)}
          </span>
          <button
            type="button"
            onClick={onResetSession}
            title="Azzera contatore sessione"
            className="font-semibold text-blue-600 hover:underline dark:text-blue-300 cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}
    </div>
  );
};
