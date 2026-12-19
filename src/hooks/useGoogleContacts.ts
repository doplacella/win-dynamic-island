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
  truncated: false,
};

export function useGoogleContacts() {
  const [contacts, setContacts] = useState<GoogleContactsPayload>(EMPTY_CONTACTS);
  const [isRefreshingContacts, setIsRefreshingContacts] = useState(false);
  const inFlightRef = useRef(false);

  const refreshContacts = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsRefreshingContacts(true);
    try {
      const updated = await invoke<GoogleContactsPayload>(
        "refresh_google_contacts"
      );
      if (updated) {
        setContacts(updated);
      }
    } catch (err) {
      setContacts((prev) => ({
        ...prev,
        contactsError: String(err),
      }));
    } finally {
      inFlightRef.current = false;
      setIsRefreshingContacts(false);
    }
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
