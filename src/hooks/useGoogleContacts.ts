import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { GoogleContactsPayload } from "../types/plugins";

const EMPTY_CONTACTS: GoogleContactsPayload = {
  authenticated: false,
  hasContactsAccess: true,
  contactsError: null,
  lastSyncUnix: 0,
  items: [],
};

export function useGoogleContacts() {
  const [contacts, setContacts] = useState<GoogleContactsPayload>(EMPTY_CONTACTS);
  const [isRefreshingContacts, setIsRefreshingContacts] = useState(false);
  const timerRef = useRef<number | null>(null);

  const refreshContacts = useCallback(() => {
    setIsRefreshingContacts(true);
    invoke("refresh_google_contacts")
      .catch(console.error)
      .finally(() => {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setIsRefreshingContacts(false);
          timerRef.current = null;
        }, 700);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    invoke<GoogleContactsPayload>("get_google_contacts_state")
      .then((state) => {
        if (!cancelled && state) {
          setContacts(state);
        }
      })
      .catch(console.error);

    listen<GoogleContactsPayload>("google:contacts-update", (event) => {
      if (cancelled) return;
      setContacts(event.payload);
      setIsRefreshingContacts(false);
    }).then((fn) => {
      if (cancelled) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const openContactAction = useCallback(
    (scheme: "whatsapp" | "mailto" | "tel", value: string) => {
      if (!value.trim()) return;
      invoke("open_contact_action", { scheme, value }).catch(console.error);
    },
    []
  );

  return {
    contacts,
    isRefreshingContacts,
    refreshContacts,
    openContactAction,
  };
}
