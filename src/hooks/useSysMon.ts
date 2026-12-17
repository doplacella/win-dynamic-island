import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { SysMonPayload } from "../types/plugins";

const HISTORY_LEN = 28;

export function useSysMon() {
  const [sysmon, setSysmon] = useState<SysMonPayload | null>(null);
  const [killError, setKillError] = useState<string | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>(() =>
    new Array(HISTORY_LEN).fill(0)
  );
  const [ramHistory, setRamHistory] = useState<number[]>(() =>
    new Array(HISTORY_LEN).fill(0)
  );

  const pushSample = useCallback((payload: SysMonPayload | null) => {
    if (!payload) return;
    setCpuHistory((prev) => [
      ...prev.slice(-(HISTORY_LEN - 1)),
      payload.cpuPercent,
    ]);
    setRamHistory((prev) => [
      ...prev.slice(-(HISTORY_LEN - 1)),
      payload.ramPercent,
    ]);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<SysMonPayload | null>("get_sysmon_state")
      .then((res) => {
        setSysmon(res);
        pushSample(res);
      })
      .catch(console.error);

    listen<SysMonPayload>("sysmon:update", (event) => {
      setSysmon(event.payload);
      pushSample(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [pushSample]);

  const terminateProcess = useCallback(async (pid: number) => {
    try {
      setKillError(null);
      await invoke("kill_process", { pid });
      setSysmon((prev) =>
        prev
          ? {
              ...prev,
              topCpuProcesses: prev.topCpuProcesses.filter((p) => p.pid !== pid),
              topRamProcesses: prev.topRamProcesses.filter((p) => p.pid !== pid),
            }
          : prev
      );
    } catch (err) {
      setKillError(String(err));
    }
  }, []);

  return { sysmon, cpuHistory, ramHistory, killError, terminateProcess };
}
