import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

const MAX_SESSION_CACHE_ENTRIES = 128;
const sessionIconCache = new Map<string, string>();
const sessionPreviewCache = new Map<string, string>();

function rememberCacheEntry(
  cache: Map<string, string>,
  key: string,
  value: string
): void {
  if (cache.size >= MAX_SESSION_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      cache.delete(oldest);
    }
  }
  cache.set(key, value);
}

export interface UseLauncherIconsOptions {
  includeImageThumbs?: boolean;
}

export function useLauncherIcons(
  paths: string[],
  options?: UseLauncherIconsOptions
): Record<string, string> {
  const includeImageThumbs = Boolean(options?.includeImageThumbs);

  const pathKey = useMemo(() => {
    const unique = Array.from(
      new Set(paths.map((p) => p.trim()).filter(Boolean))
    );
    unique.sort();
    return unique.join("\n");
  }, [paths]);

  const missingMapRef = useRef<{ icon: Set<string>; thumb: Set<string> }>({
    icon: new Set(),
    thumb: new Set(),
  });

  const [icons, setIcons] = useState<Record<string, string>>(() => {
    const cache = includeImageThumbs ? sessionPreviewCache : sessionIconCache;
    const initial: Record<string, string> = {};
    for (const p of paths) {
      const trimmed = p.trim();
      if (!trimmed) continue;
      const hit = cache.get(trimmed);
      if (hit) initial[trimmed] = hit;
    }
    return initial;
  });

  useEffect(() => {
    if (!pathKey) return;
    const cache = includeImageThumbs ? sessionPreviewCache : sessionIconCache;
    const missingSet = includeImageThumbs
      ? missingMapRef.current.thumb
      : missingMapRef.current.icon;
    const requested = pathKey.split("\n").filter(Boolean);
    const immediate: Record<string, string> = {};
    const toFetch: string[] = [];

    for (const p of requested) {
      const cached = cache.get(p);
      if (cached) {
        immediate[p] = cached;
      } else if (!missingSet.has(p)) {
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

    const cancelledRef = { current: false };
    const loadBatches = async () => {
      const BATCH_SIZE = 32;
      for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
        if (cancelledRef.current) return;
        const batch = toFetch.slice(i, i + BATCH_SIZE);
        try {
          const payload = includeImageThumbs
            ? { paths: batch, includeImageThumbs: true }
            : { paths: batch };
          const res = await invoke<Record<string, string | null>>(
            "get_launcher_icons",
            payload
          );
          if (cancelledRef.current || !res) return;
          const updates: Record<string, string> = {};
          for (const p of batch) {
            const val = res[p];
            if (typeof val === "string" && val.startsWith("data:image/")) {
              rememberCacheEntry(cache, p, val);
              updates[p] = val;
            } else {
              missingSet.add(p);
            }
          }
          if (Object.keys(updates).length > 0) {
            setIcons((prev) => ({ ...prev, ...updates }));
          }
        } catch {
          for (const p of batch) {
            missingSet.add(p);
          }
        }
      }
    };
    void loadBatches();

    return () => {
      cancelledRef.current = true;
    };
  }, [pathKey, includeImageThumbs]);

  return icons;
}
