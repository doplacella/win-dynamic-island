import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { LanShareStatusPayload } from "../types/plugins";

const EMPTY_STATUS: LanShareStatusPayload = {
  active: false,
  url: null,
  localIp: null,
  port: null,
  tokenPreview: null,
  expiresAtUnix: null,
  receivedCount: 0,
  sentCount: 0,
  sharedFileCount: 0,
  lastEvent: null,
};

interface LanShareFileReceivedEvent {
  fileName: string;
  filePath: string;
  sizeBytes: number;
}

export function useLanShare(options?: {
  onFileReceived?: (fileName: string) => void;
}) {
  const [status, setStatus] = useState<LanShareStatusPayload>(EMPTY_STATUS);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const onFileReceivedRef = useRef(options?.onFileReceived);
  onFileReceivedRef.current = options?.onFileReceived;

  const refreshStatus = useCallback(async () => {
    try {
      const res = await invoke<LanShareStatusPayload>("get_lan_share_status");
      setStatus(res);
    } catch {
      // Ignora errori transitori
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unlisteners: Array<() => void> = [];

    const register = async () => {
      const u1 = await listen<LanShareStatusPayload>("lan-share:update", (ev) => {
        if (!cancelled && ev.payload) {
          setStatus(ev.payload);
        }
      });
      if (cancelled) {
        u1();
        return;
      }
      unlisteners.push(u1);

      const u2 = await listen<LanShareFileReceivedEvent>(
        "lan-share:file-received",
        (ev) => {
          if (!cancelled && ev.payload?.fileName) {
            onFileReceivedRef.current?.(ev.payload.fileName);
          }
        }
      );
      if (cancelled) {
        u2();
        return;
      }
      unlisteners.push(u2);
    };

    void refreshStatus();
    register().catch(console.error);

    return () => {
      cancelled = true;
      for (const fn of unlisteners) fn();
    };
  }, [refreshStatus]);

  // Countdown leggero attivo solo durante una sessione Wi-Fi aperta (0% CPU a riposo)
  useEffect(() => {
    if (!status.active || !status.expiresAtUnix) {
      setRemainingSeconds(0);
      return;
    }

    const tick = () => {
      const left = Math.max(
        0,
        (status.expiresAtUnix ?? 0) - Math.floor(Date.now() / 1000)
      );
      setRemainingSeconds(left);
      if (left === 0) {
        void refreshStatus();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [status.active, status.expiresAtUnix, refreshStatus]);

  const startShare = useCallback(async (durationMinutes = 10) => {
    try {
      setErrorMsg(null);
      setIsBusy(true);
      const next = await invoke<LanShareStatusPayload>(
        "start_lan_share_session",
        { durationMinutes }
      );
      setStatus(next);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsBusy(false);
    }
  }, []);

  const stopShare = useCallback(async () => {
    try {
      setErrorMsg(null);
      setIsBusy(true);
      const next = await invoke<LanShareStatusPayload>(
        "stop_lan_share_session"
      );
      setStatus(next);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsBusy(false);
    }
  }, []);

  return {
    lanShareStatus: status,
    lanShareBusy: isBusy,
    lanShareError: errorMsg,
    lanShareRemainingSec: remainingSeconds,
    startLanShare: startShare,
    stopLanShare: stopShare,
    refreshLanShareStatus: refreshStatus,
  };
}
