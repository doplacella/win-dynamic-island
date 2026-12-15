import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { SysMonPayload } from "../types/plugins";

export function useSysMon() {
  const [sysmon, setSysmon] = useState<SysMonPayload | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<SysMonPayload | null>("get_sysmon_state")
      .then(setSysmon)
      .catch(console.error);

    listen<SysMonPayload>("sysmon:update", (event) => {
      setSysmon(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return { sysmon };
}
