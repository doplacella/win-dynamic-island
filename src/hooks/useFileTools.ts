import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  BatchRenameOptions,
  FileToolId,
  FileToolProgressPayload,
  FileToolResult,
  PdfInfoPayload,
} from "../types/plugins";

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "bmp"]);
const ARCHIVE_SUFFIXES = [
  ".tar.gz",
  ".tar.bz2",
  ".tar.xz",
  ".zip",
  ".tar",
  ".tgz",
  ".tbz2",
  ".txz",
];

function getExtLower(path: string): string {
  const name = path.split(/[/\\]/).pop() ?? "";
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
}

export function isImageFilePath(path: string): boolean {
  return IMAGE_EXTS.has(getExtLower(path));
}

export function isPdfFilePath(path: string): boolean {
  return getExtLower(path) === "pdf";
}

export function isArchiveFilePath(path: string): boolean {
  const lower = (path.split(/[/\\]/).pop() ?? "").toLowerCase();
  return ARCHIVE_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

function mergeUniquePaths(prev: string[], incoming: string[]): string[] {
  const seen = new Set(prev.map((p) => p.toLowerCase()));
  const next = [...prev];
  for (const p of incoming) {
    const low = p.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      next.push(p);
    }
  }
  return next;
}

export function useFileTools(options?: { onFilesDroppedOnTool?: () => void }) {
  const [activeTool, setActiveTool] = useState<FileToolId | null>(null);
  const [filePaths, setFilePaths] = useState<string[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<FileToolResult | null>(null);
  const [progress, setProgress] = useState<FileToolProgressPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const activeToolRef = useRef<FileToolId | null>(null);
  activeToolRef.current = activeTool;

  const inspectFirstPdfIfNeeded = useCallback((paths: string[]) => {
    const firstPdf = paths.find(isPdfFilePath);
    if (!firstPdf) {
      setPdfPageCount(null);
      return;
    }
    invoke<PdfInfoPayload>("inspect_pdf_info", { filePath: firstPdf })
      .then((info) => setPdfPageCount(info.pageCount))
      .catch(() => setPdfPageCount(null));
  }, []);

  const appendPaths = useCallback(
    (incoming: string[], autoSelectTool: boolean) => {
      if (!incoming.length) return;
      setErrorMsg(null);
      setResult(null);

      let chosenTool = activeToolRef.current;
      if (autoSelectTool && !chosenTool) {
        if (incoming.every(isImageFilePath)) {
          chosenTool = "resize";
        } else if (incoming.every(isPdfFilePath)) {
          chosenTool = "pdf";
        } else if (incoming.every(isArchiveFilePath)) {
          chosenTool = "archive";
        } else {
          chosenTool = "rename";
        }
        setActiveTool(chosenTool);
      }

      const filtered =
        chosenTool === "resize" ||
        chosenTool === "convert" ||
        chosenTool === "img2pdf"
          ? incoming.filter(isImageFilePath)
          : chosenTool === "pdf"
          ? incoming.filter(isPdfFilePath)
          : incoming;

      if (filtered.length === 0) {
        setErrorMsg(
          chosenTool === "pdf"
            ? "Trascina o seleziona file .pdf validi"
            : "Trascina o seleziona immagini valide (JPG, PNG, WebP, BMP)"
        );
        return;
      }

      setFilePaths((prev) => {
        const next = mergeUniquePaths(prev, filtered);
        if (chosenTool === "pdf") {
          inspectFirstPdfIfNeeded(next);
        }
        return next;
      });
    },
    [inspectFirstPdfIfNeeded]
  );

  useEffect(() => {
    let cancelled = false;
    const unlisteners: Array<() => void> = [];

    const register = async () => {
      const u1 = await listen<boolean>("filetools:drag-over", (event) => {
        if (!cancelled) setIsDragOver(Boolean(event.payload));
      });
      if (cancelled) {
        u1();
        return;
      }
      unlisteners.push(u1);

      const u2 = await listen<string[]>("filetools:files-dropped", (event) => {
        if (cancelled) return;
        const paths = Array.isArray(event.payload) ? event.payload : [];
        if (paths.length > 0) {
          optionsRef.current?.onFilesDroppedOnTool?.();
          appendPaths(paths, true);
        }
      });
      if (cancelled) {
        u2();
        return;
      }
      unlisteners.push(u2);

      const u3 = await listen<FileToolProgressPayload>(
        "filetools:progress",
        (event) => {
          if (!cancelled) setProgress(event.payload);
        }
      );
      if (cancelled) {
        u3();
        return;
      }
      unlisteners.push(u3);
    };

    register().catch(console.error);

    return () => {
      cancelled = true;
      for (const fn of unlisteners) fn();
    };
  }, [appendPaths]);

  const selectTool = useCallback(
    (tool: FileToolId | null) => {
      setActiveTool(tool);
      setResult(null);
      setProgress(null);
      setErrorMsg(null);
      if (tool === "resize" || tool === "convert" || tool === "img2pdf") {
        setFilePaths((prev) => prev.filter(isImageFilePath));
        setPdfPageCount(null);
      } else if (tool === "pdf") {
        setFilePaths((prev) => {
          const next = prev.filter(isPdfFilePath);
          inspectFirstPdfIfNeeded(next);
          return next;
        });
      }
    },
    [inspectFirstPdfIfNeeded]
  );

  const loadFilesFromExternal = useCallback(
    (paths: string[]) => {
      setResult(null);
      setErrorMsg(null);
      setFilePaths(paths);
      if (paths.length > 0 && paths.every(isImageFilePath)) {
        setActiveTool("resize");
        setPdfPageCount(null);
      } else if (paths.length > 0 && paths.every(isPdfFilePath)) {
        setActiveTool("pdf");
        inspectFirstPdfIfNeeded(paths);
      } else if (paths.length > 0 && paths.every(isArchiveFilePath)) {
        setActiveTool("archive");
        setPdfPageCount(null);
      } else {
        setActiveTool("rename");
        setPdfPageCount(null);
      }
    },
    [inspectFirstPdfIfNeeded]
  );

  const pickFiles = useCallback(async (modeOverride?: "images" | "pdf" | "archive" | "all") => {
    const tool = activeToolRef.current;
    const mode =
      modeOverride ??
      (tool === "resize" || tool === "convert" || tool === "img2pdf"
        ? "images"
        : tool === "pdf"
        ? "pdf"
        : "all");
    try {
      setErrorMsg(null);
      setIsBusy(true);
      const picked = await invoke<string[]>("pick_files_for_tool", { mode });
      if (picked && picked.length > 0) {
        appendPaths(picked, true);
      }
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  }, [appendPaths]);

  const removeFileAt = useCallback(
    (idx: number) => {
      setFilePaths((prev) => {
        const next = prev.filter((_, i) => i !== idx);
        if (activeToolRef.current === "pdf") {
          inspectFirstPdfIfNeeded(next);
        }
        return next;
      });
    },
    [inspectFirstPdfIfNeeded]
  );

  const moveFile = useCallback(
    (idx: number, dir: -1 | 1) => {
      setFilePaths((prev) => {
        const target = idx + dir;
        if (target < 0 || target >= prev.length) return prev;
        const copy = [...prev];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        if (activeToolRef.current === "pdf") {
          inspectFirstPdfIfNeeded(copy);
        }
        return copy;
      });
    },
    [inspectFirstPdfIfNeeded]
  );

  const clearFiles = useCallback(() => {
    setFilePaths([]);
    setResult(null);
    setProgress(null);
    setErrorMsg(null);
    setPdfPageCount(null);
  }, []);

  const openFolder = useCallback((folderPath: string) => {
    invoke("open_folder_path", { folderPath }).catch(console.error);
  }, []);

  const runResizeCompress = useCallback(
    async (
      scalePercent: number,
      qualityPercent: number,
      convertToJpeg: boolean
    ) => {
      try {
        setErrorMsg(null);
        setResult(null);
        setIsBusy(true);
        const res = await invoke<FileToolResult>("resize_compress_images", {
          paths: filePaths,
          scalePercent,
          qualityPercent,
          convertToJpeg,
        });
        setResult(res);
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsBusy(false);
        setProgress(null);
      }
    },
    [filePaths]
  );

  const runConvertFormat = useCallback(
    async (targetFormat: string, jpegQuality: number) => {
      try {
        setErrorMsg(null);
        setResult(null);
        setIsBusy(true);
        const res = await invoke<FileToolResult>("convert_images_format", {
          paths: filePaths,
          targetFormat,
          jpegQuality,
        });
        setResult(res);
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsBusy(false);
        setProgress(null);
      }
    },
    [filePaths]
  );

  const runImagesToPdf = useCallback(
    async (pageMode: "a4" | "fit", jpegQuality: number) => {
      try {
        setErrorMsg(null);
        setResult(null);
        setIsBusy(true);
        const res = await invoke<FileToolResult>("images_to_pdf", {
          paths: filePaths,
          pageMode,
          jpegQuality,
        });
        setResult(res);
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsBusy(false);
        setProgress(null);
      }
    },
    [filePaths]
  );

  const runBatchRename = useCallback(
    async (options: BatchRenameOptions) => {
      try {
        setErrorMsg(null);
        setResult(null);
        setIsBusy(true);
        const res = await invoke<FileToolResult>("batch_rename_files", {
          paths: filePaths,
          options,
        });
        setResult(res);
        if (res.outputPaths.length > 0 && res.processedCount === filePaths.length) {
          setFilePaths(res.outputPaths);
        }
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsBusy(false);
        setProgress(null);
      }
    },
    [filePaths]
  );

  const runMergePdfs = useCallback(async () => {
    try {
      setErrorMsg(null);
      setResult(null);
      setIsBusy(true);
      const res = await invoke<FileToolResult>("merge_pdf_files", {
        paths: filePaths,
      });
      setResult(res);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  }, [filePaths]);

  const runExtractPdfPages = useCallback(
    async (pageRange: string) => {
      if (filePaths.length === 0) return;
      try {
        setErrorMsg(null);
        setResult(null);
        setIsBusy(true);
        const res = await invoke<FileToolResult>("extract_pdf_pages", {
          path: filePaths[0],
          pageRange,
        });
        setResult(res);
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsBusy(false);
        setProgress(null);
      }
    },
    [filePaths]
  );

  const runCreateZipArchive = useCallback(
    async (archiveName: string) => {
      if (filePaths.length === 0) return;
      try {
        setErrorMsg(null);
        setResult(null);
        setIsBusy(true);
        const res = await invoke<FileToolResult>("create_zip_archive", {
          paths: filePaths,
          archiveName,
        });
        setResult(res);
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsBusy(false);
        setProgress(null);
      }
    },
    [filePaths]
  );

  const runExtractArchives = useCallback(async () => {
    const archivePaths = filePaths.filter(isArchiveFilePath);
    if (archivePaths.length === 0) {
      setErrorMsg("Seleziona almeno un archivio supportato (ZIP, TAR, TGZ, TAR.GZ)");
      return;
    }
    try {
      setErrorMsg(null);
      setResult(null);
      setIsBusy(true);
      const res = await invoke<FileToolResult>("extract_archive_files", {
        paths: archivePaths,
      });
      setResult(res);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  }, [filePaths]);

  return {
    activeTool,
    selectTool,
    filePaths,
    isDragOver,
    isBusy,
    result,
    progress,
    errorMsg,
    pdfPageCount,
    loadFilesFromExternal,
    pickFiles,
    removeFileAt,
    moveFile,
    clearFiles,
    openFolder,
    runResizeCompress,
    runConvertFormat,
    runImagesToPdf,
    runBatchRename,
    runMergePdfs,
    runExtractPdfPages,
    runCreateZipArchive,
    runExtractArchives,
  };
}
