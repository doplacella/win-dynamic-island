import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { GoogleWorkspacePayload } from "../types/plugins";

const EMPTY_GOOGLE_STATE: GoogleWorkspacePayload = {
  authenticated: false,
  hasClientCredentials: false,
  configuredClientIdPreview: null,
  email: null,
  authInProgress: false,
  lastError: null,
  events: [],
  recentFiles: [],
};

export function useGoogleWorkspace() {
  const [google, setGoogle] = useState<GoogleWorkspacePayload>(EMPTY_GOOGLE_STATE);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<GoogleWorkspacePayload>("get_google_state")
      .then(setGoogle)
      .catch(console.error);

    listen<GoogleWorkspacePayload>("google:update", (event) => {
      setGoogle(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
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

  const refreshGoogle = useCallback(() => {
    invoke("refresh_google").catch(console.error);
  }, []);

  const openUrl = useCallback((url: string | null) => {
    if (!url) return;
    invoke("open_browser_url", { url }).catch(console.error);
  }, []);

  return {
    google,
    saveCredentialsAndConnect,
    connectGoogle,
    disconnectGoogle,
    refreshGoogle,
    openUrl,
  };
}
