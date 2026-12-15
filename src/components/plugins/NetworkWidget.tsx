import React from "react";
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

interface NetworkExpandedCardProps {
  network: NetworkPayload | null;
  prefs: NetworkPreferences;
  onResetSession: () => void;
}

export const NetworkExpandedCard: React.FC<NetworkExpandedCardProps> = ({
  network,
  prefs,
  onResetSession,
}) => {
  const connected = network?.isConnected ?? false;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-blue-500/65 bg-gradient-to-br from-white via-white to-blue-50/80 p-2.5 shadow-sm shadow-blue-500/10
                 dark:border-blue-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-blue-950/55"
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

      {/* Velocità Download & Upload */}
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.06] px-2.5 py-1.5">
          <div className="flex items-center gap-1 text-[9px] font-semibold opacity-70">
            <span className="text-emerald-500 font-bold">↓</span>
            <span>Download</span>
          </div>
          <div className="mt-0.5 text-xs font-bold tabular-nums">
            {network ? formatSpeed(network.downloadBytesPerSec) : "0 B/s"}
          </div>
        </div>

        <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.06] px-2.5 py-1.5">
          <div className="flex items-center gap-1 text-[9px] font-semibold opacity-70">
            <span className="text-sky-500 font-bold">↑</span>
            <span>Upload</span>
          </div>
          <div className="mt-0.5 text-xs font-bold tabular-nums">
            {network ? formatSpeed(network.uploadBytesPerSec) : "0 B/s"}
          </div>
        </div>
      </div>

      {/* Nome scheda di rete */}
      <div className="mt-1.5 truncate text-[9.5px] opacity-70">
        {network ? network.adapterName : "Rilevamento interfaccia..."}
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
