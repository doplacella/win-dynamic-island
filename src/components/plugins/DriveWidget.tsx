import React, { useState } from "react";
import {
  DriveFileItem,
  DrivePreferences,
  GoogleWorkspacePayload,
  RecentFilesPreferences,
  RecentFilesStatePayload,
  RecentLocalFileItem,
} from "../../types/plugins";

export function isDriveFileAllowed(
  file: DriveFileItem,
  prefs: DrivePreferences
): boolean {
  if (!file.isSharedDrive) {
    return true;
  }
  if (!prefs.includeSharedDrives) {
    return false;
  }
  if (prefs.enabledSharedDriveIds === null || prefs.enabledSharedDriveIds === undefined) {
    return true;
  }
  if (!file.sharedDriveId) {
    return false;
  }
  return prefs.enabledSharedDriveIds.includes(file.sharedDriveId);
}

function driveFileBadge(type: DriveFileItem["fileType"]): {
  label: string;
  color: string;
} {
  switch (type) {
    case "doc":
      return {
        label: "DOC",
        color: "bg-blue-500/20 text-blue-600 dark:text-blue-400",
      };
    case "sheet":
      return {
        label: "XLS",
        color: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400",
      };
    case "slide":
      return {
        label: "PPT",
        color: "bg-amber-500/20 text-amber-600 dark:text-amber-400",
      };
    case "folder":
      return {
        label: "DIR",
        color: "bg-zinc-500/25 text-zinc-600 dark:text-zinc-300",
      };
    case "pdf":
      return {
        label: "PDF",
        color: "bg-rose-500/20 text-rose-600 dark:text-rose-400",
      };
    default:
      return {
        label: "FILE",
        color: "bg-violet-500/20 text-violet-600 dark:text-violet-300",
      };
  }
}

function localFileBadge(item: RecentLocalFileItem): {
  label: string;
  color: string;
} {
  const shortExt = item.extension.slice(0, 4) || "FILE";
  switch (item.fileType) {
    case "doc":
      return {
        label: shortExt,
        color: "bg-sky-500/20 text-sky-700 dark:text-sky-300",
      };
    case "sheet":
      return {
        label: shortExt,
        color: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
      };
    case "slide":
      return {
        label: shortExt,
        color: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
      };
    case "pdf":
      return {
        label: "PDF",
        color: "bg-rose-500/20 text-rose-600 dark:text-rose-300",
      };
    case "image":
      return {
        label: shortExt,
        color: "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300",
      };
    case "video":
    case "audio":
      return {
        label: shortExt,
        color: "bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300",
      };
    case "archive":
      return {
        label: shortExt,
        color: "bg-orange-500/20 text-orange-700 dark:text-orange-300",
      };
    case "code":
      return {
        label: shortExt,
        color: "bg-teal-500/20 text-teal-700 dark:text-teal-300",
      };
    default:
      return {
        label: shortExt,
        color: "bg-zinc-500/20 text-zinc-700 dark:text-zinc-300",
      };
  }
}

interface DriveExpandedCardProps {
  recentFiles: RecentFilesStatePayload;
  recentPrefs: RecentFilesPreferences;
  isRefreshingRecent?: boolean;
  onRefreshRecent: () => void;
  onOpenRecentFile: (filePath: string) => void;
  onOpenRecentLocation: (filePath: string) => void;
  onAddToShelf?: (filePath: string) => void;
  google: GoogleWorkspacePayload;
  drivePrefs: DrivePreferences;
  isSyncingGoogle?: boolean;
  onConnectGoogle: () => void;
  onRefreshGoogle: () => void;
  onOpenUrl: (url: string | null) => void;
  onOpenDriveSettings: () => void;
}

export const DriveExpandedCard: React.FC<DriveExpandedCardProps> = ({
  recentFiles,
  recentPrefs,
  isRefreshingRecent = false,
  onRefreshRecent,
  onOpenRecentFile,
  onOpenRecentLocation,
  onAddToShelf,
  google,
  drivePrefs,
  isSyncingGoogle = false,
  onConnectGoogle,
  onRefreshGoogle,
  onOpenUrl,
  onOpenDriveSettings,
}) => {
  const [searchFilter, setSearchFilter] = useState("");
  const q = searchFilter.trim().toLowerCase();
  const visibleLocalFiles = recentFiles.items
    .filter(
      (f) =>
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.folderName.toLowerCase().includes(q)
    )
    .slice(0, recentPrefs.maxItems);
  const filteredDriveSource = google.recentFiles.filter(
    (f) =>
      isDriveFileAllowed(f, drivePrefs) &&
      (!q ||
        f.name.toLowerCase().includes(q) ||
        (f.modifiedBy && f.modifiedBy.toLowerCase().includes(q)) ||
        (f.sharedDriveName && f.sharedDriveName.toLowerCase().includes(q)))
  );
  const visibleDriveFiles = filteredDriveSource.slice(0, drivePrefs.maxItems);

  const selectedSharedDrives =
    !drivePrefs.includeSharedDrives
      ? []
      : drivePrefs.enabledSharedDriveIds === null
      ? google.sharedDrives
      : google.sharedDrives.filter((d) =>
          drivePrefs.enabledSharedDriveIds?.includes(d.id)
        );

  const hasAnySharedEnabled =
    drivePrefs.includeSharedDrives &&
    (drivePrefs.enabledSharedDriveIds === null
      ? google.sharedDrivesCount > 0 ||
        visibleDriveFiles.some((f) => f.isSharedDrive)
      : selectedSharedDrives.length > 0 ||
        visibleDriveFiles.some((f) => f.isSharedDrive));

  const sharedHeaderTag =
    selectedSharedDrives.length === 1
      ? selectedSharedDrives[0].name
      : "+ Condivisi";

  return (
    <div onClick={(e) => e.stopPropagation()} className="space-y-2">
      <div className="relative">
        <svg
          className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 opacity-60"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <circle cx="11" cy="11" r="7" />
          <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
        </svg>
        <input
          type="text"
          value={searchFilter}
          onChange={(e) => setSearchFilter(e.target.value)}
          placeholder="Filtra file locali e Google Drive..."
          className="w-full rounded-xl border border-black/10 bg-white/75 py-1 pl-7 pr-6 text-[10px] font-medium outline-none transition wdi-accent-border-focus/60 dark:border-white/10 dark:bg-white/[0.06]"
        />
        {searchFilter && (
          <button
            type="button"
            onClick={() => setSearchFilter("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold opacity-60 hover:opacity-100 cursor-pointer"
          >
            ×
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 items-stretch gap-2.5">
      {/* SEZIONE DI SINISTRA: File recenti aperti sul dispositivo */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl wdi-accent-card border p-2.5">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <svg
                role="img"
                aria-label="File locali recenti"
                className="wdi-accent-icon h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <title>File recenti sul dispositivo</title>
                <rect x="3" y="4" width="18" height="12" rx="2" />
                <path strokeLinecap="round" d="M2 20h20" />
              </svg>
              <span className="rounded wdi-accent-chip px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums">
                {visibleLocalFiles.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onRefreshRecent}
              title="Aggiorna file recenti del dispositivo"
              className="rounded-full p-0.5 opacity-75 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
            >
              <svg
                className={`h-3 w-3 ${
                  isRefreshingRecent ? "animate-spin wdi-accent-icon" : ""
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
                />
              </svg>
            </button>
          </div>

          {visibleLocalFiles.length === 0 ? (
            <div className="my-2 rounded-xl border border-dashed wdi-accent-border px-2 py-3 text-center text-[10px] opacity-70">
              Nessun file recente rilevato sul PC.
            </div>
          ) : (
            <div className="max-h-[164px] space-y-1 overflow-y-auto pr-0.5">
              {visibleLocalFiles.map((file) => {
                const badge = localFileBadge(file);
                return (
                  <div
                    key={file.id}
                    onClick={() => onOpenRecentFile(file.filePath)}
                    title={`${file.filePath}\nClicca per aprire`}
                    className="group flex items-center justify-between gap-1.5 rounded-lg bg-white/60 px-1.5 py-1 transition wdi-accent-row-hover dark:bg-white/[0.04] cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`shrink-0 rounded px-1 py-0.2 text-[7.5px] font-bold ${badge.color}`}
                      >
                        {badge.label}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[10.5px] font-medium leading-tight wdi-group-hover-accent-text">
                          {file.name}
                        </div>
                        <div className="truncate text-[8.5px] opacity-70">
                          {file.folderName}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[8.5px] tabular-nums opacity-60">
                        {file.modifiedLabel}
                      </span>
                      {onAddToShelf && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToShelf(file.filePath);
                          }}
                          title="Aggiungi alla mensola Appunti & Area di Appoggio"
                          className="rounded px-1 py-0.2 text-[8px] font-bold wdi-accent-text wdi-accent-soft-hover opacity-0 transition group-hover:opacity-90 hover:!opacity-100 cursor-pointer"
                        >
                          +
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenRecentLocation(file.filePath);
                        }}
                        title="Apri cartella contenitore"
                        className="rounded p-0.5 opacity-0 transition hover:bg-black/10 group-hover:opacity-80 hover:!opacity-100 dark:hover:bg-white/15 cursor-pointer"
                      >
                        <svg
                          className="h-2.5 w-2.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* SEZIONE DI DESTRA: File recenti Google Drive & Drive Condivisi */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl wdi-accent-card border p-2.5">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <svg
                role="img"
                aria-label="Google Drive"
                className="wdi-accent-icon h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <title>Google Drive &amp; Drive condivisi</title>
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7 18a4.5 4.5 0 0 1-.9-8.91A5.5 5.5 0 0 1 17 7.5a4 4 0 0 1 .5 7.97H7z"
                />
              </svg>
              {google.authenticated && (
                <span className="rounded wdi-accent-chip px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums">
                  {visibleDriveFiles.length}
                </span>
              )}
              {google.authenticated && hasAnySharedEnabled && (
                <span
                  title="Drive condivisi attivi"
                  className="truncate max-w-[92px] rounded wdi-accent-chip px-1.5 py-0.2 text-[8px] font-semibold"
                >
                  {sharedHeaderTag}
                </span>
              )}
            </div>

            {google.authenticated ? (
              <button
                type="button"
                onClick={onRefreshGoogle}
                title="Aggiorna file Google Drive e Drive condivisi"
                className="rounded-full p-0.5 opacity-75 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
              >
                <svg
                  className={`h-3 w-3 ${
                    isSyncingGoogle ? "animate-spin wdi-accent-icon" : ""
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
                  />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenDriveSettings}
                title="Configura Google Drive nelle impostazioni"
                className="wdi-accent-text text-[8.5px] font-semibold opacity-80 hover:opacity-100 cursor-pointer"
              >
                Configura
              </button>
            )}
          </div>

          {!google.authenticated ? (
            <div className="my-2 flex flex-col items-start gap-1.5 rounded-xl border border-dashed wdi-accent-border p-2.5">
              <div className="text-[10px] opacity-75">
                Collega Google per visualizzare i file Drive e i Drive condivisi.
              </div>
              <button
                type="button"
                onClick={
                  google.hasClientCredentials
                    ? onConnectGoogle
                    : onOpenDriveSettings
                }
                disabled={google.authInProgress}
                className="rounded-lg wdi-accent-solid px-2 py-0.5 text-[9.5px] font-semibold shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                {google.authInProgress
                  ? "Browser..."
                  : google.hasClientCredentials
                  ? "Connetti Google"
                  : "Apri Impostazioni"}
              </button>
            </div>
          ) : visibleDriveFiles.length === 0 ? (
            <div className="my-2 rounded-xl border border-dashed wdi-accent-border px-2 py-3 text-center text-[10px] opacity-75">
              {google.driveError || "Nessun file recente sui Drive selezionati."}
            </div>
          ) : (
            <div className="max-h-[164px] space-y-1 overflow-y-auto pr-0.5">
              {visibleDriveFiles.map((file) => {
                const badge = driveFileBadge(file.fileType);
                const sharedLabel = file.isSharedDrive
                  ? file.sharedDriveName ?? "Drive condiviso"
                  : null;
                const authorLabel = file.modifiedBy
                  ? `Mod. da ${file.modifiedBy}`
                  : null;
                const tooltipParts = [
                  file.name,
                  sharedLabel ? `Drive condiviso: ${sharedLabel}` : "Il mio Drive",
                  authorLabel ? `Ultima modifica: ${file.modifiedBy}` : null,
                  `Aggiornato: ${file.modifiedLabel}`,
                ].filter(Boolean);

                return (
                  <div
                    key={file.id}
                    onClick={() => onOpenUrl(file.webViewLink)}
                    title={tooltipParts.join("\n")}
                    className="group flex items-center justify-between gap-1.5 rounded-lg bg-white/60 px-1.5 py-1 transition wdi-accent-row-hover dark:bg-white/[0.04] cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span
                        className={`shrink-0 rounded px-1 py-0.2 text-[7.5px] font-bold ${badge.color}`}
                      >
                        {badge.label}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[10.5px] font-medium leading-tight wdi-group-hover-accent-text">
                          {file.name}
                        </div>
                        <div className="flex items-center gap-1 truncate text-[8.5px] opacity-65">
                          {sharedLabel && (
                            <span className="shrink-0 rounded wdi-accent-chip px-1 text-[7.5px] font-bold">
                              {sharedLabel}
                            </span>
                          )}
                          <span className="truncate">
                            {authorLabel ?? "Il mio Drive"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="shrink-0 text-[8.5px] tabular-nums opacity-60">
                      {file.modifiedLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
