import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { WhatsAppStatePayload } from "../types/plugins";

const EMPTY_WHATSAPP_STATE: WhatsAppStatePayload = {
  unreadCount: 0,
  totalCount: 0,
  whatsappInstalled: false,
  isRunning: false,
  items: [],
};

export function useWhatsApp() {
  const [whatsapp, setWhatsapp] =
    useState<WhatsAppStatePayload>(EMPTY_WHATSAPP_STATE);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastFocusRefreshRef = useRef<number>(Date.now());

  const refreshWhatsApp = useCallback(() => {
    setIsRefreshing(true);
    invoke<WhatsAppStatePayload>("refresh_whatsapp")
      .then(setWhatsapp)
      .catch(console.error)
      .finally(() => {
        window.setTimeout(() => setIsRefreshing(false), 350);
      });
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<WhatsAppStatePayload>("get_whatsapp_state")
      .then(setWhatsapp)
      .catch(console.error);

    listen<WhatsAppStatePayload>("whatsapp:update", (event) => {
      setWhatsapp(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        const now = Date.now();
        if (now - lastFocusRefreshRef.current >= 15_000) {
          lastFocusRefreshRef.current = now;
          invoke<WhatsAppStatePayload>("refresh_whatsapp")
            .then(setWhatsapp)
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

  const markAsRead = useCallback((id: string) => {
    invoke<WhatsAppStatePayload>("whatsapp_mark_read", { id })
      .then(setWhatsapp)
      .catch(console.error);
  }, []);

  const markAllAsRead = useCallback(() => {
    invoke<WhatsAppStatePayload>("whatsapp_mark_all_read")
      .then(setWhatsapp)
      .catch(console.error);
  }, []);

  const clearAll = useCallback(() => {
    invoke<WhatsAppStatePayload>("whatsapp_clear_all")
      .then(setWhatsapp)
      .catch(console.error);
  }, []);

  const openWhatsApp = useCallback((messageId: string | null = null) => {
    invoke("open_whatsapp_app", { messageId }).catch(console.error);
  }, []);

  return {
    whatsapp,
    isRefreshing,
    refreshWhatsApp,
    markAsRead,
    markAllAsRead,
    clearAll,
    openWhatsApp,
  };
}
