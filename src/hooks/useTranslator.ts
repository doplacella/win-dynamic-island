import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  DetectLangResult,
  TranslateResult,
  TranslatorConfigStatus,
  TranslatorHistoryEntry,
  TranslatorPreferences,
} from "../types/plugins";
import {
  TRANSLATOR_MAX_CHARS,
  canSwapLanguages,
  normalizeHistoryEntries,
  pushTranslatorHistory,
  removeTranslatorHistoryItem,
  resolveInitialTargetLang,
} from "../utils/translatorCore";

const TRANSLATOR_HISTORY_KEY = "wdi_translator_history_v1";

function loadSavedHistory(): TranslatorHistoryEntry[] {
  try {
    const raw = localStorage.getItem(TRANSLATOR_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return normalizeHistoryEntries(parsed);
  } catch {
    return [];
  }
}

function saveHistory(entries: TranslatorHistoryEntry[]): void {
  try {
    localStorage.setItem(TRANSLATOR_HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Ignora errori storage o quota piena
  }
}

interface OcrExtractResult {
  filePath: string;
  text: string;
  lineCount: number;
  copiedToClipboard: boolean;
}

export function useTranslator(
  prefs: TranslatorPreferences,
  onUpdatePrefs: (patch: Partial<TranslatorPreferences>) => void
) {
  const [configStatus, setConfigStatus] = useState<TranslatorConfigStatus | null>(
    null
  );
  const [sourceText, setSourceText] = useState<string>("");
  const [translatedText, setTranslatedText] = useState<string>("");
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [effectiveTargetLang, setEffectiveTargetLang] = useState<string>(() =>
    resolveInitialTargetLang(
      prefs.targetLang,
      undefined,
      typeof navigator !== "undefined" ? navigator.language : "it-IT"
    )
  );
  const [autoFlipped, setAutoFlipped] = useState<boolean>(false);
  const [engineUsed, setEngineUsed] = useState<string>(prefs.engine);
  const [warning, setWarning] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [isExtractingOcr, setIsExtractingOcr] = useState<boolean>(false);
  const [copiedFeedback, setCopiedFeedback] = useState<boolean>(false);
  const [history, setHistory] = useState<TranslatorHistoryEntry[]>(loadSavedHistory);
  const [copiedHistoryId, setCopiedHistoryId] = useState<string | null>(null);

  const reqSeqRef = useRef<number>(0);
  const detectSeqRef = useRef<number>(0);
  const copyTimerRef = useRef<number | null>(null);
  const historyCopyTimerRef = useRef<number | null>(null);
  const autoTranslateTimerRef = useRef<number | null>(null);
  const detectTimerRef = useRef<number | null>(null);
  const initializedLocaleRef = useRef<boolean>(false);
  const skipAutoKeyRef = useRef<string | null>(null);
  const skipDetectTextRef = useRef<string | null>(null);

  const refreshConfigStatus = useCallback(async () => {
    try {
      const status = await invoke<TranslatorConfigStatus>(
        "get_translator_config_status"
      );
      setConfigStatus(status);
      if (!initializedLocaleRef.current) {
        initializedLocaleRef.current = true;
        const resolved = resolveInitialTargetLang(
          prefs.targetLang,
          status.defaultTargetLang,
          typeof navigator !== "undefined" ? navigator.language : "it-IT"
        );
        setEffectiveTargetLang(resolved);
        if (!prefs.targetLang) {
          onUpdatePrefs({ targetLang: resolved });
        }
      }
    } catch {
      // Mantiene fallback locale
    }
  }, [onUpdatePrefs, prefs.targetLang]);

  useEffect(() => {
    void refreshConfigStatus();
  }, [refreshConfigStatus]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (historyCopyTimerRef.current !== null) {
        window.clearTimeout(historyCopyTimerRef.current);
      }
      if (autoTranslateTimerRef.current !== null) {
        window.clearTimeout(autoTranslateTimerRef.current);
      }
      if (detectTimerRef.current !== null) {
        window.clearTimeout(detectTimerRef.current);
      }
    };
  }, []);

  const resolvedTargetLang = resolveInitialTargetLang(
    prefs.targetLang,
    configStatus?.defaultTargetLang,
    typeof navigator !== "undefined" ? navigator.language : "it-IT"
  );

  // Rilevamento lingua offline istantaneo (zero chiamate HTTP)
  useEffect(() => {
    if (detectTimerRef.current !== null) {
      window.clearTimeout(detectTimerRef.current);
      detectTimerRef.current = null;
    }
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setDetectedLang(null);
      return;
    }
    if (skipDetectTextRef.current === trimmed) {
      skipDetectTextRef.current = null;
      return;
    }
    if (prefs.sourceLang !== "auto") {
      setDetectedLang(prefs.sourceLang);
      return;
    }
    const seq = ++detectSeqRef.current;
    detectTimerRef.current = window.setTimeout(() => {
      detectTimerRef.current = null;
      invoke<DetectLangResult>("detect_translator_language", { text: trimmed })
        .then((res) => {
          if (seq === detectSeqRef.current) {
            setDetectedLang(res.code);
          }
        })
        .catch(() => {});
    }, 280);
  }, [sourceText, prefs.sourceLang]);

  const translateNow = useCallback(
    async (overrideText?: string) => {
      const textToTranslate = (overrideText ?? sourceText).trim();
      if (!textToTranslate) {
        setTranslatedText("");
        setErrorMsg(null);
        setWarning(null);
        setAutoFlipped(false);
        return;
      }
      if (textToTranslate.length > TRANSLATOR_MAX_CHARS) {
        setErrorMsg(`Limite massimo ${TRANSLATOR_MAX_CHARS} caratteri.`);
        return;
      }

      const seq = ++reqSeqRef.current;
      setIsTranslating(true);
      setErrorMsg(null);
      setWarning(null);
      try {
        const res = await invoke<TranslateResult>("translate_text", {
          req: {
            text: textToTranslate,
            sourceLang: prefs.sourceLang,
            targetLang: resolvedTargetLang,
            fallbackTargetLang: prefs.fallbackTargetLang || "en",
            engine: prefs.engine,
            autoFlip: prefs.autoFlip,
          },
        });
        if (seq !== reqSeqRef.current) return;
        setTranslatedText(res.translatedText);
        setDetectedLang(res.detectedSourceLang);
        setEffectiveTargetLang(res.effectiveTargetLang);
        setAutoFlipped(res.autoFlipped);
        setEngineUsed(res.engineUsed);
        setWarning(res.warning);
        setHistory((prev) => {
          const next = pushTranslatorHistory(prev, {
            sourceText: textToTranslate,
            translatedText: res.translatedText,
            effectiveSourceLang: res.effectiveSourceLang,
            effectiveTargetLang: res.effectiveTargetLang,
            autoFlipped: res.autoFlipped,
            engineUsed: res.engineUsed,
          });
          if (next !== prev) {
            saveHistory(next);
          }
          return next;
        });
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setErrorMsg(String(err));
      } finally {
        if (seq === reqSeqRef.current) {
          setIsTranslating(false);
        }
      }
    },
    [
      prefs.autoFlip,
      prefs.engine,
      prefs.fallbackTargetLang,
      prefs.sourceLang,
      resolvedTargetLang,
      sourceText,
    ]
  );

  // Traduzione automatica opzionale con debounce di 650ms
  useEffect(() => {
    if (!prefs.autoTranslate) return;
    if (autoTranslateTimerRef.current !== null) {
      window.clearTimeout(autoTranslateTimerRef.current);
      autoTranslateTimerRef.current = null;
    }
    const trimmed = sourceText.trim();
    if (!trimmed) {
      skipAutoKeyRef.current = null;
      setTranslatedText("");
      setWarning(null);
      setErrorMsg(null);
      setAutoFlipped(false);
      return;
    }
    const curAutoKey = `${trimmed}|${prefs.sourceLang}|${resolvedTargetLang}|${prefs.engine}|${prefs.autoFlip}`;
    if (skipAutoKeyRef.current === curAutoKey) {
      skipAutoKeyRef.current = null;
      return;
    }
    autoTranslateTimerRef.current = window.setTimeout(() => {
      autoTranslateTimerRef.current = null;
      void translateNow(trimmed);
    }, 650);
  }, [sourceText, prefs.autoTranslate, prefs.sourceLang, resolvedTargetLang, prefs.engine, prefs.autoFlip, translateNow]);

  const clearAll = useCallback(() => {
    reqSeqRef.current += 1;
    skipAutoKeyRef.current = null;
    skipDetectTextRef.current = null;
    setSourceText("");
    setTranslatedText("");
    setDetectedLang(null);
    setWarning(null);
    setErrorMsg(null);
    setAutoFlipped(false);
    setIsTranslating(false);
  }, []);

  const swapLanguages = useCallback(() => {
    if (!canSwapLanguages(prefs.sourceLang, detectedLang)) return;
    const nextSource = effectiveTargetLang;
    const nextTarget =
      prefs.sourceLang === "auto" ? detectedLang ?? "en" : prefs.sourceLang;
    const hasOut = Boolean(translatedText.trim());
    const nextText = hasOut ? translatedText : sourceText;
    if (hasOut) {
      skipAutoKeyRef.current = `${nextText.trim()}|${nextSource}|${nextTarget}|${prefs.engine}|${prefs.autoFlip}`;
      skipDetectTextRef.current = nextText.trim();
    }
    onUpdatePrefs({ sourceLang: nextSource, targetLang: nextTarget });
    setSourceText(nextText);
    setTranslatedText(translatedText.trim() ? sourceText : "");
    setDetectedLang(nextSource);
    setEffectiveTargetLang(nextTarget);
    setAutoFlipped(false);
  }, [detectedLang, effectiveTargetLang, onUpdatePrefs, prefs.autoFlip, prefs.engine, prefs.sourceLang, sourceText, translatedText]);

  const copyTranslation = useCallback(async () => {
    const out = translatedText.trim();
    if (!out) return;
    try {
      await invoke("copy_translation_to_clipboard", { text: out });
      setCopiedFeedback(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedFeedback(false);
        copyTimerRef.current = null;
      }, 1500);
    } catch (err) {
      setErrorMsg(String(err));
    }
  }, [translatedText]);

  const triggerVoiceDictation = useCallback(
    async (focusTarget?: HTMLTextAreaElement | null) => {
      try {
        setErrorMsg(null);
        focusTarget?.focus();
        await invoke("trigger_voice_dictation");
      } catch (err) {
        setErrorMsg(String(err));
      }
    },
    []
  );

  const pickImageAndOcr = useCallback(async () => {
    setIsExtractingOcr(true);
    setErrorMsg(null);
    try {
      const res = await invoke<OcrExtractResult | null>("ocr_from_picked_image", {
        copyToClipboard: false,
      });
      if (!res) return;
      if (!res.text.trim()) {
        setWarning("Nessun testo rilevato nell'immagine selezionata.");
        return;
      }
      setSourceText(res.text);
      void translateNow(res.text);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsExtractingOcr(false);
    }
  }, [translateNow]);

  const saveDeepLApiKey = useCallback(async (apiKey: string) => {
    const status = await invoke<TranslatorConfigStatus>(
      "save_translator_deepl_key",
      { apiKey }
    );
    setConfigStatus(status);
    return status;
  }, []);

  const saveMyMemoryEmail = useCallback(async (email: string) => {
    const status = await invoke<TranslatorConfigStatus>(
      "save_translator_mymemory_email",
      { email }
    );
    setConfigStatus(status);
    return status;
  }, []);

  const restoreHistoryItem = useCallback(
    (entry: TranslatorHistoryEntry) => {
      reqSeqRef.current += 1;
      if (autoTranslateTimerRef.current !== null) {
        window.clearTimeout(autoTranslateTimerRef.current);
        autoTranslateTimerRef.current = null;
      }
      if (detectTimerRef.current !== null) {
        window.clearTimeout(detectTimerRef.current);
        detectTimerRef.current = null;
      }
      const cleanSource = entry.sourceText.trim();
      const nextTargetPref = !entry.autoFlipped
        ? entry.effectiveTargetLang
        : resolvedTargetLang;

      skipAutoKeyRef.current = `${cleanSource}|${prefs.sourceLang}|${nextTargetPref}|${prefs.engine}|${prefs.autoFlip}`;
      skipDetectTextRef.current = cleanSource;

      setIsTranslating(false);
      setErrorMsg(null);
      setWarning(null);
      setSourceText(entry.sourceText);
      setTranslatedText(entry.translatedText);
      setDetectedLang(
        entry.effectiveSourceLang === "auto" ? null : entry.effectiveSourceLang
      );
      setEffectiveTargetLang(entry.effectiveTargetLang);
      setAutoFlipped(entry.autoFlipped);
      setEngineUsed(entry.engineUsed);

      if (!entry.autoFlipped && entry.effectiveTargetLang !== resolvedTargetLang) {
        onUpdatePrefs({ targetLang: entry.effectiveTargetLang });
      }
    },
    [onUpdatePrefs, prefs.autoFlip, prefs.engine, prefs.sourceLang, resolvedTargetLang]
  );

  const copyHistoryItem = useCallback(async (entry: TranslatorHistoryEntry) => {
    const out = entry.translatedText.trim();
    if (!out) return;
    try {
      await invoke("copy_translation_to_clipboard", { text: out });
      setCopiedHistoryId(entry.id);
      if (historyCopyTimerRef.current !== null) {
        window.clearTimeout(historyCopyTimerRef.current);
      }
      historyCopyTimerRef.current = window.setTimeout(() => {
        setCopiedHistoryId(null);
        historyCopyTimerRef.current = null;
      }, 1500);
    } catch (err) {
      setErrorMsg(String(err));
    }
  }, []);

  const removeHistoryItem = useCallback((id: string) => {
    setHistory((prev) => {
      const next = removeTranslatorHistoryItem(prev, id);
      saveHistory(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
    setCopiedHistoryId(null);
  }, []);

  return {
    configStatus,
    sourceText,
    setSourceText,
    translatedText,
    detectedLang,
    resolvedTargetLang,
    effectiveTargetLang,
    autoFlipped,
    engineUsed,
    warning,
    errorMsg,
    isTranslating,
    isExtractingOcr,
    copiedFeedback,
    translateNow,
    clearAll,
    swapLanguages,
    copyTranslation,
    triggerVoiceDictation,
    pickImageAndOcr,
    refreshConfigStatus,
    history,
    copiedHistoryId,
    restoreHistoryItem,
    copyHistoryItem,
    removeHistoryItem,
    clearHistory,
    saveDeepLApiKey,
    saveMyMemoryEmail,
  };
}
