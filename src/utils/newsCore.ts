import type {
  NewsArticleItem,
  NewsAudioEpisode,
  NewsAudioSource,
  NewsFeedSource,
  NewsPreferences,
  TvItaliaIconEntry,
  WebRadioStation,
} from "../types/plugins";

export const DEFAULT_NEWS_FEEDS: NewsFeedSource[] = [
  {
    id: "ansa-top",
    name: "ANSA",
    url: "https://www.ansa.it/sito/ansait_rss.xml",
    enabled: true,
  },
  {
    id: "sky-tg24",
    name: "Sky TG24",
    url: "https://tg24.sky.it/rss/tg24.xml",
    enabled: true,
  },
  {
    id: "rai-news",
    name: "Rai News",
    url: "https://www.rainews.it/rss/ultimora",
    enabled: true,
  },
  {
    id: "ansa-cronaca",
    name: "ANSA Cronaca",
    url: "https://www.ansa.it/sito/notizie/cronaca/cronaca_rss.xml",
    enabled: false,
  },
  {
    id: "ansa-tech",
    name: "ANSA Tech",
    url: "https://www.ansa.it/canale_tecnologia/notizie/tecnologia_rss.xml",
    enabled: false,
  },
  {
    id: "rai-tutti",
    name: "Rai News Tutti",
    url: "https://www.rainews.it/rss/tutti",
    enabled: false,
  },
];

export const DEFAULT_NEWS_AUDIO_SOURCES: NewsAudioSource[] = [
  {
    id: "gr-sky-tg24",
    name: "Sky TG24",
    shortLabel: "SKY",
    kind: "podcast",
    url: "https://www.spreaker.com/show/4311383/episodes/feed",
    accentHex: "#0284c7",
    enabled: true,
  },
  {
    id: "gr-ansa-daily",
    name: "ANSA Daily",
    shortLabel: "ANSA",
    kind: "podcast",
    url: "https://www.spreaker.com/show/6929533/episodes/feed",
    accentHex: "#0f766e",
    enabled: true,
  },
  {
    id: "gr-rai-1",
    name: "RAI GR1",
    shortLabel: "GR1",
    kind: "podcast",
    url: "https://giuliomagnifico.github.io/raiplaysound-feed/rss/programmi/gr1.xml",
    accentHex: "#1d4ed8",
    enabled: true,
  },
  {
    id: "gr-rai-2",
    name: "RAI GR2",
    shortLabel: "GR2",
    kind: "podcast",
    url: "https://giuliomagnifico.github.io/raiplaysound-feed/rss/programmi/gr2.xml",
    accentHex: "#2563eb",
    enabled: true,
  },
  {
    id: "gr-rai-3",
    name: "RAI GR3",
    shortLabel: "GR3",
    kind: "podcast",
    url: "https://giuliomagnifico.github.io/raiplaysound-feed/rss/programmi/gr3.xml",
    accentHex: "#4f46e5",
    enabled: true,
  },
  {
    id: "live-rai-radio1",
    name: "Rai Radio 1",
    shortLabel: "R1",
    kind: "live",
    url: "http://icestreaming.rai.it/1.mp3",
    accentHex: "#0369a1",
    enabled: true,
  },
  {
    id: "live-radio-capital",
    name: "Radio Capital",
    shortLabel: "CAP",
    kind: "live",
    url: "https://4c4b867c89244861ac216426883d1ad0.msvdn.net/radiocapital/radiocapital/play1.m3u8",
    accentHex: "#dc2626",
    enabled: true,
  },
  {
    id: "live-radio-italia",
    name: "Radio Italia",
    shortLabel: "RI",
    kind: "live",
    url: "https://radioitaliasmi.akamaized.net/hls/live/2093120/RISMI/master.m3u8",
    accentHex: "#16a34a",
    enabled: true,
  },
];

export const DEFAULT_NEWS_PREFS_VALUE: NewsPreferences = {
  feeds: DEFAULT_NEWS_FEEDS,
  audioSources: DEFAULT_NEWS_AUDIO_SOURCES,
  maxItemsPerFeed: 6,
  showExcerpt: true,
};

export function isValidNewsHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000\r\n]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function makeNewsItemId(prefix: string, label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `${prefix}-${slug || "custom"}`;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeNewsPrefs(raw: unknown): NewsPreferences {
  if (!isPlainRecord(raw)) {
    return {
      feeds: DEFAULT_NEWS_FEEDS.map((f) => ({ ...f })),
      audioSources: DEFAULT_NEWS_AUDIO_SOURCES.map((a) => ({ ...a })),
      maxItemsPerFeed: DEFAULT_NEWS_PREFS_VALUE.maxItemsPerFeed,
      showExcerpt: DEFAULT_NEWS_PREFS_VALUE.showExcerpt,
    };
  }

  const rawFeeds = Array.isArray(raw.feeds) ? raw.feeds : null;
  const seenFeeds = new Set<string>();
  const feeds: NewsFeedSource[] = [];
  if (rawFeeds) {
    for (const entry of rawFeeds) {
      if (!isPlainRecord(entry)) continue;
      const id = typeof entry.id === "string" ? entry.id.trim() : "";
      const name = typeof entry.name === "string" ? entry.name.trim().slice(0, 32) : "";
      const url = typeof entry.url === "string" ? entry.url.trim() : "";
      const enabled = typeof entry.enabled === "boolean" ? entry.enabled : true;
      if (!id || !name || !isValidNewsHttpUrl(url) || seenFeeds.has(id)) continue;
      seenFeeds.add(id);
      feeds.push({ id, name, url, enabled });
      if (feeds.length >= 12) break;
    }
  }

  const rawAudio = Array.isArray(raw.audioSources) ? raw.audioSources : null;
  const seenAudio = new Set<string>();
  const audioSources: NewsAudioSource[] = [];
  if (rawAudio) {
    for (const entry of rawAudio) {
      if (!isPlainRecord(entry)) continue;
      const id = typeof entry.id === "string" ? entry.id.trim() : "";
      const name = typeof entry.name === "string" ? entry.name.trim().slice(0, 32) : "";
      const url = typeof entry.url === "string" ? entry.url.trim() : "";
      const kind = entry.kind === "live" ? "live" : "podcast";
      const enabled = typeof entry.enabled === "boolean" ? entry.enabled : true;
      const shortLabelRaw =
        typeof entry.shortLabel === "string" ? entry.shortLabel.trim().toUpperCase().slice(0, 4) : "";
      const shortLabel = shortLabelRaw || name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "GR";
      const accentHex =
        typeof entry.accentHex === "string" && /^#[0-9a-fA-F]{6}$/.test(entry.accentHex.trim())
          ? entry.accentHex.trim()
          : "#0284c7";
      if (!id || !name || !isValidNewsHttpUrl(url) || seenAudio.has(id)) continue;
      seenAudio.add(id);
      audioSources.push({ id, name, shortLabel, kind, url, accentHex, enabled });
      if (audioSources.length >= 12) break;
    }
  }

  const rawMax = typeof raw.maxItemsPerFeed === "number" ? Math.round(raw.maxItemsPerFeed) : 6;
  const maxItemsPerFeed = Number.isFinite(rawMax) ? Math.min(12, Math.max(2, rawMax)) : 6;
  const showExcerpt = typeof raw.showExcerpt === "boolean" ? raw.showExcerpt : true;

  return {
    feeds: feeds.length > 0 ? feeds : DEFAULT_NEWS_FEEDS.map((f) => ({ ...f })),
    audioSources:
      audioSources.length > 0
        ? audioSources
        : DEFAULT_NEWS_AUDIO_SOURCES.map((a) => ({ ...a })),
    maxItemsPerFeed,
    showExcerpt,
  };
}

export function filterNewsArticles(
  articles: NewsArticleItem[],
  sourceFilterId: string,
  query: string
): NewsArticleItem[] {
  const q = query.trim().toLowerCase();
  return articles.filter((item) => {
    if (sourceFilterId !== "all" && item.sourceId !== sourceFilterId) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.sourceName.toLowerCase().includes(q)
    );
  });
}

export function formatNewsRelativeTime(
  publishedUnix: number,
  nowUnixSec: number = Math.floor(Date.now() / 1000)
): string {
  if (!Number.isFinite(publishedUnix) || publishedUnix <= 0) return "";
  const diffSec = Math.max(0, Math.floor(nowUnixSec - publishedUnix));
  if (diffSec < 60) return "ora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "ieri";
  return `${diffDays}g`;
}

export function formatAudioDuration(durationSecs: number | null | undefined): string {
  if (durationSecs === null || durationSecs === undefined || !Number.isFinite(durationSecs) || durationSecs <= 0) {
    return "";
  }
  const safe = Math.floor(durationSecs);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

const NEWS_TVITALIA_PATH_HINTS: Record<string, string[]> = {
  "gr-sky-tg24": ["tvl/skytg24", "rdl/skytg24"],
  "gr-rai-1": ["rdl/rairadio1", "rdl/gr1", "tvl/rai1"],
  "gr-rai-2": ["rdl/rairadio2", "rdl/gr2", "tvl/rairadio2visual", "tvl/rai2"],
  "gr-rai-3": ["rdl/rairadio3", "rdl/gr3", "tvl/rai3"],
  "live-rai-radio1": ["rdl/rairadio1", "rdl/radio1", "tvl/rai1"],
  "live-radio-capital": ["rdl/capital", "rdl/radiocapital", "tvl/radiocapitaltv"],
  "live-radio-italia": ["rdl/italia", "rdl/radioitalia", "tvl/radioitaliatv"],
};

const NEWS_TO_WEBRADIO_ID: Record<string, string> = {
  "live-rai-radio1": "rai-radio-1",
  "live-radio-capital": "radio-capital",
  "live-radio-italia": "radio-italia",
};

function normalizeLogoToken(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function stripIconPathExtension(rawPath: string): string {
  return rawPath.trim().replace(/\\/g, "/").toLowerCase().replace(/\.[a-z0-9]+$/, "");
}

function pushUniqueValidUrl(target: string[], rawUrl: string | null | undefined): void {
  const trimmed = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!trimmed || !isValidNewsHttpUrl(trimmed) || target.includes(trimmed)) {
    return;
  }
  target.push(trimmed);
}

export function isSquarePhotoLogoUrl(rawUrl: string): boolean {
  return /\.(?:jpe?g)(?:$|[?#])/i.test(rawUrl.trim());
}

/**
 * Risolve in ordine di priorità i loghi/copertine reali per una tile News & GR:
 * 1. Copertina ufficiale `<itunes:image>` / `<image>` del feed podcast (GR/Sky/ANSA);
 * 2. `iconUrl` già associato alla stessa stazione in Web Radio;
 * 3. Cache locale `TVITALIA` tramite percorsi espliciti (priorità `RDL/` su `TVL/`)
 *    oppure corrispondenza esatta sul nome file per sorgenti personalizzate.
 */
export function resolveNewsSourceLogoCandidates(
  source: NewsAudioSource,
  episode?: NewsAudioEpisode | null,
  tvItaliaIcons: TvItaliaIconEntry[] = [],
  radioStations: WebRadioStation[] = []
): string[] {
  const candidates: string[] = [];

  if (source.kind === "podcast") {
    pushUniqueValidUrl(candidates, episode?.imageUrl);
  }

  const mappedRadioId = NEWS_TO_WEBRADIO_ID[source.id];
  const srcNameTok = normalizeLogoToken(source.name);
  if (radioStations.length > 0) {
    const matchedRadio = radioStations.find((st) => {
      if (st.id.startsWith("news:")) return false;
      if (mappedRadioId && st.id === mappedRadioId) return true;
      return source.kind === "live" && srcNameTok.length >= 3 && normalizeLogoToken(st.name) === srcNameTok;
    });
    if (matchedRadio) {
      pushUniqueValidUrl(candidates, matchedRadio.iconUrl);
    }
  }

  if (tvItaliaIcons.length > 0) {
    const hints = NEWS_TVITALIA_PATH_HINTS[source.id] ?? [];
    if (hints.length > 0) {
      for (const hint of hints) {
        const hit = tvItaliaIcons.find(
          (entry) => stripIconPathExtension(entry.path) === hint
        );
        if (hit) {
          pushUniqueValidUrl(candidates, hit.url);
        }
      }
    } else if (srcNameTok.length >= 3) {
      const strippedTokens = [srcNameTok, srcNameTok.replace(/^radio/, "")].filter(
        (t) => t.length >= 3
      );
      const sortedIcons = [...tvItaliaIcons].sort((a, b) => {
        const aIsRdl = a.path.toLowerCase().startsWith("rdl/") ? 0 : 1;
        const bIsRdl = b.path.toLowerCase().startsWith("rdl/") ? 0 : 1;
        return aIsRdl - bIsRdl;
      });
      for (const entry of sortedIcons) {
        const base = entry.name.replace(/\.[a-z0-9]+$/i, "");
        const stemTok = normalizeLogoToken(base);
        if (stemTok.length >= 3 && strippedTokens.includes(stemTok)) {
          pushUniqueValidUrl(candidates, entry.url);
        }
      }
    }
  }

  return candidates;
}

export function resolveNewsSourceLogoUrl(
  source: NewsAudioSource,
  episode?: NewsAudioEpisode | null,
  tvItaliaIcons: TvItaliaIconEntry[] = [],
  radioStations: WebRadioStation[] = []
): string | null {
  return (
    resolveNewsSourceLogoCandidates(source, episode, tvItaliaIcons, radioStations)[0] ??
    null
  );
}

export function buildNewsPlaybackStation(
  source: NewsAudioSource,
  episode?: NewsAudioEpisode | null,
  iconUrl?: string | null
): WebRadioStation | null {
  const resolvedUrl =
    source.kind === "podcast"
      ? episode?.audioUrl?.trim() || ""
      : source.url.trim();
  if (!isValidNewsHttpUrl(resolvedUrl)) {
    return null;
  }
  const safeIcon =
    typeof iconUrl === "string" && isValidNewsHttpUrl(iconUrl)
      ? iconUrl.trim()
      : null;
  return {
    id: `news:${source.id}`,
    name: source.name,
    shortCode: source.shortLabel,
    accentHex: source.accentHex,
    streamUrl: resolvedUrl,
    iconUrl: safeIcon,
    enabled: true,
    aliases: [],
    isCustomStream: true,
  };
}

export interface FiniteAudioProgress {
  clampedPosMs: number;
  elapsedSec: number;
  remainingSec: number;
  progressPct: number;
}

export function computeFiniteAudioProgress(
  positionMs: number,
  durationMs: number
): FiniteAudioProgress {
  const safeDurMs =
    Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
  const safePosMs =
    Number.isFinite(positionMs) && positionMs > 0 ? positionMs : 0;
  const clampedPosMs =
    safeDurMs > 0 ? Math.min(safeDurMs, safePosMs) : safePosMs;
  const elapsedSec = Math.floor(clampedPosMs / 1000);
  const remainingSec =
    safeDurMs > 0 ? Math.max(0, Math.ceil((safeDurMs - clampedPosMs) / 1000)) : 0;
  const progressPct =
    safeDurMs > 0 ? Math.min(100, (clampedPosMs / safeDurMs) * 100) : 0;
  return { clampedPosMs, elapsedSec, remainingSec, progressPct };
}

export function resolveFiniteSeekTargetSec(
  ratio: number,
  durationSec: number,
  seekableEndSec?: number | null
): number | null {
  if (!Number.isFinite(ratio) || !Number.isFinite(durationSec) || durationSec <= 0) {
    return null;
  }
  const clampedRatio = Math.min(1, Math.max(0, ratio));
  const rawTarget = clampedRatio * durationSec;
  const maxSec =
    typeof seekableEndSec === "number" &&
    Number.isFinite(seekableEndSec) &&
    seekableEndSec > 0
      ? Math.min(durationSec, seekableEndSec)
      : durationSec;
  return Math.min(maxSec, Math.max(0, rawTarget));
}
