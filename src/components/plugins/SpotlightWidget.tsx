import { isDriveFileAllowed } from "./DriveWidget";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardStatePayload,
  DrivePreferences,
  DropShelfStatePayload,
  GoogleWorkspacePayload,
  NotesStatePayload,
  RecentFilesStatePayload,
  WhatsAppStatePayload,
} from "../../types/plugins";

interface SpotlightResultItem {
  id: string;
  category: "Appunti" | "Note" | "Mensola" | "File PC" | "Drive" | "Calendar" | "WhatsApp" | "Sistema";
  badgeColor: string;
  title: string;
  subtitle: string;
  onExecute: () => void;
}

interface SpotlightExpandedCardProps {
  clipboard: ClipboardStatePayload;
  notes: NotesStatePayload;
  recentFiles: RecentFilesStatePayload;
  dropShelf?: DropShelfStatePayload;
  google: GoogleWorkspacePayload;
  drivePrefs?: DrivePreferences;
  whatsapp: WhatsAppStatePayload;
  onTriggerClipboard: (id: string, autoPaste: boolean) => void;
  onToggleNoteDone: (id: string) => void;
  onOpenRecentFile: (filePath: string) => void;
  onOpenUrl: (url: string | null) => void;
  onOpenWhatsApp: (messageId: string | null) => void;
  onRunSystemAction: (action: string) => void;
  onToggleMicMute?: () => void;
  onLaunchMeetingPlatform?: (
    platform: "zoom" | "meet" | "teams",
    customUrl?: string | null
  ) => void;
  onCaptureScreenshot: () => void;
  onOpenSettings: (section?: string) => void;
  onCloseSpotlight: () => void;
}

export const SpotlightExpandedCard: React.FC<SpotlightExpandedCardProps> = ({
  clipboard,
  notes,
  recentFiles,
  dropShelf,
  google,
  drivePrefs,
  whatsapp,
  onTriggerClipboard,
  onToggleNoteDone,
  onOpenRecentFile,
  onOpenUrl,
  onOpenWhatsApp,
  onRunSystemAction,
  onToggleMicMute,
  onLaunchMeetingPlatform,
  onCaptureScreenshot,
  onOpenSettings,
  onCloseSpotlight,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(t);
  }, []);

  const results = useMemo<SpotlightResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SpotlightResultItem[] = [];

    // 1. Azioni Rapide / Sistema
    const systemCommands: {
      id: string;
      keywords: string;
      title: string;
      subtitle: string;
      exec: () => void;
    }[] = [
      {
        id: "sys-screenshot",
        keywords: "screenshot cattura schermo foto",
        title: "Cattura Screenshot",
        subtitle: "Avvia lo strumento di cattura Windows",
        exec: () => onCaptureScreenshot(),
      },
      {
        id: "sys-lock",
        keywords: "blocca pc schermo password lock",
        title: "Blocca PC",
        subtitle: "Blocca la sessione Windows",
        exec: () => onRunSystemAction("lock"),
      },
      {
        id: "sys-display-off",
        keywords: "spegni display monitor schermo standby",
        title: "Spegni Display",
        subtitle: "Metti in standby il monitor",
        exec: () => onRunSystemAction("display_off"),
      },
      {
        id: "sys-mic-mute",
        keywords: "microfono muto silenzia mic audio call",
        title: "Silenzia / Riattiva Microfono",
        subtitle: "Attiva o disattiva il microfono di sistema",
        exec: () => {
          onToggleMicMute?.();
          onCloseSpotlight();
        },
      },
      {
        id: "sys-meet",
        keywords: "google meet chiamata call video riunione",
        title: "Avvia riunione Google Meet",
        subtitle: "Apre una nuova stanza su meet.google.com",
        exec: () => {
          onLaunchMeetingPlatform?.("meet", null);
          onCloseSpotlight();
        },
      },
      {
        id: "sys-zoom",
        keywords: "zoom meeting call video riunione",
        title: "Apri Zoom",
        subtitle: "Avvia o porta in primo piano Zoom",
        exec: () => {
          onLaunchMeetingPlatform?.("zoom", null);
          onCloseSpotlight();
        },
      },
      {
        id: "sys-teams",
        keywords: "microsoft teams call video riunione",
        title: "Apri Microsoft Teams",
        subtitle: "Avvia o porta in primo piano Teams",
        exec: () => {
          onLaunchMeetingPlatform?.("teams", null);
          onCloseSpotlight();
        },
      },
      {
        id: "sys-settings",
        keywords: "impostazioni configurazione opzioni settings",
        title: "Apri Impostazioni Dynamic Island",
        subtitle: "Configura barra, widget e scorciatoie",
        exec: () => onOpenSettings("bar"),
      },
      {
        id: "sys-about",
        keywords: "guida manuale aiuto about info versione autore",
        title: "Guida all'utilizzo e Info (About)",
        subtitle: "Manuale funzioni, scorciatoie, versione e autore",
        exec: () => onOpenSettings("about"),
      },
    ];

    for (const cmd of systemCommands) {
      if (
        !q ||
        cmd.title.toLowerCase().includes(q) ||
        cmd.keywords.includes(q)
      ) {
        list.push({
          id: cmd.id,
          category: "Sistema",
          badgeColor: "bg-zinc-500/20 text-zinc-700 dark:text-zinc-300",
          title: cmd.title,
          subtitle: cmd.subtitle,
          onExecute: cmd.exec,
        });
      }
    }

    // 2. Google Calendar
    for (const ev of google.events) {
      if (!q || ev.title.toLowerCase().includes(q) || ev.timeRange.toLowerCase().includes(q)) {
        list.push({
          id: `cal-${ev.id}`,
          category: "Calendar",
          badgeColor: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300",
          title: ev.title,
          subtitle: `${ev.dateIso} · ${ev.timeRange}`,
          onExecute: () => {
            onOpenUrl(ev.meetLink || ev.htmlLink);
            onCloseSpotlight();
          },
        });
      }
    }

    // 3. Notifiche WhatsApp
    for (const msg of whatsapp.items) {
      if (
        !q ||
        msg.sender.toLowerCase().includes(q) ||
        msg.message.toLowerCase().includes(q) ||
        (msg.groupName && msg.groupName.toLowerCase().includes(q))
      ) {
        list.push({
          id: `wa-${msg.id}`,
          category: "WhatsApp",
          badgeColor: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
          title: msg.groupName ? `${msg.sender} (${msg.groupName})` : msg.sender,
          subtitle: msg.message,
          onExecute: () => {
            onOpenWhatsApp(msg.id);
            onCloseSpotlight();
          },
        });
      }
    }

    // 3B. Area di appoggio file (Drop Shelf)
    if (dropShelf) {
      for (const item of dropShelf.items) {
        if (
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.folderName.toLowerCase().includes(q)
        ) {
          list.push({
            id: `ds-${item.id}`,
            category: "Mensola",
            badgeColor: "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300",
            title: item.name,
            subtitle: `Area di appoggio · ${item.sizeLabel}`,
            onExecute: () => {
              onOpenRecentFile(item.filePath);
              onCloseSpotlight();
            },
          });
        }
      }
    }

    // 4. File Recenti Dispositivo
    for (const f of recentFiles.items) {
      if (
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.folderName.toLowerCase().includes(q)
      ) {
        list.push({
          id: `rf-${f.id}`,
          category: "File PC",
          badgeColor: "bg-sky-500/20 text-sky-700 dark:text-sky-300",
          title: f.name,
          subtitle: `${f.folderName} · ${f.modifiedLabel}`,
          onExecute: () => {
            onOpenRecentFile(f.filePath);
            onCloseSpotlight();
          },
        });
      }
    }

    // 5. Google Drive & Drive Condivisi (filtrati per i Drive abilitati)
    for (const df of google.recentFiles) {
      if (drivePrefs && !isDriveFileAllowed(df, drivePrefs)) {
        continue;
      }
      const matchesDrive =
        !q ||
        df.name.toLowerCase().includes(q) ||
        (df.modifiedBy && df.modifiedBy.toLowerCase().includes(q)) ||
        (df.sharedDriveName && df.sharedDriveName.toLowerCase().includes(q));
      if (matchesDrive) {
        const originLabel = df.isSharedDrive
          ? df.sharedDriveName ?? "Drive condiviso"
          : "Google Drive";
        const authorPart = df.modifiedBy ? ` · Mod. da ${df.modifiedBy}` : "";
        list.push({
          id: `gd-${df.id}`,
          category: "Drive",
          badgeColor: "bg-violet-500/20 text-violet-700 dark:text-violet-300",
          title: df.name,
          subtitle: `${originLabel}${authorPart} · ${df.modifiedLabel}`,
          onExecute: () => {
            onOpenUrl(df.webViewLink);
            onCloseSpotlight();
          },
        });
      }
    }

    // 6. Note Rapide / To-Do
    for (const n of notes.items) {
      if (!q || n.text.toLowerCase().includes(q)) {
        list.push({
          id: `note-${n.id}`,
          category: "Note",
          badgeColor: "bg-yellow-500/20 text-yellow-700 dark:text-yellow-300",
          title: n.text,
          subtitle: n.isTodo
            ? n.done
              ? "Attività completata"
              : "Da fare · Clicca per completare"
            : `Promemoria · ${n.timeLabel}`,
          onExecute: () => {
            if (n.isTodo) {
              onToggleNoteDone(n.id);
            }
            onCloseSpotlight();
          },
        });
      }
    }

    // 7. Cronologia Appunti
    for (const clip of clipboard.items) {
      if (!q || clip.text.toLowerCase().includes(q)) {
        list.push({
          id: `clip-${clip.id}`,
          category: "Appunti",
          badgeColor: "bg-orange-500/20 text-orange-700 dark:text-orange-300",
          title: clip.preview,
          subtitle: `Copiato ${clip.timeLabel} · Clicca per incollare`,
          onExecute: () => {
            onTriggerClipboard(clip.id, true);
          },
        });
      }
    }

    return list.slice(0, q ? 12 : 7);
  }, [
    query,
    clipboard.items,
    notes.items,
    recentFiles.items,
    dropShelf,
    google.recentFiles,
    drivePrefs,
    google.events,
    whatsapp.items,
    onTriggerClipboard,
    onToggleNoteDone,
    onOpenRecentFile,
    onOpenUrl,
    onOpenWhatsApp,
    onRunSystemAction,
    onToggleMicMute,
    onLaunchMeetingPlatform,
    onCaptureScreenshot,
    onOpenSettings,
    onCloseSpotlight,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length > 0 ? (prev + 1) % results.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === "Enter" && results[selectedIndex]) {
      e.preventDefault();
      results[selectedIndex].onExecute();
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (query) {
        setQuery("");
      } else {
        onCloseSpotlight();
      }
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col rounded-2xl bg-zinc-500/[0.06] p-2.5 dark:bg-white/[0.05]"
    >
      {/* Barra di ricerca stile Spotlight */}
      <div className="flex items-center gap-2 rounded-xl border border-black/10 bg-white/85 px-2.5 py-1.5 shadow-2xs dark:border-white/15 dark:bg-zinc-900/90">
        <svg
          className="h-4 w-4 shrink-0 text-sky-500"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          viewBox="0 0 24 24"
        >
          <circle cx="11" cy="11" r="7" />
          <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Cerca in Appunti, Note, File, Drive, Calendar, WhatsApp..."
          className="w-full bg-transparent text-xs font-medium outline-none placeholder:opacity-55"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="rounded px-1 text-[10px] opacity-60 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      {/* Risultati unificati */}
      {results.length === 0 ? (
        <div className="my-2.5 text-center text-[10.5px] opacity-65">
          Nessun risultato trovato per "{query}".
        </div>
      ) : (
        <div className="mt-1.5 max-h-[195px] space-y-1 overflow-y-auto pr-0.5">
          {results.map((item, idx) => {
            const active = idx === selectedIndex;
            return (
              <div
                key={item.id}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={item.onExecute}
                className={`flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition cursor-pointer ${
                  active
                    ? "bg-sky-500/15 ring-1 ring-sky-500/40"
                    : "bg-white/55 hover:bg-black/5 dark:bg-white/[0.03] dark:hover:bg-white/10"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.2 text-[8px] font-bold uppercase ${item.badgeColor}`}
                  >
                    {item.category}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10.5px] font-semibold leading-tight">
                      {item.title}
                    </div>
                    <div className="truncate text-[9px] opacity-60">
                      {item.subtitle}
                    </div>
                  </div>
                </div>

                {active && (
                  <kbd className="shrink-0 rounded bg-black/10 px-1.5 py-0.5 font-mono text-[8.5px] font-bold opacity-75 dark:bg-white/15">
                    Invio
                  </kbd>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
