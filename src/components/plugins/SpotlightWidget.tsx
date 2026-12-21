import { isDriveFileAllowed } from "./DriveWidget";
import {
  detectSensitiveClipboardText,
  getSensitiveBadgeLabel,
  maskSensitivePreview,
} from "../../utils/clipboardCore";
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
  category:
    | "Calc"
    | "Appunti"
    | "Note"
    | "Mensola"
    | "File PC"
    | "Drive"
    | "Calendar"
    | "WhatsApp"
    | "Sistema";
  badgeColor: string;
  title: string;
  subtitle: string;
  onExecute: () => void;
}

// Valutatore aritmetico ricorsivo sicuro (+, -, *, /, %, ^, parentesi) senza eval/Function
function safeEvaluateMath(expr: string): number | null {
  const cleaned = expr.replace(/,/g, ".").replace(/x/gi, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  if (!cleaned || !/^[0-9.+\-*/()%^]+$/.test(cleaned)) return null;
  if (!/[0-9]/.test(cleaned)) return null;

  let pos = 0;

  const parseNumber = (): number | null => {
    const start = pos;
    let seenDot = false;
    while (pos < cleaned.length) {
      const ch = cleaned[pos];
      if (ch >= "0" && ch <= "9") {
        pos += 1;
      } else if (ch === "." && !seenDot) {
        seenDot = true;
        pos += 1;
      } else {
        break;
      }
    }
    if (pos === start || cleaned.slice(start, pos) === ".") return null;
    const val = Number(cleaned.slice(start, pos));
    return Number.isFinite(val) ? val : null;
  };

  const parseFactor = (): number | null => {
    if (cleaned[pos] === "+") {
      pos += 1;
      return parseFactor();
    }
    if (cleaned[pos] === "-") {
      pos += 1;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (cleaned[pos] === "(") {
      pos += 1;
      const val = parseExpr();
      if (val === null || cleaned[pos] !== ")") return null;
      pos += 1;
      return val;
    }
    return parseNumber();
  };

  const parsePower = (): number | null => {
    let base = parseFactor();
    if (base === null) return null;
    if (cleaned[pos] === "^") {
      pos += 1;
      const exp = parsePower();
      if (exp === null) return null;
      base = Math.pow(base, exp);
      if (!Number.isFinite(base)) return null;
    }
    return base;
  };

  const parseTerm = (): number | null => {
    let left = parsePower();
    if (left === null) return null;
    while (pos < cleaned.length) {
      const op = cleaned[pos];
      if (op !== "*" && op !== "/" && op !== "%") break;
      pos += 1;
      const right = parsePower();
      if (right === null) return null;
      if (op === "*") left *= right;
      else if (op === "/") {
        if (right === 0) return null;
        left /= right;
      } else {
        if (right === 0) return null;
        left %= right;
      }
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < cleaned.length) {
      const op = cleaned[pos];
      if (op !== "+" && op !== "-") break;
      pos += 1;
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const result = parseExpr();
  if (result === null || pos !== cleaned.length) return null;
  return result;
}

function tryEvaluateCalcOrUnit(raw: string): { valueText: string; detail: string } | null {
  const input = raw.trim();
  if (!input) return null;

  const unitMatch = input.match(
    /^([+-]?\d+(?:[.,]\d+)?)\s*°?\s*(km|mi|m|ft|cm|in|kg|lb|g|oz|l|gal|c|f|gb|mb)\s+(?:in|to|->|a)\s+°?\s*(km|mi|m|ft|cm|in|kg|lb|g|oz|l|gal|c|f|gb|mb)$/i
  );
  if (unitMatch) {
    const val = Number(unitMatch[1].replace(",", "."));
    const from = unitMatch[2].toLowerCase();
    const to = unitMatch[3].toLowerCase();
    if (!Number.isFinite(val)) return null;

    const pairs: Record<string, (v: number) => number> = {
      "km->mi": (v) => v * 0.621371,
      "mi->km": (v) => v / 0.621371,
      "m->ft": (v) => v * 3.28084,
      "ft->m": (v) => v / 3.28084,
      "cm->in": (v) => v / 2.54,
      "in->cm": (v) => v * 2.54,
      "kg->lb": (v) => v * 2.20462,
      "lb->kg": (v) => v / 2.20462,
      "g->oz": (v) => v / 28.3495,
      "oz->g": (v) => v * 28.3495,
      "l->gal": (v) => v * 0.264172,
      "gal->l": (v) => v / 0.264172,
      "c->f": (v) => (v * 9) / 5 + 32,
      "f->c": (v) => ((v - 32) * 5) / 9,
      "gb->mb": (v) => v * 1024,
      "mb->gb": (v) => v / 1024,
    };

    const fn = pairs[`${from}->${to}`];
    if (fn) {
      const res = fn(val);
      const formatted = Math.abs(res) >= 100 ? res.toFixed(1) : res.toFixed(2).replace(/\.?0+$/, "");
      return {
        valueText: `${formatted} ${to.toUpperCase()}`,
        detail: `${val} ${from.toUpperCase()} = ${formatted} ${to.toUpperCase()} · Invio per copiare`,
      };
    }
  }

  if (/[+\-*/%^()]/.test(input)) {
    const num = safeEvaluateMath(input);
    if (num !== null) {
      const formatted = Number.isInteger(num)
        ? String(num)
        : num.toFixed(4).replace(/\.?0+$/, "");
      return {
        valueText: formatted,
        detail: `${input} = ${formatted} · Invio per copiare`,
      };
    }
  }
  return null;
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
  onOcrPickImage?: () => void;
  onOpenSettings: (section?: string) => void;
  onCloseSpotlight: () => void;
}

type SpotlightScope = "all" | "note" | "appunti" | "file" | "cal" | "calc";

function parseSpotlightPrefix(raw: string): { scope: SpotlightScope; term: string } {
  const match = raw.match(/^\s*(note|appunti|file|cal|calc)\s*:\s*(.*)$/i);
  if (!match) return { scope: "all", term: raw.trim() };
  return {
    scope: match[1].toLowerCase() as SpotlightScope,
    term: match[2].trim(),
  };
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
  onOcrPickImage,
  onOpenSettings,
  onCloseSpotlight,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copiedCalc, setCopiedCalc] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(t);
  }, []);

  const parsed = useMemo(() => parseSpotlightPrefix(query), [query]);

  const results = useMemo<SpotlightResultItem[]>(() => {
    const { scope, term } = parsed;
    const q = term.toLowerCase();
    const list: SpotlightResultItem[] = [];

    if (scope === "all" || scope === "calc") {
      const calcRes = tryEvaluateCalcOrUnit(term);
      if (calcRes) {
        list.push({
          id: "calc-result",
          category: "Calc",
          badgeColor: "bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300",
          title: calcRes.valueText,
          subtitle: copiedCalc === calcRes.valueText ? "Copiato negli appunti!" : calcRes.detail,
          onExecute: () => {
            navigator.clipboard?.writeText(calcRes.valueText).catch(() => {});
            setCopiedCalc(calcRes.valueText);
            window.setTimeout(() => setCopiedCalc(null), 1500);
          },
        });
      }
      if (scope === "calc") {
        return list;
      }
    }

    if (scope === "all") {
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
        ...(onOcrPickImage
          ? [
              {
                id: "sys-ocr",
                keywords: "ocr testo estrai immagine screenshot leggi",
                title: "Estrai testo da immagine (OCR offline)",
                subtitle: "Windows.Media.Ocr · copia il testo negli appunti",
                exec: () => {
                  onOcrPickImage();
                  onCloseSpotlight();
                },
              },
            ]
          : []),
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
        if (!q || cmd.title.toLowerCase().includes(q) || cmd.keywords.includes(q)) {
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
    }

    if (scope === "all" || scope === "cal") {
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
    }

    if (scope === "all") {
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
    }

    if ((scope === "all" || scope === "file") && dropShelf) {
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

    if (scope === "all" || scope === "file") {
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
    }

    if (scope === "all" || scope === "note") {
      for (const n of notes.items) {
        if (!q || n.text.toLowerCase().includes(q) || (n.tag && n.tag.toLowerCase().includes(q))) {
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
    }

    if (scope === "all" || scope === "appunti") {
      for (const clip of clipboard.items) {
        const isImg = clip.itemType === "image";
        const sensKind = isImg ? null : detectSensitiveClipboardText(clip.text);
        const sensLabel = getSensitiveBadgeLabel(sensKind);
        const haystack = isImg
          ? `immagine img ${clip.preview}`
          : sensKind
          ? `${sensLabel} ${sensKind} sensibile`
          : clip.text;
        if (!q || haystack.toLowerCase().includes(q)) {
          const safeTitle = sensKind
            ? maskSensitivePreview(clip.text, sensKind)
            : clip.preview;
          list.push({
            id: `clip-${clip.id}`,
            category: "Appunti",
            badgeColor: sensKind
              ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
              : "bg-orange-500/20 text-orange-700 dark:text-orange-300",
            title: safeTitle,
            subtitle: `${
              isImg
                ? "Immagine copiata"
                : sensKind
                ? `${sensLabel} protetto · Copiato`
                : "Copiato"
            } ${clip.timeLabel} · Clicca per incollare`,
            onExecute: () => {
              onTriggerClipboard(clip.id, true);
            },
          });
        }
      }
    }

    return list.slice(0, q || scope !== "all" ? 12 : 7);
  }, [
    parsed,
    copiedCalc,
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
    onOcrPickImage,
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
      className="flex flex-col rounded-2xl bg-zinc-500/6 p-2.5 dark:bg-white/5"
    >
      <div className="flex items-center gap-2 rounded-xl border border-black/10 bg-white/85 px-2.5 py-1.5 shadow-2xs dark:border-white/15 dark:bg-zinc-900/90">
        <svg
          className="wdi-accent-icon h-4 w-4 shrink-0"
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
          placeholder="Cerca oppure usa note:, appunti:, file:, cal:, calc:..."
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

      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        {(["note:", "appunti:", "file:", "cal:", "calc:"] as const).map((pfx) => (
          <button
            key={pfx}
            type="button"
            onClick={() => {
              setQuery(pfx + " ");
              inputRef.current?.focus();
            }}
            className={`rounded-md px-1.5 py-0.2 font-mono text-[8.5px] font-bold transition cursor-pointer ${
              parsed.scope === pfx.slice(0, -1)
                ? "wdi-accent-solid"
                : "bg-black/6 opacity-75 hover:opacity-100 dark:bg-white/10"
            }`}
          >
            {pfx}
          </button>
        ))}
        <span className="ml-auto text-[8px] opacity-60">
          es. 10 km in mi · 18*4+5
        </span>
      </div>

      {results.length === 0 ? (
        <div className="my-2.5 text-center text-[10.5px] opacity-65">
          {parsed.scope === "calc"
            ? "Scrivi un calcolo (es. (12+8)*3) o conversione (es. 25 c in f)."
            : `Nessun risultato trovato per "${query}".`}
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
                    ? "wdi-accent-soft wdi-accent-ring"
                    : "bg-white/55 hover:bg-black/5 dark:bg-white/3 dark:hover:bg-white/10"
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
                    <div className="truncate text-[9px] opacity-70">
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
