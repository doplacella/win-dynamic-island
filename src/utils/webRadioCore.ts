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
    streamUrl: "https://icy.unitedradio.it/Virgin.mp3",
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
    merged.push(
      def
        ? {
            ...def,
            ...s,
            aliases: def.aliases,
          }
        : {
            ...s,
            aliases: Array.isArray(s.aliases) ? s.aliases : [],
            isCustom: true,
          }
    );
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
