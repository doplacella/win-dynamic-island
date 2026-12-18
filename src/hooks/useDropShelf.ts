import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { DropShelfStatePayload } from "../types/plugins";

const EMPTY_SHELF: DropShelfStatePayload = {
  items: [],
  totalSizeBytes: 0,
  totalSizeLabel: "0 B",
};

export function useDropShelf(options?: {
  onDragEnterBar?: () => void;
  onFilesDropped?: () => void;
}) {
  const [shelf, setShelf] = useState<DropShelfStatePayload>(EMPTY_SHELF);
  const [isDragOverBar, setIsDragOverBar] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const feedbackTimerRef = useRef<number | null>(null);

  const showTempFeedback = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
      feedbackTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unlisteners: Array<() => void> = [];

    const register = async () => {
      const u1 = await listen<DropShelfStatePayload>("dropshelf:update", (event) => {
        if (!cancelled) setShelf(event.payload);
      });
      if (cancelled) {
        u1();
        return;
      }
      unlisteners.push(u1);

      const u2 = await listen<boolean>("dropshelf:drag-over", (event) => {
        if (cancelled) return;
        const over = Boolean(event.payload);
        setIsDragOverBar(over);
        if (over) {
          optionsRef.current?.onDragEnterBar?.();
        }
      });
      if (cancelled) {
        u2();
        return;
      }
      unlisteners.push(u2);

      const u3 = await listen("dropshelf:open", () => {
        if (cancelled) return;
        optionsRef.current?.onFilesDropped?.();
        showTempFeedback("File aggiunti alla mensola");
      });
      if (cancelled) {
        u3();
        return;
      }
      unlisteners.push(u3);
    };

    invoke<DropShelfStatePayload>("get_drop_shelf_state")
      .then((res) => {
        if (!cancelled) setShelf(res);
      })
      .catch(console.error);

    register().catch(console.error);

    return () => {
      cancelled = true;
      for (const fn of unlisteners) {
        fn();
      }
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
    };
  }, [showTempFeedback]);

  const pickFiles = useCallback(async () => {
    try {
      setErrorMsg(null);
      setIsBusy(true);
      const next = await invoke<DropShelfStatePayload>(
        "pick_files_for_drop_shelf"
      );
      setShelf(next);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsBusy(false);
    }
  }, []);

  const removeItem = useCallback((id: string) => {
    invoke<DropShelfStatePayload>("remove_drop_shelf_item", { id })
      .then(setShelf)
      .catch(console.error);
  }, []);

  const clearShelf = useCallback(() => {
    invoke<DropShelfStatePayload>("clear_drop_shelf")
      .then(setShelf)
      .catch(console.error);
  }, []);

  const openItem = useCallback((filePath: string) => {
    invoke("open_drop_shelf_item", { filePath }).catch(console.error);
  }, []);

  const revealItem = useCallback((filePath: string) => {
    invoke("reveal_drop_shelf_item", { filePath }).catch(console.error);
  }, []);

  const copyFilesToClipboard = useCallback(
    async (filePaths: string[] | null = null) => {
      try {
        setErrorMsg(null);
        const count = await invoke<number>("copy_drop_shelf_to_clipboard", {
          filePaths,
        });
        showTempFeedback(
          count === 1
            ? "File copiato (pronto per Ctrl+V)"
            : `${count} file copiati (pronti per Ctrl+V)`
        );
      } catch (err) {
        setErrorMsg(String(err));
      }
    },
    [showTempFeedback]
  );

  const createZipArchive = useCallback(async () => {
    try {
      setErrorMsg(null);
      setIsBusy(true);
      const next = await invoke<DropShelfStatePayload>(
        "zip_drop_shelf_items"
      );
      setShelf(next);
      showTempFeedback("Archivio .zip creato sul Desktop e copiato!");
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsBusy(false);
    }
  }, [showTempFeedback]);

  const addPaths = useCallback(
    async (paths: string[]) => {
      const valid = paths.map((p) => p.trim()).filter(Boolean);
      if (valid.length === 0) return;
      try {
        setErrorMsg(null);
        const next = await invoke<DropShelfStatePayload>(
          "add_files_to_drop_shelf",
          { paths: valid }
        );
        setShelf(next);
        showTempFeedback(
          valid.length === 1
            ? "File aggiunto alla mensola"
            : `${valid.length} file aggiunti alla mensola`
        );
      } catch (err) {
        setErrorMsg(String(err));
      }
    },
    [showTempFeedback]
  );

  const setClearOnExit = useCallback((enabled: boolean) => {
    invoke("set_dropshelf_clear_on_exit", { enabled }).catch(() => {});
  }, []);

  return {
    shelf,
    isDragOverBar,
    isBusy,
    feedbackMsg,
    errorMsg,
    pickFiles,
    addPaths,
    removeItem,
    clearShelf,
    openItem,
    revealItem,
    copyFilesToClipboard,
    createZipArchive,
    setClearOnExit,
  };
}
