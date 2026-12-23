import type {
  TvItaliaIconEntry,
  WebRadioPreferences,
  WebRadioStation,
} from "../types/plugins";

export const DEFAULT_ITALIAN_RADIOS: WebRadioStation[] = [
  {
    id: "rai-radio-1",
    name: "RAI Radio 1",
    shortCode: "R1",
    accentHex: "#0054a6",
    streamUrl: "https://icestreaming.rai.it/1.mp3",
    iconUrl: null,
    enabled: true,
    aliases: ["rairadio1", "radio1", "rai radio 1", "rai1radio"],
  },
  {
    id: "rai-radio-2",
    name: "RAI Radio 2",
    shortCode: "R2",
    accentHex: "#d97706",
    streamUrl: "https://icestreaming.rai.it/2.mp3",
    iconUrl: null,
    enabled: true,
    aliases: ["rairadio2", "radio2", "rai radio 2", "rai2radio"],
  },
  {
    id: "rai-radio-3",
    name: "RAI Radio 3",
    shortCode: "R3",
    accentHex: "#0f766e",
    streamUrl: "https://icestreaming.rai.it/3.mp3",
    iconUrl: null,
    enabled: true,
    aliases: ["rairadio3", "radio3", "rai radio 3", "rai3radio"],
  },
  {
    id: "rtl-1025",
    name: "RTL 102.5",
    shortCode: "RTL",
    accentHex: "#e11d48",
    streamUrl: "https://streamingv2.shoutcast.com/rtl-1025",
    iconUrl: null,
    enabled: true,
    aliases: ["rtl1025", "rtl102.5", "rtl 102.5", "rtl"],
  },
  {
    id: "rds",
    name: "RDS",
    shortCode: "RDS",
    accentHex: "#dc2626",
    streamUrl: "https://icstream.rds.radio/rds",
    iconUrl: null,
    enabled: true,
    aliases: ["rds", "dimensionesuono", "rds100grandisuccessi"],
  },
  {
    id: "radio-deejay",
    name: "Radio Deejay",
    shortCode: "DJ",
    accentHex: "#ef4444",
    streamUrl: "",
    iconUrl: null,
    enabled: true,
    aliases: ["radiodeejay", "deejay", "radiodj"],
  },
  {
    id: "radio-105",
    name: "Radio 105",
    shortCode: "105",
    accentHex: "#ea580c",
    streamUrl: "https://icy.unitedradio.it/Radio105.mp3",
    iconUrl: null,
    enabled: true,
    aliases: ["radio105", "105", "radio 105"],
  },
  {
    id: "virgin-radio",
    name: "Virgin Radio",
    shortCode: "VR",
    accentHex: "#991b1b",
    streamUrl: "http://icecast.unitedradio.it/Virgin.mp3",
    iconUrl: null,
    enabled: true,
    aliases: ["virginradio", "virgin radio", "virgin"],
  },
  {
    id: "radio-italia",
    name: "Radio Italia",
    shortCode: "RI",
    accentHex: "#16a34a",
    streamUrl: "",
    iconUrl: null,
    enabled: true,
    aliases: ["radioitalia", "radio italia", "radioitaliasmi"],
  },
  {
    id: "r101",
    name: "R101",
    shortCode: "101",
    accentHex: "#2563eb",
    streamUrl: "https://icy.unitedradio.it/R101.mp3",
    iconUrl: null,
    enabled: true,
    aliases: ["r101", "radio101"],
  },
  {
    id: "radio-capital",
    name: "Radio Capital",
    shortCode: "CP",
    accentHex: "#4f46e5",
    streamUrl: "",
    iconUrl: null,
    enabled: false,
    aliases: ["radiocapital", "capital"],
  },
  {
    id: "radio-24",
    name: "Radio 24",
    shortCode: "24",
    accentHex: "#059669",
    streamUrl: "",
    iconUrl: null,
    enabled: false,
    aliases: ["radio24", "radio 24"],
  },
  {
    id: "m2o",
    name: "m2o",
    shortCode: "m2o",
    accentHex: "#7c3aed",
    streamUrl: "",
    iconUrl: null,
    enabled: false,
    aliases: ["m2o", "radiom2o", "m20", "radiom20"],
  },
  {
    id: "radio-kiss-kiss",
    name: "Radio Kiss Kiss",
    shortCode: "KK",
    accentHex: "#0284c7",
    streamUrl: "https://ice07.fluidstream.net/KissKiss.mp3",
    iconUrl: null,
    enabled: false,
    aliases: ["radiokisskiss", "kisskiss", "kiss kiss"],
  },
  {
    id: "radio-monte-carlo",
    name: "Radio Monte Carlo",
    shortCode: "RMC",
    accentHex: "#b45309",
    streamUrl: "https://icy.unitedradio.it/RMC.mp3",
    iconUrl: null,
    enabled: false,
    aliases: ["radiomontecarlo", "rmc", "montecarlo"],
  },
  {
    id: "radio-freccia",
    name: "Radiofreccia",
    shortCode: "RF",
    accentHex: "#dc2626",
    streamUrl: "https://streamingv2.shoutcast.com/radiofreccia",
    iconUrl: null,
    enabled: false,
    aliases: ["radiofreccia", "freccia"],
  },
  {
    id: "radio-zeta",
    name: "Radio Zeta",
    shortCode: "RZ",
    accentHex: "#db2777",
    streamUrl: "https://streamingv2.shoutcast.com/radiozeta",
    iconUrl: null,
    enabled: false,
    aliases: ["radiozeta", "zeta"],
  },
  {
    id: "radio-subasio",
    name: "Radio Subasio",
    shortCode: "SUB",
    accentHex: "#0d9488",
    streamUrl: "https://icy.unitedradio.it/Subasio.mp3",
    iconUrl: null,
    enabled: false,
    aliases: ["radiosubasio", "subasio"],
  },
  {
    id: "rai-isoradio",
    name: "RAI Isoradio",
    shortCode: "ISO",
    accentHex: "#1d4ed8",
    streamUrl: "https://icestreaming.rai.it/7.mp3",
    iconUrl: null,
    enabled: false,
    aliases: ["raiisoradio", "isoradio"],
  },
  {
    id: "radio-norba",
    name: "Radio Norba",
    shortCode: "RN",
    accentHex: "#15803d",
    streamUrl: "",
    iconUrl: null,
    enabled: false,
    aliases: ["radionorba", "norba"],
  },
];

export const DEFAULT_WEBRADIO_PREFS: WebRadioPreferences = {
  volumePercent: 75,
  stations: DEFAULT_ITALIAN_RADIOS,
};

function clampVolumePercent(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return 75;
  }
  return Math.max(0, Math.min(100, Math.round(raw)));
}

/**
 * Unisce in modo sicuro le preferenze Web Radio lette da storage con l'elenco
 * predefinito: preserva l'ordine utente, deduplica gli ID, ripristina gli alias
 * delle stazioni integrate, marca come `isCustom` quelle aggiunte e applica il
 * clamp `[0, 100]` al volume.
 */
export function mergeWebRadioPrefs(
  parsed: unknown,
  defaults: readonly WebRadioStation[] = DEFAULT_ITALIAN_RADIOS
): WebRadioPreferences {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      volumePercent: 75,
      stations: [...defaults],
    };
  }

  const obj = parsed as Partial<WebRadioPreferences>;
  const savedStations = Array.isArray(obj.stations) ? obj.stations : [];
  const defaultById = new Map<string, WebRadioStation>();
  for (const def of defaults) {
    defaultById.set(def.id, def);
  }

  const seenIds = new Set<string>();
  const merged: WebRadioStation[] = [];
  // Mantieni l'ordine salvato dall'utente evitando ID duplicati
  for (const s of savedStations) {
    if (!s || typeof s.id !== "string" || !s.id || seenIds.has(s.id)) continue;
    seenIds.add(s.id);
    const def = defaultById.get(s.id);
    const cleanedFallbacks = Array.isArray(s.fallbackUrls)
      ? sanitizeFallbackUrls(s.fallbackUrls)
      : def?.fallbackUrls
      ? sanitizeFallbackUrls(def.fallbackUrls)
      : [];
    const baseEntry: WebRadioStation = def
      ? {
          ...def,
          ...s,
          aliases: def.aliases,
        }
      : {
          ...s,
          aliases: Array.isArray(s.aliases) ? s.aliases : [],
          isCustom: true,
        };
    if (cleanedFallbacks.length > 0) {
      baseEntry.fallbackUrls = cleanedFallbacks;
    } else {
      delete baseEntry.fallbackUrls;
    }
    merged.push(baseEntry);
  }
  // Aggiungi eventuali nuove stazioni di default non ancora salvate
  for (const def of defaults) {
    if (!seenIds.has(def.id)) {
      merged.push(def);
    }
  }

  return {
    volumePercent: clampVolumePercent(obj.volumePercent),
    stations: merged,
  };
}

export function normalizeStationName(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,4}$/i, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Abbina un'icona reale letta da `maginetweb-arch/TVITALIA` alla stazione radio,
 * evitando falsi positivi (es. Rai 1 TV su RAI Radio 1).
 */
export function matchTvItaliaIcon(
  station: WebRadioStation,
  icons: TvItaliaIconEntry[]
): string | null {
  if (!icons.length) return null;

  const isRaiRadio = station.id.startsWith("rai-");
  const aliasNorms = Array.from(
    new Set(
      [station.name, ...station.aliases]
        .map(normalizeStationName)
        .filter((a) => a.length >= 2)
    )
  );

  let bestScore = 0;
  let bestUrl: string | null = null;

  for (const icon of icons) {
    const stemNorm = normalizeStationName(icon.name);
    const pathLow = icon.path.toLowerCase();
    if (!stemNorm) continue;

    let score = 0;
    for (const alias of aliasNorms) {
      if (stemNorm === alias) {
        score = Math.max(score, 120);
      } else if (alias.length >= 4 && stemNorm.includes(alias)) {
        const diff = Math.max(0, stemNorm.length - alias.length);
        score = Math.max(score, 90 - Math.min(35, diff * 3));
      } else if (alias.length >= 3 && stemNorm === `radio${alias}`) {
        score = Math.max(score, 110);
      } else if (
        alias.length >= 3 &&
        (stemNorm === `${alias}logo` || stemNorm === `${alias}radio`)
      ) {
        score = Math.max(score, 105);
      }
    }

    if (score === 0) continue;

    if (isRaiRadio && !pathLow.includes("radio") && !stemNorm.includes("radio")) {
      score -= 80;
    }
    if (pathLow.includes("radio")) {
      score += 25;
    }
    if (pathLow.includes("logo") || pathLow.includes("icon")) {
      score += 8;
    }
    if (pathLow.endsWith(".png")) {
      score += 4;
    } else if (pathLow.endsWith(".svg")) {
      score += 5;
    }
    // Penalizza varianti TV / Social quando cerchiamo la radio
    if (
      (pathLow.includes("social") || pathLow.includes("tv")) &&
      !station.name.toLowerCase().includes("tv")
    ) {
      score -= 18;
    }

    if (score > bestScore && score >= 65) {
      bestScore = score;
      bestUrl = icon.url;
    }
  }

  return bestUrl;
}

export function applyTvItaliaIconsToStations(
  stations: WebRadioStation[],
  icons: TvItaliaIconEntry[],
  overwriteExisting = false
): { updated: WebRadioStation[]; matchedCount: number } {
  let matchedCount = 0;
  const updated = stations.map((st) => {
    if (!overwriteExisting && st.iconUrl && st.iconUrl.trim()) {
      return st;
    }
    const matched = matchTvItaliaIcon(st, icons);
    if (matched) {
      matchedCount += 1;
      return { ...st, iconUrl: matched };
    }
    return st;
  });
  return { updated, matchedCount };
}


export const RADIO_ACCENT_PALETTE: readonly string[] = [
  "#0054a6",
  "#e11d48",
  "#dc2626",
  "#ea580c",
  "#d97706",
  "#16a34a",
  "#0d9488",
  "#0284c7",
  "#4f46e5",
  "#7c3aed",
  "#db2777",
];

export function makeStationShortCode(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.trim().slice(0, 3).toUpperCase() || "RAD";
}

export function formatCatalogCacheAge(
  updatedAtUnix: number,
  nowUnix: number = Math.floor(Date.now() / 1000)
): string {
  if (!Number.isFinite(updatedAtUnix) || updatedAtUnix <= 0) {
    return "mai";
  }
  const diffSec = Math.max(0, Math.floor(nowUnix - updatedAtUnix));
  if (diffSec < 60) return "adesso";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min fa`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours} h fa`;
  const days = Math.floor(hours / 24);
  return `${days} g fa`;
}

/**
 * Unisce gli URL risolti dalla directory Radio-Browser preservando sempre gli URL
 * impostati manualmente (`isCustomStream`). In modalità `onlyMissing` compila solo
 * gli slot con `streamUrl` vuoto.
 */
export function isLoopbackStreamUrl(url: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[\:\:1\])(?:\:|\/|$)/i.test(
    url.trim()
  );
}

export function isHttpsStreamUrl(url: string): boolean {
  const clean = url.trim();
  return /^https:\/\//i.test(clean) && !isLoopbackStreamUrl(clean);
}

export function sanitizeFallbackUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const clean = entry.trim();
    if (!clean || isLoopbackStreamUrl(clean)) continue;
    if (!/^https?:\/\//i.test(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Filtra rigorosamente i candidati provenienti dalle API Radio-Browser:
 * mantiene solo URL `https://` non di loopback, deduplicati case-insensitive.
 */
export function filterHttpsRadioBrowserUrls(
  urls: readonly (string | null | undefined)[]
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    if (typeof raw !== "string") continue;
    const clean = raw.trim();
    if (!clean || !isHttpsStreamUrl(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Costruisce la coda deterministica di failover waterfall:
 * 1. `primaryUrl` (se non vuoto e non escluso)
 * 2. `staticFallbacks` (`station.fallbackUrls`)
 * 3. `radioBrowserUrls` (filtrati rigorosamente a solo `https://`)
 */
export function buildWaterfallCandidateQueue(
  primaryUrl: string,
  staticFallbacks: readonly string[] = [],
  radioBrowserUrls: readonly string[] = [],
  excludeUrls: Iterable<string> = []
): string[] {
  const excluded = new Set<string>();
  for (const u of excludeUrls) {
    const clean = u.trim().toLowerCase();
    if (clean) excluded.add(clean);
  }

  const seen = new Set<string>();
  const queue: string[] = [];
  const pushUnique = (raw: string) => {
    const clean = raw.trim();
    if (!clean || isLoopbackStreamUrl(clean)) return;
    if (!/^https?:\/\//i.test(clean)) return;
    const key = clean.toLowerCase();
    if (excluded.has(key) || seen.has(key)) return;
    seen.add(key);
    queue.push(clean);
  };

  if (primaryUrl) {
    pushUnique(primaryUrl);
  }
  for (const u of sanitizeFallbackUrls(staticFallbacks)) {
    pushUnique(u);
  }
  for (const u of filterHttpsRadioBrowserUrls(radioBrowserUrls)) {
    pushUnique(u);
  }
  return queue;
}

/**
 * Accoda in fondo alla coda waterfall solo nuovi URL `https://` da Radio-Browser
 * non ancora presenti in coda né già tentati.
 */
export function enqueueHttpsFallbackUrls(
  existingQueue: readonly string[],
  incomingRadioBrowserUrls: readonly (string | null | undefined)[],
  triedUrls: Iterable<string> = []
): { nextQueue: string[]; addedCount: number } {
  const blocked = new Set<string>();
  const nextQueue: string[] = [];
  for (const u of existingQueue) {
    const clean = u.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!blocked.has(key)) {
      blocked.add(key);
      nextQueue.push(clean);
    }
  }
  for (const u of triedUrls) {
    const clean = u.trim().toLowerCase();
    if (clean) blocked.add(clean);
  }

  let addedCount = 0;
  for (const candidate of filterHttpsRadioBrowserUrls(incomingRadioBrowserUrls)) {
    const key = candidate.toLowerCase();
    if (blocked.has(key)) continue;
    blocked.add(key);
    nextQueue.push(candidate);
    addedCount += 1;
  }
  return { nextQueue, addedCount };
}

/**
 * Restituisce tutti gli URL HTTP/HTTPS validi non di loopback, deduplicati
 * case-insensitive, dando sempre priorità agli `https://` prima degli `http://`
 * (questi ultimi verranno riprodotti direttamente tramite proxy locale 127.0.0.1).
 */
export function prioritizeStreamUrlsHttpsFirst(
  urls: readonly (string | null | undefined)[]
): string[] {
  const seen = new Set<string>();
  const httpsOut: string[] = [];
  const httpOut: string[] = [];
  for (const raw of urls) {
    if (typeof raw !== "string") continue;
    const clean = raw.trim();
    if (!clean || isLoopbackStreamUrl(clean)) continue;
    if (!/^https?:\/\//i.test(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (isHttpsStreamUrl(clean)) {
      httpsOut.push(clean);
    } else {
      httpOut.push(clean);
    }
  }
  return [...httpsOut, ...httpOut];
}

/**
 * Accoda in fondo alla coda waterfall nuovi URL `https://` (prima) e `http://` (dopo,
 * riprodotti via proxy locale) non ancora presenti né già tentati.
 */
export function enqueueFallbackUrlsHttpsFirst(
  existingQueue: readonly string[],
  incomingRadioBrowserUrls: readonly (string | null | undefined)[],
  triedUrls: Iterable<string> = []
): { nextQueue: string[]; addedCount: number } {
  const blocked = new Set<string>();
  const nextQueue: string[] = [];
  for (const u of existingQueue) {
    const clean = u.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!blocked.has(key)) {
      blocked.add(key);
      nextQueue.push(clean);
    }
  }
  for (const u of triedUrls) {
    const clean = u.trim().toLowerCase();
    if (clean) blocked.add(clean);
  }

  let addedCount = 0;
  for (const candidate of prioritizeStreamUrlsHttpsFirst(incomingRadioBrowserUrls)) {
    const key = candidate.toLowerCase();
    if (blocked.has(key)) continue;
    blocked.add(key);
    nextQueue.push(candidate);
    addedCount += 1;
  }
  return { nextQueue, addedCount };
}

export function mergeBackgroundRadioUrls(
  stations: readonly WebRadioStation[],
  matches: ReadonlyArray<{ stationId: string; urlResolved: string }>,
  onlyMissing: boolean,
  httpsOnly = false
): { updated: WebRadioStation[]; updatedCount: number; skippedCustomCount: number } {
  const byId = new Map<string, string>();
  for (const m of matches) {
    const clean = (m.urlResolved ?? "").trim();
    if (m.stationId && clean && (!httpsOnly || isHttpsStreamUrl(clean))) {
      byId.set(m.stationId, clean);
    }
  }

  let updatedCount = 0;
  let skippedCustomCount = 0;
  const updated = stations.map((st) => {
    const resolved = byId.get(st.id);
    if (!resolved) return st;

    const currentUrl = st.streamUrl.trim();
    if (onlyMissing && currentUrl) {
      return st;
    }
    if (!onlyMissing && currentUrl && st.isCustomStream) {
      if (resolved !== currentUrl) {
        skippedCustomCount += 1;
      }
      return st;
    }
    if (resolved !== currentUrl) {
      updatedCount += 1;
      return { ...st, streamUrl: resolved };
    }
    return st;
  });

  return { updated, updatedCount, skippedCustomCount };
}

export function buildStationFromCatalogItem(
  item: { name: string; streamUrl: string; favicon: string | null },
  existingCount: number,
  tvItaliaIcons: TvItaliaIconEntry[] = [],
  nowStamp: number = Date.now()
): WebRadioStation {
  const cleanName = item.name.trim() || "Nuova Radio";
  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28) || "radio";
  const id = `rb-${slug}-${Math.max(0, Math.floor(nowStamp)).toString(36)}`;
  const accentHex =
    RADIO_ACCENT_PALETTE[Math.max(0, existingCount) % RADIO_ACCENT_PALETTE.length];
  const aliasNorm = normalizeStationName(cleanName);

  const station: WebRadioStation = {
    id,
    name: cleanName,
    shortCode: makeStationShortCode(cleanName),
    accentHex,
    streamUrl: item.streamUrl.trim(),
    iconUrl: item.favicon && item.favicon.trim() ? item.favicon.trim() : null,
    enabled: true,
    aliases: aliasNorm ? [aliasNorm] : [],
    isCustom: true,
    isCustomStream: false,
  };

  if (!station.iconUrl && tvItaliaIcons.length > 0) {
    station.iconUrl = matchTvItaliaIcon(station, tvItaliaIcons);
  }
  return station;
}
