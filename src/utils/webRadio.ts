import { emit } from "@tauri-apps/api/event";
import type { WebRadioPreferences } from "../types/plugins";
import { DEFAULT_WEBRADIO_PREFS, mergeWebRadioPrefs } from "./webRadioCore";

export {
  DEFAULT_ITALIAN_RADIOS,
  DEFAULT_WEBRADIO_PREFS,
  RADIO_ACCENT_PALETTE,
  applyTvItaliaIconsToStations,
  buildStationFromCatalogItem,
  buildWaterfallCandidateQueue,
  enqueueFallbackUrlsHttpsFirst,
  enqueueHttpsFallbackUrls,
  filterHttpsRadioBrowserUrls,
  prioritizeStreamUrlsHttpsFirst,
  formatCatalogCacheAge,
  isHttpsStreamUrl,
  isLoopbackStreamUrl,
  makeStationShortCode,
  matchTvItaliaIcon,
  mergeBackgroundRadioUrls,
  mergeWebRadioPrefs,
  normalizeStationName,
  sanitizeFallbackUrls,
} from "./webRadioCore";

export const WEBRADIO_PREFS_KEY = "wdi_webradio_prefs_v1";

export function loadWebRadioPrefs(): WebRadioPreferences {
  try {
    const raw = localStorage.getItem(WEBRADIO_PREFS_KEY);
    if (!raw) return DEFAULT_WEBRADIO_PREFS;
    const parsed: unknown = JSON.parse(raw);
    return mergeWebRadioPrefs(parsed);
  } catch {
    return DEFAULT_WEBRADIO_PREFS;
  }
}

export function saveWebRadioPrefs(next: WebRadioPreferences): void {
  localStorage.setItem(WEBRADIO_PREFS_KEY, JSON.stringify(next));
  emit("settings:prefs-updated", { key: WEBRADIO_PREFS_KEY }).catch(() => {});
}
