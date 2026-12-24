import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { NewsBundlePayload, NewsPreferences } from "../types/plugins";

const EMPTY_NEWS_BUNDLE: NewsBundlePayload = {
  articles: [],
  episodes: {},
  errors: {},
  fetchedAtUnix: 0,
};

export function useNews(prefs: NewsPreferences) {
  const [bundle, setBundle] = useState<NewsBundlePayload>(EMPTY_NEWS_BUNDLE);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const prefsRef = useRef<NewsPreferences>(prefs);
  prefsRef.current = prefs;
  const mountedRef = useRef<boolean>(true);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async (forceRefresh = false) => {
    if (inFlightRef.current && !forceRefresh) return;
    inFlightRef.current = true;
    setIsLoading(true);
    setErrorMsg(null);
    const current = prefsRef.current;
    try {
      const res = await invoke<NewsBundlePayload>("fetch_news_bundle", {
        feeds: current.feeds.map((f) => ({
          id: f.id,
          name: f.name,
          url: f.url,
          enabled: f.enabled,
        })),
        audioSources: current.audioSources.map((a) => ({
          id: a.id,
          name: a.name,
          kind: a.kind,
          url: a.url,
          enabled: a.enabled,
        })),
        maxItemsPerFeed: current.maxItemsPerFeed,
        forceRefresh,
      });
      if (!mountedRef.current) return;
      setBundle(res ?? EMPTY_NEWS_BUNDLE);
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(String(err));
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return {
    bundle,
    isLoading,
    errorMsg,
    refresh,
  };
}
