import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ScreenshotStatePayload } from "../types/plugins";

const EMPTY_SCREENSHOT_STATE: ScreenshotStatePayload = {
  folderPath: "",
  items: [],
};

export function useScreenshots() {
  const [screenshots, setScreenshots] = useState<ScreenshotStatePayload>(
    EMPTY_SCREENSHOT_STATE
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [folderError, setFolderError] = useState<string | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<ScreenshotStatePayload>("get_screenshot_state")
      .then(setScreenshots)
      .catch(console.error);

    listen<ScreenshotStatePayload>("screenshot:update", (event) => {
      setScreenshots(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const refreshScreenshots = useCallback(() => {
    invoke<ScreenshotStatePayload>("refresh_screenshots")
      .then(setScreenshots)
      .catch(console.error);
  }, []);

  const setCustomFolder = useCallback(async (folder: string | null) => {
    try {
      setFolderError(null);
      const updated = await invoke<ScreenshotStatePayload>(
        "set_screenshot_folder",
        { folder }
      );
      setScreenshots(updated);
    } catch (err) {
      setFolderError(String(err));
    }
  }, []);

  const captureNow = useCallback(() => {
    invoke("trigger_screenshot_capture").catch(console.error);
  }, []);

  const openFile = useCallback((filePath: string) => {
    invoke("open_screenshot_file", { filePath }).catch(console.error);
  }, []);

  const deleteFile = useCallback(async (filePath: string) => {
    try {
      const updated = await invoke<ScreenshotStatePayload>(
        "delete_screenshot_file",
        { filePath }
      );
      setScreenshots(updated);
    } catch (err) {
      setFolderError(String(err));
    }
  }, []);

  const openFolder = useCallback(() => {
    invoke("open_screenshots_folder").catch(console.error);
  }, []);

  const copyToClipboard = useCallback(async (id: string, filePath: string) => {
    try {
      await invoke("copy_screenshot_to_clipboard", { filePath });
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1600);
    } catch (err) {
      console.error(err);
    }
  }, []);

  return {
    screenshots,
    copiedId,
    folderError,
    refreshScreenshots,
    setCustomFolder,
    captureNow,
    openFile,
    deleteFile,
    openFolder,
    copyToClipboard,
  };
}
