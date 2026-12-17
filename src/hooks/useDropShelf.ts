import { useCallback, useEffect, useState } from "react";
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

  const showTempFeedback = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  useEffect(() => {
    let unlistenUpdate: (() => void) | undefined;
    let unlistenDragOver: (() => void) | undefined;
    let unlistenOpen: (() => void) | undefined;

    invoke<DropShelfStatePayload>("get_drop_shelf_state")
      .then(setShelf)
      .catch(console.error);

    listen<DropShelfStatePayload>("dropshelf:update", (event) => {
      setShelf(event.payload);
    }).then((fn) => {
      unlistenUpdate = fn;
    });

    listen<boolean>("dropshelf:drag-over", (event) => {
      const over = Boolean(event.payload);
      setIsDragOverBar(over);
      if (over) {
        options?.onDragEnterBar?.();
      }
    }).then((fn) => {
      unlistenDragOver = fn;
    });

    listen("dropshelf:open", () => {
      options?.onFilesDropped?.();
      showTempFeedback("File aggiunti alla mensola");
    }).then((fn) => {
      unlistenOpen = fn;
    });

    return () => {
      if (unlistenUpdate) unlistenUpdate();
      if (unlistenDragOver) unlistenDragOver();
      if (unlistenOpen) unlistenOpen();
    };
  }, [options, showTempFeedback]);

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

  return {
    shelf,
    isDragOverBar,
    isBusy,
    feedbackMsg,
    errorMsg,
    pickFiles,
    removeItem,
    clearShelf,
    openItem,
    revealItem,
    copyFilesToClipboard,
    createZipArchive,
  };
}
