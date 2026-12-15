import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { NetworkPayload } from "../types/plugins";

export function useNetwork(initialPingHost: string) {
  const [network, setNetwork] = useState<NetworkPayload | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    if (initialPingHost.trim()) {
      invoke("set_network_ping_target", { target: initialPingHost.trim() }).catch(
        console.error
      );
    }

    invoke<NetworkPayload | null>("get_network_state")
      .then(setNetwork)
      .catch(console.error);

    listen<NetworkPayload>("network:update", (event) => {
      setNetwork(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const setPingTarget = useCallback((target: string) => {
    if (!target.trim()) return;
    invoke("set_network_ping_target", { target: target.trim() }).catch(
      console.error
    );
  }, []);

  const resetSession = useCallback(() => {
    invoke("reset_network_session").catch(console.error);
  }, []);

  return { network, setPingTarget, resetSession };
}
