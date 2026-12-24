import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

const sessionIconCache = new Map<string, string>();

export function useLauncherIcons(paths: string[]): Record<string, string> {
  const pathKey = useMemo(() => {
    const unique = Array.from(
      new Set(paths.map((p) => p.trim()).filter(Boolean))
    );
    unique.sort();
    return unique.join("\n");
  }, [paths]);

  const missingRef = useRef<Set<string>>(new Set());
  const [icons, setIcons] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const p of paths) {
      const hit = sessionIconCache.get(p.trim());
      if (hit) initial[p] = hit;
    }
    return initial;
  });

  useEffect(() => {
    if (!pathKey) return;
    const requested = pathKey.split("\n").filter(Boolean);
    const immediate: Record<string, string> = {};
    const toFetch: string[] = [];

    for (const p of requested) {
      const cached = sessionIconCache.get(p);
      if (cached) {
        immediate[p] = cached;
      } else if (!missingRef.current.has(p)) {
        toFetch.push(p);
      }
    }

    if (Object.keys(immediate).length > 0) {
      setIcons((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [k, v] of Object.entries(immediate)) {
          if (next[k] !== v) {
            next[k] = v;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    if (toFetch.length === 0) return;

    let cancelledRef = { current: false };
    const loadBatches = async () => {
      const BATCH_SIZE = 32;
      for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
        if (cancelledRef.current) return;
        const batch = toFetch.slice(i, i + BATCH_SIZE);
        try {
          const res = await invoke<Record<string, string | null>>(
            "get_launcher_icons",
            { paths: batch }
          );
          if (cancelledRef.current || !res) return;
          const updates: Record<string, string> = {};
          for (const p of batch) {
            const val = res[p];
            if (typeof val === "string" && val.startsWith("data:image/")) {
              sessionIconCache.set(p, val);
              updates[p] = val;
            } else {
              missingRef.current.add(p);
            }
          }
          if (Object.keys(updates).length > 0) {
            setIcons((prev) => ({ ...prev, ...updates }));
          }
        } catch {
          for (const p of batch) {
            missingRef.current.add(p);
          }
        }
      }
    };
    void loadBatches();

    return () => {
      cancelledRef.current = true;
    };
  }, [pathKey]);

  return icons;
}
