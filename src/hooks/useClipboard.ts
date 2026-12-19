import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ClipboardStatePayload } from "../types/plugins";

const EMPTY_CLIPBOARD_STATE: ClipboardStatePayload = {
  trackingEnabled: true,
  saveImages: true,
  maxItems: 20,
  items: [],
};

export function useClipboard() {
  const [clipboard, setClipboard] = useState<ClipboardStatePayload>(
    EMPTY_CLIPBOARD_STATE
  );
  const [feedbackId, setFeedbackId] = useState<string | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<ClipboardStatePayload>("get_clipboard_state")
      .then(setClipboard)
      .catch(console.error);

    listen<ClipboardStatePayload>("clipboard:update", (event) => {
      setClipboard(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const triggerItem = useCallback(async (id: string, autoPaste: boolean) => {
    try {
      const updated = await invoke<ClipboardStatePayload>(
        "paste_clipboard_item",
        {
          id,
          autoPaste,
        }
      );
      setClipboard(updated);
      setFeedbackId(id);
      window.setTimeout(() => {
        setFeedbackId((cur) => (cur === id ? null : cur));
      }, 1400);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const togglePin = useCallback((id: string) => {
    invoke<ClipboardStatePayload>("toggle_pin_clipboard_item", { id })
      .then(setClipboard)
      .catch(console.error);
  }, []);

  const deleteItem = useCallback((id: string) => {
    invoke<ClipboardStatePayload>("delete_clipboard_item", { id })
      .then(setClipboard)
      .catch(console.error);
  }, []);

  const clearHistory = useCallback((includePinned = false) => {
    invoke<ClipboardStatePayload>("clear_clipboard_history", { includePinned })
      .then(setClipboard)
      .catch(console.error);
  }, []);

  const setTracking = useCallback((enabled: boolean) => {
    invoke<ClipboardStatePayload>("set_clipboard_tracking", { enabled })
      .then(setClipboard)
      .catch(console.error);
  }, []);

  const setSaveImages = useCallback((enabled: boolean) => {
    invoke<ClipboardStatePayload>("set_clipboard_save_images", { enabled })
      .then(setClipboard)
      .catch(console.error);
  }, []);

  const setMaxItems = useCallback((maxItems: number) => {
    invoke<ClipboardStatePayload>("set_clipboard_max_items", { maxItems })
      .then(setClipboard)
      .catch(console.error);
  }, []);

  return {
    clipboard,
    feedbackId,
    triggerItem,
    togglePin,
    deleteItem,
    clearHistory,
    setTracking,
    setSaveImages,
    setMaxItems,
  };
}
