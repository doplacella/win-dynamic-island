import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { RecentFilesStatePayload } from "../types/plugins";

const EMPTY_RECENT_FILES: RecentFilesStatePayload = {
  folderPath: "",
  items: [],
};

export function useRecentFiles() {
  const [recentFiles, setRecentFiles] =
    useState<RecentFilesStatePayload>(EMPTY_RECENT_FILES);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastFocusRefreshRef = useRef<number>(Date.now());

  const refreshRecentFiles = useCallback(() => {
    setIsRefreshing(true);
    invoke<RecentFilesStatePayload>("refresh_recent_files")
      .then(setRecentFiles)
      .catch(console.error)
      .finally(() => {
        window.setTimeout(() => setIsRefreshing(false), 350);
      });
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<RecentFilesStatePayload>("get_recent_files_state")
      .then(setRecentFiles)
      .catch(console.error);

    listen<RecentFilesStatePayload>("recent-files:update", (event) => {
      setRecentFiles(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        const now = Date.now();
        if (now - lastFocusRefreshRef.current >= 15_000) {
          lastFocusRefreshRef.current = now;
          invoke<RecentFilesStatePayload>("refresh_recent_files")
            .then(setRecentFiles)
            .catch(() => {});
        }
      }
    };

    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, []);

  const openFile = useCallback((filePath: string) => {
    if (!filePath) return;
    invoke("open_recent_file", { filePath }).catch(console.error);
  }, []);

  const openFileLocation = useCallback((filePath: string) => {
    if (!filePath) return;
    invoke("open_recent_file_location", { filePath }).catch(console.error);
  }, []);

  const openRecentFolder = useCallback(() => {
    invoke("open_windows_recent_folder").catch(console.error);
  }, []);

  return {
    recentFiles,
    isRefreshing,
    refreshRecentFiles,
    openFile,
    openFileLocation,
    openRecentFolder,
  };
}
