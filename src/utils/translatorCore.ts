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
