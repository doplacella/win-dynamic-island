import type { TranslatorEngine, TranslatorHistoryEntry } from "../types/plugins";

export interface TranslatorLanguageOption {
  code: string;
  label: string;
  shortLabel: string;
}

export const TRANSLATOR_LANGUAGES: TranslatorLanguageOption[] = [
  { code: "it", label: "Italiano", shortLabel: "IT" },
  { code: "en", label: "Inglese", shortLabel: "EN" },
  { code: "de", label: "Tedesco", shortLabel: "DE" },
  { code: "fr", label: "Francese", shortLabel: "FR" },
  { code: "es", label: "Spagnolo", shortLabel: "ES" },
  { code: "pt", label: "Portoghese", shortLabel: "PT" },
  { code: "nl", label: "Olandese", shortLabel: "NL" },
  { code: "pl", label: "Polacco", shortLabel: "PL" },
  { code: "sv", label: "Svedese", shortLabel: "SV" },
  { code: "ro", label: "Rumeno", shortLabel: "RO" },
  { code: "ru", label: "Russo", shortLabel: "RU" },
  { code: "uk", label: "Ucraino", shortLabel: "UK" },
  { code: "el", label: "Greco", shortLabel: "EL" },
  { code: "tr", label: "Turco", shortLabel: "TR" },
  { code: "ar", label: "Arabo", shortLabel: "AR" },
  { code: "zh", label: "Cinese", shortLabel: "ZH" },
  { code: "ja", label: "Giapponese", shortLabel: "JA" },
  { code: "ko", label: "Coreano", shortLabel: "KO" },
];

export const TRANSLATOR_MAX_CHARS = 2000;
export const TRANSLATOR_HISTORY_MAX_ITEMS = 10;

export function normalizeTranslatorLang(raw: string | undefined | null): string {
  const cleaned = (raw ?? "").trim().toLowerCase().replace("_", "-");
  if (!cleaned || cleaned === "auto") return "auto";
  const base = cleaned.split("-")[0];
  return TRANSLATOR_LANGUAGES.some((l) => l.code === base) ? base : "en";
}

export function resolveInitialTargetLang(
  savedTarget: string | undefined,
  systemLocale: string | undefined,
  browserLocale?: string
): string {
  const normSaved = normalizeTranslatorLang(savedTarget);
  if (normSaved !== "auto") return normSaved;
  const normSys = normalizeTranslatorLang(systemLocale);
  if (normSys !== "auto") return normSys;
  const normBrowser = normalizeTranslatorLang(browserLocale);
  return normBrowser !== "auto" ? normBrowser : "it";
}

export function getTranslatorLangOption(code: string): TranslatorLanguageOption {
  const norm = normalizeTranslatorLang(code);
  return (
    TRANSLATOR_LANGUAGES.find((l) => l.code === norm) ?? TRANSLATOR_LANGUAGES[0]
  );
}

export function formatSourcePillLabel(
  sourceLang: string,
  detectedLang: string | null
): string {
  if (sourceLang === "auto") {
    if (detectedLang && detectedLang !== "auto") {
      return `AUTO · ${detectedLang.toUpperCase()}`;
    }
    return "AUTO";
  }
  return getTranslatorLangOption(sourceLang).shortLabel;
}

export function resolveAutoFlipTarget(
  sourceLang: string,
  targetLang: string,
  detectedLang: string | null,
  fallbackTargetLang: string,
  autoFlip: boolean
): { target: string; flipped: boolean } {
  const normSrc = normalizeTranslatorLang(sourceLang);
  const normTgt =
    normalizeTranslatorLang(targetLang) === "auto"
      ? "it"
      : normalizeTranslatorLang(targetLang);

  if (autoFlip && normSrc === "auto" && detectedLang && detectedLang === normTgt) {
    const fb = normalizeTranslatorLang(fallbackTargetLang);
    const next = fb !== "auto" && fb !== detectedLang ? fb : detectedLang === "en" ? "it" : "en";
    if (next !== normTgt) {
      return { target: next, flipped: true };
    }
  }
  return { target: normTgt, flipped: false };
}

export function canSwapLanguages(
  sourceLang: string,
  detectedLang: string | null
): boolean {
  return sourceLang !== "auto" || Boolean(detectedLang && detectedLang !== "auto");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeEngine(raw: unknown): TranslatorEngine {
  return raw === "deepl" ? "deepl" : "mymemory";
}

function trimToMaxChars(raw: string, maxChars: number): string {
  const trimmed = raw.trim();
  return trimmed.length > maxChars ? trimmed.slice(0, maxChars) : trimmed;
}

export function normalizeHistoryEntries(raw: unknown): TranslatorHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TranslatorHistoryEntry[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    if (
      typeof item.id !== "string" ||
      typeof item.sourceText !== "string" ||
      typeof item.translatedText !== "string" ||
      typeof item.effectiveSourceLang !== "string" ||
      typeof item.effectiveTargetLang !== "string"
    ) {
      continue;
    }
    const id = item.id.trim();
    const sourceText = trimToMaxChars(item.sourceText, TRANSLATOR_MAX_CHARS);
    const translatedText = trimToMaxChars(item.translatedText, TRANSLATOR_MAX_CHARS);
    if (!id || seenIds.has(id) || !sourceText || !translatedText) continue;

    const effSrc = normalizeTranslatorLang(item.effectiveSourceLang);
    const rawTgt = normalizeTranslatorLang(item.effectiveTargetLang);
    const effTgt = rawTgt === "auto" ? "it" : rawTgt;
    const createdAt =
      typeof item.createdAt === "number" && Number.isFinite(item.createdAt)
        ? Math.max(0, Math.floor(item.createdAt))
        : 0;

    seenIds.add(id);
    out.push({
      id,
      sourceText,
      translatedText,
      effectiveSourceLang: effSrc,
      effectiveTargetLang: effTgt,
      autoFlipped: Boolean(item.autoFlipped),
      engineUsed: normalizeEngine(item.engineUsed),
      createdAt,
    });
    if (out.length >= TRANSLATOR_HISTORY_MAX_ITEMS) break;
  }

  return out;
}

export function pushTranslatorHistory(
  entries: TranslatorHistoryEntry[],
  candidate: Omit<TranslatorHistoryEntry, "id" | "createdAt">,
  nowMs = Date.now()
): TranslatorHistoryEntry[] {
  const sourceText = trimToMaxChars(candidate.sourceText, TRANSLATOR_MAX_CHARS);
  const translatedText = trimToMaxChars(candidate.translatedText, TRANSLATOR_MAX_CHARS);
  if (!sourceText || !translatedText) {
    return entries;
  }

  const effSrc = normalizeTranslatorLang(candidate.effectiveSourceLang);
  const rawTgt = normalizeTranslatorLang(candidate.effectiveTargetLang);
  const effTgt = rawTgt === "auto" ? "it" : rawTgt;
  if (effSrc !== "auto" && effSrc === effTgt) {
    return entries;
  }

  const dedupKey = `${effSrc}|${effTgt}|${sourceText.toLowerCase()}`;
  const filtered = entries.filter(
    (e) =>
      `${e.effectiveSourceLang}|${e.effectiveTargetLang}|${e.sourceText
        .trim()
        .toLowerCase()}` !== dedupKey
  );

  const safeNow = Number.isFinite(nowMs) ? Math.max(0, Math.floor(nowMs)) : 0;
  const newEntry: TranslatorHistoryEntry = {
    id: `${safeNow.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    sourceText,
    translatedText,
    effectiveSourceLang: effSrc,
    effectiveTargetLang: effTgt,
    autoFlipped: Boolean(candidate.autoFlipped),
    engineUsed: normalizeEngine(candidate.engineUsed),
    createdAt: safeNow,
  };

  return [newEntry, ...filtered].slice(0, TRANSLATOR_HISTORY_MAX_ITEMS);
}

export function removeTranslatorHistoryItem(
  entries: TranslatorHistoryEntry[],
  id: string
): TranslatorHistoryEntry[] {
  return entries.filter((e) => e.id !== id);
}

export function formatHistoryPairBadge(
  effectiveSourceLang: string,
  effectiveTargetLang: string
): string {
  const src =
    effectiveSourceLang === "auto"
      ? "AUTO"
      : effectiveSourceLang.toUpperCase();
  const tgt =
    effectiveTargetLang === "auto"
      ? "IT"
      : effectiveTargetLang.toUpperCase();
  return `${src} → ${tgt}`;
}

export function formatHistoryTimestamp(
  createdAt: number,
  nowMs = Date.now()
): string {
  if (!Number.isFinite(createdAt) || createdAt <= 0) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - createdAt) / 1000));
  if (diffSec < 60) return "ora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "ieri";
  const d = new Date(createdAt);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}
