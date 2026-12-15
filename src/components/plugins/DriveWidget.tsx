import React from "react";
import { DriveFileItem, GoogleWorkspacePayload } from "../../types/plugins";

function fileBadge(type: DriveFileItem["fileType"]): { label: string; color: string } {
  switch (type) {
    case "doc":
      return { label: "DOC", color: "bg-blue-500/15 text-blue-500" };
    case "sheet":
      return { label: "XLS", color: "bg-emerald-500/15 text-emerald-500" };
    case "slide":
      return { label: "PPT", color: "bg-amber-500/15 text-amber-500" };
    case "folder":
      return { label: "DIR", color: "bg-zinc-500/20 text-zinc-400" };
    case "pdf":
      return { label: "PDF", color: "bg-rose-500/15 text-rose-500" };
    default:
      return { label: "FILE", color: "bg-purple-500/15 text-purple-400" };
  }
}

interface DriveExpandedCardProps {
  google: GoogleWorkspacePayload;
  onRefresh: () => void;
  onOpenUrl: (url: string | null) => void;
}

export const DriveExpandedCard: React.FC<DriveExpandedCardProps> = ({
  google,
  onRefresh,
  onOpenUrl,
}) => {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border border-black/5 bg-black/[0.03] p-3 dark:border-white/10 dark:bg-white/[0.04]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider opacity-55">
          Google Drive · Recenti
        </span>
        {google.authenticated && (
          <button
            onClick={onRefresh}
            title="Aggiorna file"
            className="rounded-full p-1 opacity-60 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
          >
            <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11" />
            </svg>
          </button>
        )}
      </div>

      {!google.authenticated ? (
        <div className="my-3 text-xs opacity-60">
          In attesa dell'autenticazione Google per monitorare file e cartelle.
        </div>
      ) : google.recentFiles.length === 0 ? (
        <div className="my-3 text-xs opacity-60">
          Nessun file modificato di recente.
        </div>
      ) : (
        <div className="mt-2 space-y-1">
          {google.recentFiles.slice(0, 3).map((file) => {
            const badge = fileBadge(file.fileType);
            return (
              <div
                key={file.id}
                onClick={() => onOpenUrl(file.webViewLink)}
                className="flex items-center justify-between gap-2 rounded-xl px-2 py-1 transition hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${badge.color}`}
                  >
                    {badge.label}
                  </span>
                  <span className="truncate text-xs font-medium">
                    {file.name}
                  </span>
                </div>

                <span className="shrink-0 text-[10px] opacity-55">
                  {file.modifiedLabel}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
