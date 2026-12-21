import React, { useEffect, useMemo, useRef, useState } from "react";
import { beginPointerNativeDrag } from "../../utils/nativeDrag";
import { isArchiveFilePath } from "../../hooks/useFileTools";
import {
  BatchRenameOptions,
  FileToolId,
  FileToolProgressPayload,
  FileToolResult,
  FileToolsPreferences,
  FileToolsPreset,
} from "../../types/plugins";
import { GlassSlider } from "../ui/GlassSlider";

function baseName(filePath: string): string {
  return filePath.split(/[/\\]/).pop() || filePath;
}

function parentFolderName(filePath: string): string {
  const parts = filePath.split(/[/\\]/).filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2] : "Origine";
}

function splitNameExt(fileName: string): { stem: string; ext: string } {
  const idx = fileName.lastIndexOf(".");
  if (idx <= 0) return { stem: fileName, ext: "" };
  return { stem: fileName.slice(0, idx), ext: fileName.slice(idx + 1) };
}

function previewRename(
  filePath: string,
  index: number,
  total: number,
  opts: BatchRenameOptions
): string {
  const { stem, ext } = splitNameExt(baseName(filePath));
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;

  const core = opts.keepOriginalName
    ? opts.findText
      ? stem.split(opts.findText).join(opts.replaceText)
      : stem
    : "";

  let numPart = "";
  if (opts.useNumbering) {
    const width = total >= 100 ? 3 : 2;
    numPart = String(opts.startNumber + index).padStart(width, "0");
  }

  let out = "";
  if (opts.addDatePrefix) out += `${dateStr}_`;
  if (opts.prefix) out += opts.prefix;
  if (core) out += core;
  if (numPart) {
    if (out && !out.endsWith("_") && !out.endsWith("-") && !out.endsWith(" ")) {
      out += "_";
    }
    out += numPart;
  }
  if (opts.suffix) out += opts.suffix;

  const finalStem = out.trim() || stem || `file_${index + 1}`;
  return ext ? `${finalStem}.${ext}` : finalStem;
}

const ToolGlyph: React.FC<{ tool: FileToolId; className?: string }> = ({
  tool,
  className = "h-7 w-7",
}) => {
  switch (tool) {
    case "resize":
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 15l-5-5L5 21M14 4h6v6M20 4l-5 5" />
        </svg>
      );
    case "convert":
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h11l-3-3M17 17H6l3 3M20 11a8 8 0 0 1-3 6M4 13a8 8 0 0 1 3-6" />
        </svg>
      );
    case "img2pdf":
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M14 2v6h6M8 16l2.5-3 2 2.5 2-2L17 16" />
        </svg>
      );
    case "rename":
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h10M4 12h6M4 17h4M15 11l4.5-4.5a2 2 0 0 1 2.8 2.8L17.8 13.8 14 15l1-4z" />
        </svg>
      );
    case "pdf":
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M14 2v6h6M9 13h6M9 17h4" />
        </svg>
      );
    case "archive":
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
          <rect x="3" y="4" width="18" height="4" rx="1.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M10 12h4" />
        </svg>
      );
  }
};

const TOOL_CARDS: Array<{
  id: FileToolId;
  title: string;
  subtitle: string;
  toneClass: string;
  badgeClass: string;
}> = [
  {
    id: "resize",
    title: "Ridimensiona & Comprimi",
    subtitle: "Scala % · Qualità %",
    toneClass: "wdi-accent-tile",
    badgeClass: "wdi-accent-chip",
  },
  {
    id: "convert",
    title: "Converti Formato",
    subtitle: "JPG · PNG · WebP · BMP",
    toneClass: "wdi-accent-tile",
    badgeClass: "wdi-accent-chip",
  },
  {
    id: "img2pdf",
    title: "Immagini → PDF",
    subtitle: "A4 o adatta al foglio",
    toneClass: "wdi-accent-tile",
    badgeClass: "wdi-accent-chip",
  },
  {
    id: "pdf",
    title: "PDF Rapido",
    subtitle: "Unisci · Estrai pagine",
    toneClass: "wdi-accent-tile",
    badgeClass: "wdi-accent-chip",
  },
  {
    id: "rename",
    title: "Rinomina in blocco",
    subtitle: "Prefisso · Data · N°",
    toneClass: "wdi-accent-tile",
    badgeClass: "wdi-accent-chip",
  },
  {
    id: "archive",
    title: "Archivi ZIP",
    subtitle: "Comprimi · Estrai",
    toneClass: "wdi-accent-tile",
    badgeClass: "wdi-accent-chip",
  },
];

interface FileToolsExpandedCardProps {
  prefs: FileToolsPreferences;
  onUpdatePrefs?: (patch: Partial<FileToolsPreferences>) => void;
  activeTool: FileToolId | null;
  filePaths: string[];
  isDragOver: boolean;
  isBusy: boolean;
  progress?: FileToolProgressPayload | null;
  result: FileToolResult | null;
  errorMsg: string | null;
  pdfPageCount: number | null;
  onSelectTool: (tool: FileToolId | null) => void;
  onPickFiles: (modeOverride?: "images" | "pdf" | "archive" | "all") => void;
  onRemoveFileAt: (idx: number) => void;
  onMoveFile: (idx: number, dir: -1 | 1) => void;
  onClearFiles: () => void;
  onOpenFolder: (folderPath: string) => void;
  onSendToShelf?: (filePaths: string[]) => void;
  onRunResizeCompress: (
    scalePercent: number,
    qualityPercent: number,
    convertToJpeg: boolean
  ) => void;
  onRunConvertFormat: (targetFormat: string, jpegQuality: number) => void;
  onRunImagesToPdf: (pageMode: "a4" | "fit", jpegQuality: number) => void;
  onRunBatchRename: (options: BatchRenameOptions) => void;
  onRunMergePdfs: () => void;
  onRunExtractPdfPages: (pageRange: string) => void;
  onRunCreateZipArchive: (archiveName: string) => void;
  onRunExtractArchives: () => void;
}

export const FileToolsExpandedCard: React.FC<FileToolsExpandedCardProps> = ({
  prefs,
  onUpdatePrefs,
  activeTool,
  filePaths,
  isDragOver,
  isBusy,
  progress = null,
  result,
  errorMsg,
  pdfPageCount,
  onSelectTool,
  onPickFiles,
  onRemoveFileAt,
  onMoveFile,
  onClearFiles,
  onOpenFolder,
  onSendToShelf,
  onRunResizeCompress,
  onRunConvertFormat,
  onRunImagesToPdf,
  onRunBatchRename,
  onRunMergePdfs,
  onRunExtractPdfPages,
  onRunCreateZipArchive,
  onRunExtractArchives,
}) => {
  // Opzioni Ridimensiona & Comprimi
  const [scalePct, setScalePct] = useState<number>(prefs.defaultScalePercent);
  const [qualityPct, setQualityPct] = useState<number>(prefs.defaultQualityPercent);
  const [convertToJpeg, setConvertToJpeg] = useState<boolean>(
    prefs.defaultConvertToJpeg
  );
  const [presetDraftName, setPresetDraftName] = useState("");
  const resizePresets: FileToolsPreset[] = prefs.presets ?? [];

  // Opzioni Converti Formato
  const [targetFormat, setTargetFormat] = useState<"jpg" | "png" | "webp" | "bmp">(
    "jpg"
  );
  const [convertQuality, setConvertQuality] = useState<number>(85);

  // Opzioni Immagini -> PDF
  const [pdfPageMode, setPdfPageMode] = useState<"a4" | "fit">(
    prefs.defaultPdfPageMode
  );
  const [imgPdfQuality, setImgPdfQuality] = useState<number>(85);

  // Opzioni Rinomina rapida
  const [renameOpts, setRenameOpts] = useState<BatchRenameOptions>({
    prefix: "",
    suffix: "",
    addDatePrefix: false,
    findText: "",
    replaceText: "",
    useNumbering: true,
    startNumber: 1,
    keepOriginalName: true,
  });

  // Opzioni PDF rapido
  const [pdfSubMode, setPdfSubMode] = useState<"merge" | "extract">("merge");
  const [pageRange, setPageRange] = useState<string>("1-2");

  // Opzioni Archivi ZIP
  const [archiveSubMode, setArchiveSubMode] = useState<"compress" | "extract">("compress");
  const [archiveName, setArchiveName] = useState<string>("");

  const suppressOutClickRef = useRef(false);
  const activeMeta = TOOL_CARDS.find((t) => t.id === activeTool) ?? null;
  const archiveFilesCount = useMemo(
    () => filePaths.filter(isArchiveFilePath).length,
    [filePaths]
  );
  const allFilesAreArchives =
    filePaths.length > 0 && archiveFilesCount === filePaths.length;

  useEffect(() => {
    if (activeTool === "archive" && allFilesAreArchives) {
      setArchiveSubMode("extract");
    }
  }, [activeTool, allFilesAreArchives]);

  const renamePreviewList = useMemo(() => {
    if (activeTool !== "rename") return [];
    return filePaths.slice(0, 4).map((fp, idx) => ({
      oldName: baseName(fp),
      newName: previewRename(fp, idx, filePaths.length, renameOpts),
    }));
  }, [activeTool, filePaths, renameOpts]);

  const count = filePaths.length;

  // Vista 1: Hub con icone grandi
  if (!activeTool) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col rounded-2xl p-2.5 transition-colors ${
          isDragOver
            ? "wdi-accent-soft wdi-accent-ring-2"
            : "bg-zinc-500/6 dark:bg-white/5"
        }`}
      >
        {isDragOver && (
          <div className="mb-2 flex items-center justify-center rounded-lg wdi-accent-soft py-1 text-[9.5px] font-bold wdi-accent-text">
            Rilascia qui i file!
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {TOOL_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectTool(card.id)}
              className={`group flex min-h-24 flex-col items-center justify-center rounded-xl border p-2.5 text-center transition cursor-pointer ${card.toneClass}`}
            >
              <div
                className={`mb-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-xs transition-transform group-hover:scale-105 ${card.badgeClass}`}
              >
                <ToolGlyph tool={card.id} className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="text-[10.5px] font-bold leading-tight">
                  {card.title}
                </div>
                <div className="mt-0.5 text-[9px] leading-tight opacity-75">
                  {card.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Vista 2: Pannello operativo del singolo tool selezionato
  const canOrderList = activeTool === "img2pdf" || (activeTool === "pdf" && pdfSubMode === "merge");
  const handlePickForActiveTool = () => {
    if (activeTool === "archive" && archiveSubMode === "extract") {
      onPickFiles("archive");
    } else if (activeTool === "archive") {
      onPickFiles("all");
    } else {
      onPickFiles();
    }
  };

  const dropHint =
    activeTool === "pdf"
      ? "Trascina qui uno o più PDF"
      : activeTool === "rename"
      ? "Trascina qui i file da rinominare"
      : activeTool === "archive"
      ? archiveSubMode === "extract"
        ? "Trascina qui uno o più archivi (ZIP, TAR, TGZ, TAR.GZ)"
        : "Trascina qui file o cartelle da comprimere in ZIP"
      : "Trascina qui una o più immagini (JPG, PNG, WebP, BMP)";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex flex-col rounded-2xl p-2.5 transition-colors ${
        isDragOver
          ? "wdi-accent-soft wdi-accent-ring-2"
          : "bg-zinc-500/6 dark:bg-white/5"
      }`}
    >
      {/* Intestazione con pulsante Indietro + icona grande del tool */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTool(null)}
            title="Torna agli Strumenti File"
            className="flex h-6 items-center gap-1 rounded-lg bg-black/6 px-2 text-[9.5px] font-bold opacity-80 transition hover:bg-black/12 hover:opacity-100 dark:bg-white/10 dark:hover:bg-white/15 cursor-pointer"
          >
            <span>←</span>
          </button>
          {activeMeta && (
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${activeMeta.badgeClass}`}
            >
              <ToolGlyph tool={activeMeta.id} className="h-4.5 w-4.5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-[10.5px] font-bold leading-tight">
              {activeMeta?.title}
            </div>
            {count > 0 && (
              <div className="truncate text-[8.5px] opacity-60">
                {count} file in coda
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={handlePickForActiveTool}
            className="rounded-lg bg-black/7 px-2 py-1 text-[9.5px] font-bold transition hover:bg-black/15 disabled:opacity-40 dark:bg-white/12 dark:hover:bg-white/20 cursor-pointer"
          >
            + File
          </button>
          {count > 0 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onClearFiles}
              className="rounded-lg px-1.5 py-1 text-[9.5px] font-semibold text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
            >
              Svuota
            </button>
          )}
        </div>
      </div>

      {/* Feedback / Errori */}
      {errorMsg && (
        <div className="mb-1.5 rounded-lg bg-rose-500/15 px-2 py-1 text-[9.5px] text-rose-600 dark:text-rose-300">
          {errorMsg}
        </div>
      )}
      {isBusy && progress && (
        <div className="wdi-accent-card mb-1.5 rounded-lg border px-2.5 py-1.5 text-[9.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="wdi-accent-text min-w-0 flex-1 truncate font-semibold">
              {progress.fileName}
            </span>
            <span className="wdi-accent-text shrink-0 font-bold tabular-nums">
              {progress.current}/{progress.total} · {progress.percent}%
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              style={{ width: `${Math.max(4, progress.percent)}%` }}
              className="wdi-accent-bg h-full rounded-full transition-[width] duration-150"
            />
          </div>
        </div>
      )}
      {result && (
        <div
          className={`mb-1.5 space-y-1.5 rounded-lg px-2.5 py-1.5 text-[9.5px] ${
            result.processedCount > 0
              ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
              : "bg-amber-500/15 text-amber-800 dark:text-amber-200"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="font-bold">{result.message}</div>
              {result.errors.length > 0 && (
                <div className="truncate text-[8.5px] text-rose-600 dark:text-rose-300">
                  {result.errors[0]}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {result.outputPaths.length > 0 && onSendToShelf && (
                <button
                  type="button"
                  onClick={() => onSendToShelf(result.outputPaths)}
                  title="Invia i file elaborati all'Area di Appoggio File"
                  className="wdi-accent-solid rounded-md px-2 py-0.5 text-[8.5px] font-bold transition cursor-pointer"
                >
                  → Mensola
                </button>
              )}
              {result.outputDir && (
                <button
                  type="button"
                  onClick={() => onOpenFolder(result.outputDir!)}
                  className="rounded-md bg-emerald-600 px-2 py-0.5 text-[8.5px] font-bold text-white transition hover:bg-emerald-500 cursor-pointer"
                >
                  Apri cartella
                </button>
              )}
            </div>
          </div>
          {result.outputPaths.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {result.outputPaths.length > 1 && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    suppressOutClickRef.current = false;
                    beginPointerNativeDrag(e, result.outputPaths, () => {
                      suppressOutClickRef.current = true;
                    });
                  }}
                  onClick={() => {
                    if (suppressOutClickRef.current) {
                      suppressOutClickRef.current = false;
                      return;
                    }
                    if (result.outputDir) onOpenFolder(result.outputDir);
                  }}
                  title={`Trascina tutti i ${result.outputPaths.length} file verso Esplora Risorse, Desktop o altre app`}
                  className="select-none rounded bg-emerald-600/18 px-1.5 py-0.5 text-[8px] font-bold text-emerald-900 ring-1 ring-emerald-600/30 hover:bg-emerald-600/28 dark:text-emerald-200 dark:ring-emerald-400/35 cursor-grab active:cursor-grabbing"
                >
                  ⋮⋮ Tutti ({result.outputPaths.length})
                </button>
              )}
              {result.outputPaths.slice(0, 6).map((outFp) => (
                <button
                  key={outFp}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    suppressOutClickRef.current = false;
                    beginPointerNativeDrag(e, [outFp], () => {
                      suppressOutClickRef.current = true;
                    });
                  }}
                  onClick={() => {
                    if (suppressOutClickRef.current) {
                      suppressOutClickRef.current = false;
                      return;
                    }
                    if (result.outputDir) onOpenFolder(result.outputDir);
                  }}
                  title={`${outFp} · Trascina in Esplora Risorse/Desktop (drag nativo OLE) o clicca per aprire la cartella`}
                  className="max-w-32.5 select-none truncate rounded bg-white/75 px-1.5 py-0.5 text-[8px] font-semibold text-emerald-900 ring-1 ring-emerald-600/20 hover:bg-white dark:bg-zinc-900/60 dark:text-emerald-200 dark:ring-emerald-400/25 cursor-grab active:cursor-grabbing"
                >
                  {baseName(outFp)}
                </button>
              ))}
              {result.outputPaths.length > 6 && (
                <span className="text-[8px] font-semibold opacity-75">
                  +{result.outputPaths.length - 6} altri
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Zona Drop o Coda File */}
      {count === 0 ? (
        <div
          onClick={handlePickForActiveTool}
          className={`mb-2 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-3 py-3 text-center transition cursor-pointer ${
            isDragOver
              ? "wdi-accent-border-strong wdi-accent-soft"
              : "border-black/15 bg-white/45 hover:bg-white/75 dark:border-white/15 dark:bg-white/3 dark:hover:bg-white/6"
          }`}
        >
          {activeMeta && (
            <div className={`mb-1 flex h-10 w-10 items-center justify-center rounded-xl ${activeMeta.badgeClass}`}>
              <ToolGlyph tool={activeMeta.id} className="h-6 w-6" />
            </div>
          )}
          <div className="text-[10px] font-bold">
            {isDragOver ? "Rilascia ora!" : dropHint}
          </div>
          <div className="text-[8.5px] opacity-60">
            oppure clicca qui per selezionarli dal PC
          </div>
        </div>
      ) : (
        <div className="mb-2 max-h-20.5 space-y-1 overflow-y-auto pr-0.5">
          {filePaths.map((fp, idx) => (
            <div
              key={`${fp}-${idx}`}
              className="flex items-center justify-between gap-1.5 rounded-lg border border-black/5 bg-white/70 px-2 py-1 text-[9.5px] dark:border-white/10 dark:bg-white/4"
            >
              <div className="min-w-0 flex-1 truncate">
                <span className="font-semibold">{baseName(fp)}</span>
                <span className="ml-1.5 text-[8.5px] opacity-70">
                  ({parentFolderName(fp)})
                </span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {canOrderList && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveFile(idx, -1)}
                      className="rounded px-1 text-[9px] opacity-65 hover:bg-black/10 hover:opacity-100 disabled:opacity-25 dark:hover:bg-white/10 cursor-pointer"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === filePaths.length - 1}
                      onClick={() => onMoveFile(idx, 1)}
                      className="rounded px-1 text-[9px] opacity-65 hover:bg-black/10 hover:opacity-100 disabled:opacity-25 dark:hover:bg-white/10 cursor-pointer"
                    >
                      ↓
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveFileAt(idx)}
                  className="rounded px-1 font-bold text-rose-500 opacity-70 hover:bg-rose-500/15 hover:opacity-100 cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CONTROLLI SPECIFICI PER TOOL */}
      {activeTool === "resize" && (
        <div className="space-y-2 rounded-xl border border-black/8 bg-white/60 p-2 dark:border-white/10 dark:bg-white/3">
          {(resizePresets.length > 0 || onUpdatePrefs) && (
            <div className="flex flex-wrap items-center gap-1 border-b border-black/8 pb-1.5 dark:border-white/10">
              {resizePresets.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center overflow-hidden rounded-md bg-black/6 text-[8.5px] font-bold dark:bg-white/10"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setScalePct(p.scalePercent);
                      setQualityPct(p.qualityPercent);
                      setConvertToJpeg(p.convertToJpeg);
                    }}
                    title={`${p.scalePercent}% · Q${p.qualityPercent}%${p.convertToJpeg ? " · JPG" : ""}`}
                    className="px-1.5 py-0.5 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    {p.label}
                  </button>
                  {onUpdatePrefs && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePrefs({
                          presets: resizePresets.filter((x) => x.id !== p.id),
                        })
                      }
                      title="Elimina preset"
                      className="px-1 py-0.5 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              {onUpdatePrefs && resizePresets.length < 5 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = presetDraftName.trim();
                    if (!clean) return;
                    onUpdatePrefs({
                      presets: [
                        ...resizePresets,
                        {
                          id: `preset-${Date.now().toString(36)}`,
                          label: clean,
                          scalePercent: scalePct,
                          qualityPercent: qualityPct,
                          convertToJpeg,
                        },
                      ],
                    });
                    setPresetDraftName("");
                  }}
                  className="ml-auto flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={presetDraftName}
                    onChange={(e) => setPresetDraftName(e.target.value)}
                    placeholder="Nuovo preset..."
                    className="w-20 rounded border border-black/10 bg-white/80 px-1.5 py-0.5 text-[8.5px] outline-none dark:border-white/15 dark:bg-zinc-900"
                  />
                  <button
                    type="submit"
                    disabled={!presetDraftName.trim()}
                    className="rounded bg-black/10 px-1.5 py-0.5 text-[8.5px] font-bold disabled:opacity-35 dark:bg-white/15 cursor-pointer"
                  >
                    +Salva
                  </button>
                </form>
              )}
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] font-bold">
              <span>Ridimensionamento</span>
              <span className="tabular-nums opacity-80">{scalePct}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <GlassSlider
                min={10}
                max={100}
                step={5}
                value={scalePct}
                onChange={setScalePct}
                size="sm"
                formatValue={(v) => `${v}%`}
                ariaLabel="Percentuale ridimensionamento"
                className="flex-1"
              />
              {[25, 50, 75, 100].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setScalePct(v)}
                  className={`rounded px-1.5 py-0.5 text-[8.5px] font-bold cursor-pointer ${
                    scalePct === v
                      ? "wdi-accent-solid"
                      : "bg-black/6 opacity-75 hover:opacity-100 dark:bg-white/10"
                  }`}
                >
                  {v}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] font-bold">
              <span>Qualità / Compressione (JPEG)</span>
              <span className="tabular-nums opacity-80">{qualityPct}%</span>
            </div>
            <GlassSlider
              min={15}
              max={100}
              step={5}
              value={qualityPct}
              onChange={setQualityPct}
              size="sm"
              formatValue={(v) => `${v}%`}
              ariaLabel="Qualità compressione JPEG"
            />
          </div>

          <label className="flex items-center gap-1.5 text-[9.5px] cursor-pointer">
            <input
              type="checkbox"
              checked={convertToJpeg}
              onChange={(e) => setConvertToJpeg(e.target.checked)}
              className="cursor-pointer"
            />
            <span>Converti anche PNG/BMP/WebP in JPEG per comprimere di più</span>
          </label>

          <button
            type="button"
            disabled={isBusy || count === 0}
            onClick={() => onRunResizeCompress(scalePct, qualityPct, convertToJpeg)}
            className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
          >
            {isBusy
              ? "Elaborazione in corso..."
              : `Ridimensiona e salva (${count})`}
          </button>
        </div>
      )}

      {activeTool === "convert" && (
        <div className="space-y-2 rounded-xl border border-black/8 bg-white/60 p-2 dark:border-white/10 dark:bg-white/3">
          <div className="grid grid-cols-4 gap-1.5">
            {(["jpg", "png", "webp", "bmp"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setTargetFormat(fmt)}
                className={`rounded-lg py-1.5 text-[10px] font-bold uppercase transition cursor-pointer ${
                  targetFormat === fmt
                    ? "wdi-accent-solid shadow-xs"
                    : "bg-black/6 opacity-75 hover:opacity-100 dark:bg-white/10"
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
          {targetFormat === "jpg" && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[9.5px] font-bold">
                <span>Qualità JPEG</span>
                <span className="tabular-nums opacity-80">{convertQuality}%</span>
              </div>
              <GlassSlider
                min={20}
                max={100}
                step={5}
                value={convertQuality}
                onChange={setConvertQuality}
                size="sm"
                formatValue={(v) => `${v}%`}
                ariaLabel="Qualità JPEG conversione"
              />
            </div>
          )}
          <button
            type="button"
            disabled={isBusy || count === 0}
            onClick={() => onRunConvertFormat(targetFormat, convertQuality)}
            className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
          >
            {isBusy
              ? "Conversione..."
              : `Converti in ${targetFormat.toUpperCase()} (${count})`}
          </button>
        </div>
      )}

      {activeTool === "img2pdf" && (
        <div className="space-y-2 rounded-xl border border-black/8 bg-white/60 p-2 dark:border-white/10 dark:bg-white/3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setPdfPageMode("a4")}
              className={`rounded-lg py-1 text-[9.5px] font-bold cursor-pointer ${
                pdfPageMode === "a4"
                  ? "wdi-accent-solid"
                  : "bg-black/6 opacity-75 dark:bg-white/10"
              }`}
            >
              Foglio A4 (auto ruota)
            </button>
            <button
              type="button"
              onClick={() => setPdfPageMode("fit")}
              className={`rounded-lg py-1 text-[9.5px] font-bold cursor-pointer ${
                pdfPageMode === "fit"
                  ? "wdi-accent-solid"
                  : "bg-black/6 opacity-75 dark:bg-white/10"
              }`}
            >
              Adatta all'immagine
            </button>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] font-bold">
              <span>Qualità immagini nel PDF</span>
              <span className="tabular-nums opacity-80">{imgPdfQuality}%</span>
            </div>
            <GlassSlider
              min={30}
              max={100}
              step={5}
              value={imgPdfQuality}
              onChange={setImgPdfQuality}
              size="sm"
              formatValue={(v) => `${v}%`}
              ariaLabel="Qualità immagini nel PDF"
            />
          </div>
          <button
            type="button"
            disabled={isBusy || count === 0}
            onClick={() => onRunImagesToPdf(pdfPageMode, imgPdfQuality)}
            className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
          >
            {isBusy
              ? "Creazione PDF..."
              : `Crea PDF da ${count} ${count === 1 ? "immagine" : "immagini"}`}
          </button>
        </div>
      )}

      {activeTool === "rename" && (
        <div className="space-y-1.5 rounded-xl border border-black/8 bg-white/60 p-2 dark:border-white/10 dark:bg-white/3">
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              placeholder="Prefisso (es. Fattura_)"
              value={renameOpts.prefix}
              onChange={(e) =>
                setRenameOpts((o) => ({ ...o, prefix: e.target.value }))
              }
              className="rounded-lg border border-black/15 bg-white px-2 py-1 text-[9.5px] outline-none dark:border-white/15 dark:bg-zinc-900"
            />
            <input
              type="text"
              placeholder="Suffisso (es. _final)"
              value={renameOpts.suffix}
              onChange={(e) =>
                setRenameOpts((o) => ({ ...o, suffix: e.target.value }))
              }
              className="rounded-lg border border-black/15 bg-white px-2 py-1 text-[9.5px] outline-none dark:border-white/15 dark:bg-zinc-900"
            />
            <input
              type="text"
              placeholder="Trova testo..."
              value={renameOpts.findText}
              onChange={(e) =>
                setRenameOpts((o) => ({ ...o, findText: e.target.value }))
              }
              className="rounded-lg border border-black/15 bg-white px-2 py-1 text-[9.5px] outline-none dark:border-white/15 dark:bg-zinc-900"
            />
            <input
              type="text"
              placeholder="Sostituisci con..."
              value={renameOpts.replaceText}
              onChange={(e) =>
                setRenameOpts((o) => ({ ...o, replaceText: e.target.value }))
              }
              className="rounded-lg border border-black/15 bg-white px-2 py-1 text-[9.5px] outline-none dark:border-white/15 dark:bg-zinc-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px]">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={renameOpts.addDatePrefix}
                onChange={(e) =>
                  setRenameOpts((o) => ({ ...o, addDatePrefix: e.target.checked }))
                }
              />
              <span>Data (AAAA-MM-GG)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={renameOpts.useNumbering}
                onChange={(e) =>
                  setRenameOpts((o) => ({ ...o, useNumbering: e.target.checked }))
                }
              />
              <span>Numera da</span>
            </label>
            {renameOpts.useNumbering && (
              <input
                type="number"
                min={0}
                value={renameOpts.startNumber}
                onChange={(e) =>
                  setRenameOpts((o) => ({
                    ...o,
                    startNumber: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-12 rounded border border-black/15 bg-white px-1.5 py-0.5 text-[9px] tabular-nums dark:border-white/15 dark:bg-zinc-900"
              />
            )}
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={renameOpts.keepOriginalName}
                onChange={(e) =>
                  setRenameOpts((o) => ({
                    ...o,
                    keepOriginalName: e.target.checked,
                  }))
                }
              />
              <span>Mantieni nome</span>
            </label>
          </div>

          {renamePreviewList.length > 0 && (
            <div className="rounded-lg bg-black/4 px-2 py-1 text-[8.5px] space-y-0.5 dark:bg-white/5">
              {renamePreviewList.map((row, i) => (
                <div key={i} className="truncate">
                  <span className="opacity-70">{row.oldName}</span>
                  <span className="mx-1 opacity-65">→</span>
                  <span className="wdi-accent-text font-bold">
                    {row.newName}
                  </span>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={isBusy || count === 0}
            onClick={() => onRunBatchRename(renameOpts)}
            className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
          >
            {isBusy ? "Rinomina..." : `Rinomina ${count} file`}
          </button>
        </div>
      )}

      {activeTool === "pdf" && (
        <div className="space-y-2 rounded-xl border border-black/8 bg-white/60 p-2 dark:border-white/10 dark:bg-white/3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setPdfSubMode("merge")}
              className={`rounded-lg py-1 text-[9.5px] font-bold cursor-pointer ${
                pdfSubMode === "merge"
                  ? "wdi-accent-solid"
                  : "bg-black/6 opacity-75 dark:bg-white/10"
              }`}
            >
              Unisci PDF
            </button>
            <button
              type="button"
              onClick={() => setPdfSubMode("extract")}
              className={`rounded-lg py-1 text-[9.5px] font-bold cursor-pointer ${
                pdfSubMode === "extract"
                  ? "wdi-accent-solid"
                  : "bg-black/6 opacity-75 dark:bg-white/10"
              }`}
            >
              Estrai pagine
            </button>
          </div>

          {pdfSubMode === "merge" ? (
            <button
              type="button"
              disabled={isBusy || count < 2}
              onClick={onRunMergePdfs}
              className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
            >
              {isBusy
                ? "Unione PDF..."
                : count < 2
                ? "Aggiungi almeno 2 PDF"
                : `Unisci ${count} PDF`}
            </button>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[9px]">
                <span className="font-semibold">
                  Pagine da estrarre (es. 1-3, 5)
                </span>
                {pdfPageCount !== null && (
                  <span className="opacity-65 tabular-nums">
                    Totale: {pdfPageCount} pag.
                  </span>
                )}
              </div>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="es. 1-3, 5, 7-9"
                className="w-full rounded-lg border border-black/15 bg-white px-2 py-1 text-[10px] outline-none dark:border-white/15 dark:bg-zinc-900"
              />
              <button
                type="button"
                disabled={isBusy || count === 0}
                onClick={() => onRunExtractPdfPages(pageRange)}
                className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
              >
                {isBusy ? "Estrazione..." : "Estrai pagine e salva"}
              </button>
            </div>
          )}
        </div>
      )}

      {activeTool === "archive" && (
        <div className="space-y-2 rounded-xl border border-black/8 bg-white/60 p-2 dark:border-white/10 dark:bg-white/3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setArchiveSubMode("compress")}
              className={`rounded-lg py-1 text-[9.5px] font-bold transition cursor-pointer ${
                archiveSubMode === "compress"
                  ? "wdi-accent-solid"
                  : "bg-black/6 opacity-75 hover:opacity-100 dark:bg-white/10"
              }`}
            >
              Comprimi ZIP
            </button>
            <button
              type="button"
              onClick={() => setArchiveSubMode("extract")}
              className={`rounded-lg py-1 text-[9.5px] font-bold transition cursor-pointer ${
                archiveSubMode === "extract"
                  ? "wdi-accent-solid"
                  : "bg-black/6 opacity-75 hover:opacity-100 dark:bg-white/10"
              }`}
            >
              Estrai
            </button>
          </div>

          {archiveSubMode === "compress" ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 rounded-lg border border-black/15 bg-white px-2 py-1 dark:border-white/15 dark:bg-zinc-900">
                <input
                  type="text"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  placeholder="Nome archivio (opzionale, es. backup)"
                  aria-label="Nome archivio ZIP"
                  className="min-w-0 flex-1 bg-transparent text-[10px] outline-none"
                />
                <span className="shrink-0 text-[9px] font-bold opacity-50">
                  .zip
                </span>
              </div>
              <button
                type="button"
                disabled={isBusy || count === 0}
                onClick={() => onRunCreateZipArchive(archiveName)}
                className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
              >
                {isBusy
                  ? "Compressione ZIP..."
                  : count === 0
                  ? "Aggiungi file o cartelle"
                  : `Crea archivio ZIP (${count})`}
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="text-[9px] leading-snug opacity-70">
                {count > 0 && archiveFilesCount < count
                  ? `${archiveFilesCount} di ${count} file sono archivi supportati (ZIP, TAR, TGZ, TAR.GZ).`
                  : "Ogni archivio viene estratto in una sottocartella dedicata tramite tar.exe nativo."}
              </div>
              <button
                type="button"
                disabled={isBusy || archiveFilesCount === 0}
                onClick={onRunExtractArchives}
                className="wdi-accent-solid w-full rounded-xl py-1.5 text-[10px] font-bold shadow-xs transition disabled:opacity-40 cursor-pointer"
              >
                {isBusy
                  ? "Estrazione..."
                  : archiveFilesCount === 0
                  ? "Aggiungi un archivio supportato"
                  : `Estrai ${archiveFilesCount} ${
                      archiveFilesCount === 1 ? "archivio" : "archivi"
                    }`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
