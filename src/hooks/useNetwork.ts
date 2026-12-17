import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { NetworkPayload } from "../types/plugins";

const HISTORY_LEN = 28;

export function useNetwork(initialPingHost: string) {
  const [network, setNetwork] = useState<NetworkPayload | null>(null);
  const [dlHistory, setDlHistory] = useState<number[]>(() =>
    new Array(HISTORY_LEN).fill(0)
  );
  const [ulHistory, setUlHistory] = useState<number[]>(() =>
    new Array(HISTORY_LEN).fill(0)
  );

  const pushSample = useCallback((payload: NetworkPayload | null) => {
    if (!payload) return;
    setDlHistory((prev) => [
      ...prev.slice(-(HISTORY_LEN - 1)),
      payload.downloadBytesPerSec,
    ]);
    setUlHistory((prev) => [
      ...prev.slice(-(HISTORY_LEN - 1)),
      payload.uploadBytesPerSec,
    ]);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    if (initialPingHost.trim()) {
      invoke("set_network_ping_target", { target: initialPingHost.trim() }).catch(
        console.error
      );
    }

    invoke<NetworkPayload | null>("get_network_state")
      .then((res) => {
        setNetwork(res);
        pushSample(res);
      })
      .catch(console.error);

    listen<NetworkPayload>("network:update", (event) => {
      setNetwork(event.payload);
      pushSample(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [pushSample]);

  const setPingTarget = useCallback((target: string) => {
    if (!target.trim()) return;
    invoke("set_network_ping_target", { target: target.trim() }).catch(
      console.error
    );
  }, []);

  const resetSession = useCallback(() => {
    invoke("reset_network_session").catch(console.error);
  }, []);

  return { network, dlHistory, ulHistory, setPingTarget, resetSession };
}
