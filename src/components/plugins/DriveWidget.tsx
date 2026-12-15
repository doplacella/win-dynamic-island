import React from "react";
import { DriveFileItem, DrivePreferences, GoogleWorkspacePayload } from "../../types/plugins";

function fileBadge(type: DriveFileItem["fileType"]): { label: string; color: string } {
  switch (type) {
    case "doc":
      return { label: "DOC", color: "bg-blue-500/20 text-blue-600 dark:text-blue-400" };
    case "sheet":
      return { label: "XLS", color: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400" };
    case "slide":
      return { label: "PPT", color: "bg-amber-500/20 text-amber-600 dark:text-amber-400" };
    case "folder":
      return { label: "DIR", color: "bg-zinc-500/25 text-zinc-600 dark:text-zinc-300" };
    case "pdf":
      return { label: "PDF", color: "bg-rose-500/20 text-rose-600 dark:text-rose-400" };
    default:
      return { label: "FILE", color: "bg-violet-500/20 text-violet-600 dark:text-violet-300" };
  }
}

interface DriveExpandedCardProps {
  google: GoogleWorkspacePayload;
  prefs: DrivePreferences;
  onRefresh: () => void;
  onOpenUrl: (url: string | null) => void;
}

export const DriveExpandedCard: React.FC<DriveExpandedCardProps> = ({
  google,
  prefs,
  onRefresh,
  onOpenUrl,
}) => {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-violet-500/65 bg-gradient-to-br from-white via-white to-violet-50/80 p-3 shadow-sm shadow-violet-500/10
                 dark:border-violet-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-violet-950/55"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
          Google Drive · Recenti
        </span>
        {google.authenticated && (
          <button
            onClick={onRefresh}
            title="Aggiorna file"
            className="rounded-full p-1 opacity-70 transition hover:bg-violet-500/15 hover:opacity-100"
          >
            <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11" />
            </svg>
          </button>
        )}
      </div>

      {!google.authenticated ? (
        <div className="my-3 text-[11px] opacity-70">
          Collega Google per vedere file e modifiche recenti.
        </div>
      ) : google.recentFiles.length === 0 ? (
        <div className="my-3 text-xs opacity-70">
          Nessun file modificato di recente.
        </div>
      ) : (
        <div className="mt-1.5 space-y-1">
          {google.recentFiles.slice(0, prefs.maxItems).map((file) => {
            const badge = fileBadge(file.fileType);
            return (
              <div
                key={file.id}
                onClick={() => onOpenUrl(file.webViewLink)}
                className="flex items-center justify-between gap-2 rounded-xl px-2 py-1 transition hover:bg-violet-500/15 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${badge.color}`}
                  >
                    {badge.label}
                  </span>
                  <span className="truncate text-xs font-medium">
                    {file.name}
                  </span>
                </div>

                <span className="shrink-0 text-[10px] opacity-65">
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
