import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CalendarEventItem, CreateCalendarEventInput, GoogleWorkspacePayload, UpdateCalendarEventInput } from "../types/plugins";

const EMPTY_GOOGLE_STATE: GoogleWorkspacePayload = {
  authenticated: false,
  canWriteCalendar: true,
  hasClientCredentials: false,
  configuredClientIdPreview: null,
  configuredProjectNumber: null,
  credentialsSource: null,
  credentialsSourceLabel: null,
  hasLocalOverride: false,
  tokenProjectNumber: null,
  email: null,
  pictureUrl: null,
  displayName: null,
  authInProgress: false,
  lastError: null,
  events: [],
  calendars: [],
  enabledCalendarIds: null,
  hasCalendarListAccess: true,
  recentFiles: [],
  driveError: null,
  sharedDrives: [],
  sharedDrivesCount: 0,
  sharedDrivesError: null,
  unreadMailCount: 0,
  hasGmailAccess: false,
  gmailError: null,
};

export function useGoogleWorkspace() {
  const [google, setGoogle] = useState<GoogleWorkspacePayload>(EMPTY_GOOGLE_STATE);
  const [isSyncing, setIsSyncing] = useState(false);
  const lastFocusRefreshRef = useRef<number>(Date.now());

  const refreshGoogle = useCallback(() => {
    setIsSyncing(true);
    invoke("refresh_google")
      .catch(console.error)
      .finally(() => {
        window.setTimeout(() => setIsSyncing(false), 600);
      });
  }, []);

  const syncSharedDriveFilter = useCallback(
    (
      includeSharedDrives: boolean,
      enabledSharedDriveIds: string[] | null
    ) => {
      setIsSyncing(true);
      invoke("set_google_shared_drive_filter", {
        includeSharedDrives,
        enabledSharedDriveIds,
      })
        .catch(console.error)
        .finally(() => {
          window.setTimeout(() => setIsSyncing(false), 600);
        });
    },
    []
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<GoogleWorkspacePayload>("get_google_state")
      .then((state) => {
        setGoogle(state);
        if (state.authenticated) {
          invoke("refresh_google").catch(() => {});
        }
      })
      .catch(console.error);

    listen<GoogleWorkspacePayload>("google:update", (event) => {
      setGoogle(event.payload);
      setIsSyncing(false);
    }).then((fn) => {
      unlisten = fn;
    });

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        const now = Date.now();
        if (now - lastFocusRefreshRef.current >= 30_000) {
          lastFocusRefreshRef.current = now;
          invoke("refresh_google").catch(() => {});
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

  const saveCredentialsAndConnect = useCallback(
    async (clientId: string, clientSecret: string) => {
      try {
        await invoke("save_google_credentials", {
          clientId,
          clientSecret: clientSecret || null,
        });
        await invoke("start_google_oauth");
      } catch (err) {
        setGoogle((prev) => ({ ...prev, lastError: String(err) }));
      }
    },
    []
  );

  const connectGoogle = useCallback(() => {
    invoke("start_google_oauth").catch((err) => {
      setGoogle((prev) => ({ ...prev, lastError: String(err) }));
    });
  }, []);

  const disconnectGoogle = useCallback(() => {
    invoke("google_logout").catch(console.error);
  }, []);

  const resetLocalCredentials = useCallback(async () => {
    try {
      await invoke("reset_google_local_credentials");
    } catch (err) {
      setGoogle((prev) => ({ ...prev, lastError: String(err) }));
    }
  }, []);

  const openUrl = useCallback((url: string | null) => {
    if (!url) return;
    invoke("open_browser_url", { url }).catch(console.error);
  }, []);

  const createCalendarEvent = useCallback(
    async (input: CreateCalendarEventInput): Promise<CalendarEventItem> => {
      const created = await invoke<CalendarEventItem>(
        "create_google_calendar_event",
        { input }
      );
      return created;
    },
    []
  );

  const updateCalendarEvent = useCallback(
    async (input: UpdateCalendarEventInput): Promise<CalendarEventItem> => {
      const updated = await invoke<CalendarEventItem>(
        "update_google_calendar_event",
        { input }
      );
      return updated;
    },
    []
  );

  const syncCalendarFilter = useCallback((enabledCalendarIds: string[] | null) => {
    setIsSyncing(true);
    invoke("set_google_calendar_filter", {
      enabledCalendarIds,
    })
      .catch(console.error)
      .finally(() => {
        window.setTimeout(() => setIsSyncing(false), 600);
      });
  }, []);

  const deleteCalendarEvent = useCallback(
    async (eventId: string, calendarId?: string | null): Promise<void> => {
      await invoke("delete_google_calendar_event", {
        eventId,
        calendarId: calendarId ?? null,
      });
    },
    []
  );

  return {
    google,
    isSyncing,
    saveCredentialsAndConnect,
    connectGoogle,
    disconnectGoogle,
    resetLocalCredentials,
    refreshGoogle,
    syncSharedDriveFilter,
    syncCalendarFilter,
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    openUrl,
  };
}
