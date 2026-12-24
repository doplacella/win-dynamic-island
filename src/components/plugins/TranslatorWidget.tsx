import React, { useRef, useState } from "react";
import type {
  TranslateResult,
  TranslatorConfigStatus,
  TranslatorHistoryEntry,
  TranslatorPreferences,
} from "../../types/plugins";
import {
  TRANSLATOR_LANGUAGES,
  TRANSLATOR_MAX_CHARS,
  canSwapLanguages,
  formatHistoryPairBadge,
  formatHistoryTimestamp,
  formatSourcePillLabel,
  getTranslatorLangOption,
} from "../../utils/translatorCore";

interface TranslatorExpandedCardProps {
  prefs: TranslatorPreferences;
  configStatus: TranslatorConfigStatus | null;
  sourceText: string;
  translatedText: string;
  detectedLang: string | null;
  resolvedTargetLang: string;
  effectiveTargetLang: string;
  autoFlipped: boolean;
  engineUsed: TranslateResult["engineUsed"] | string;
  warning: string | null;
  errorMsg: string | null;
  isTranslating: boolean;
  isExtractingOcr: boolean;
  copiedFeedback: boolean;
  onChangeSourceText: (val: string) => void;
  onChangeSourceLang: (lang: string) => void;
  onChangeTargetLang: (lang: string) => void;
  onTranslate: () => void;
  onClear: () => void;
  onSwap: () => void;
  onCopy: () => void;
  onVoiceDictation: (el: HTMLTextAreaElement | null) => void;
  onOcrImage: () => void;
  onOpenSettings: () => void;
  history: TranslatorHistoryEntry[];
  copiedHistoryId: string | null;
  onRestoreHistoryItem: (entry: TranslatorHistoryEntry) => void;
  onCopyHistoryItem: (entry: TranslatorHistoryEntry) => void;
  onRemoveHistoryItem: (id: string) => void;
  onClearHistory: () => void;
}

export const TranslatorExpandedCard: React.FC<TranslatorExpandedCardProps> = ({
  prefs,
  configStatus,
  sourceText,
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
  onChangeSourceText,
  onChangeSourceLang,
  onChangeTargetLang,
  onTranslate,
  onClear,
  onSwap,
  onCopy,
  onVoiceDictation,
  onOcrImage,
  onOpenSettings,
  history,
  copiedHistoryId,
  onRestoreHistoryItem,
  onCopyHistoryItem,
  onRemoveHistoryItem,
  onClearHistory,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const canSwap = canSwapLanguages(prefs.sourceLang, detectedLang);
  const sourcePillText = formatSourcePillLabel(prefs.sourceLang, detectedLang);
  const targetBadge = getTranslatorLangOption(effectiveTargetLang).label;
  const engineLabel = engineUsed === "deepl" ? "DeepL" : "MyMemory";
  const charCount = sourceText.length;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex w-full min-w-0 flex-col gap-2"
    >
      {/* Barra superiore: AUTO + svuota a sinistra; copia + lingua destinazione + impostazioni a destra */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="relative flex items-center">
            <select
              aria-label="Lingua di origine"
              value={prefs.sourceLang}
              onChange={(e) => onChangeSourceLang(e.target.value)}
              className="wdi-accent-chip appearance-none rounded-full pl-2.5 pr-6 py-1 text-[10px] font-bold uppercase tracking-wide outline-none cursor-pointer"
            >
              <option value="auto" className="bg-white text-zinc-950 dark:bg-zinc-900 dark:text-white">
                {sourcePillText}
              </option>
              {TRANSLATOR_LANGUAGES.map((lang) => (
                <option
                  key={lang.code}
                  value={lang.code}
                  className="bg-white text-zinc-950 dark:bg-zinc-900 dark:text-white"
                >
                  {lang.label} ({lang.shortLabel})
                </option>
              ))}
            </select>
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute right-2 h-3 w-3 opacity-75"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
            </svg>
          </div>

          <button
            type="button"
            onClick={() => {
              onClear();
              textareaRef.current?.focus();
            }}
            disabled={!sourceText && !translatedText}
            title="Svuota testo e traduzione"
            aria-label="Svuota traduttore"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:bg-black/12 disabled:opacity-35 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            aria-expanded={historyOpen}
            aria-controls="wdi-translator-history"
            title="Cronologia ultime traduzioni"
            aria-label="Cronologia ultime traduzioni"
            className={`flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold transition cursor-pointer ${
              historyOpen
                ? "wdi-accent-chip"
                : "bg-black/6 text-zinc-800 hover:bg-black/12 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16"
            }`}
          >
            <svg
              aria-hidden="true"
              className="h-3 w-3 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            {history.length > 0 && (
              <span className="tabular-nums">{history.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onCopy}
            disabled={!translatedText.trim()}
            title="Copia traduzione negli appunti"
            aria-label="Copia traduzione"
            className={`flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold transition disabled:opacity-35 cursor-pointer ${
              copiedFeedback
                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                : "bg-black/6 text-zinc-800 hover:bg-black/12 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16"
            }`}
          >
            <svg
              aria-hidden="true"
              className="h-3 w-3 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <rect x="9" y="9" width="12" height="12" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>{copiedFeedback ? "Copiato" : "Copia"}</span>
          </button>

          <div className="relative flex items-center">
            <select
              aria-label="Lingua di destinazione"
              value={resolvedTargetLang}
              onChange={(e) => onChangeTargetLang(e.target.value)}
              className="max-w-28 appearance-none rounded-full bg-black/6 pl-2.5 pr-6 py-1 text-[10px] font-bold uppercase tracking-wide text-zinc-900 outline-none dark:bg-white/10 dark:text-white cursor-pointer"
            >
              {TRANSLATOR_LANGUAGES.map((lang) => (
                <option
                  key={lang.code}
                  value={lang.code}
                  className="bg-white text-zinc-950 dark:bg-zinc-900 dark:text-white"
                >
                  {lang.label}
                </option>
              ))}
            </select>
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute right-2 h-3 w-3 opacity-75"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
            </svg>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            title={`Impostazioni Traduttore (${engineLabel}${
              prefs.engine === "deepl" && !configStatus?.hasDeeplKey
                ? " · chiave mancante"
                : ""
            })`}
            aria-label="Apri impostazioni Traduttore"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:bg-black/12 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" d="M12 16v-4M12 8h.01" />
            </svg>
          </button>
        </div>
      </div>

      {/* Due riquadri affiancati con controlli centrali → / ↔ */}
      <div className="flex items-stretch gap-2">
        {/* Input sorgente */}
        <div className="flex min-w-0 flex-1 flex-col justify-between rounded-2xl border border-black/10 bg-black/4 p-2.5 dark:border-white/10 dark:bg-white/5">
          <textarea
            ref={textareaRef}
            rows={4}
            maxLength={TRANSLATOR_MAX_CHARS}
            value={sourceText}
            onChange={(e) => onChangeSourceText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                onTranslate();
              }
            }}
            placeholder="Scrivi o incolla il testo da tradurre… (Ctrl+Invio)"
            className="h-24 w-full resize-none bg-transparent text-[12px] font-medium leading-relaxed text-zinc-950 placeholder:opacity-55 outline-none dark:text-white"
          />

          <div className="mt-1.5 flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onVoiceDictation(textareaRef.current)}
                title="Dettatura vocale Windows (Win+H)"
                aria-label="Attiva dettatura vocale Windows"
                className="flex h-6 w-6 items-center justify-center rounded-lg bg-black/6 text-zinc-800 transition hover:bg-black/12 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
              >
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  viewBox="0 0 24 24"
                >
                  <rect x="9" y="2" width="6" height="11" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
                </svg>
              </button>

              <button
                type="button"
                disabled={isExtractingOcr}
                onClick={onOcrImage}
                title="Estrai testo da immagine (OCR offline) e traduci"
                aria-label="Traduci testo da immagine con OCR"
                className="flex h-6 w-6 items-center justify-center rounded-lg bg-black/6 text-zinc-800 transition hover:bg-black/12 disabled:opacity-40 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
              >
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  viewBox="0 0 24 24"
                >
                  <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
                  <path d="M8 10h8M8 14h5" />
                </svg>
              </button>
            </div>

            <span className="text-[10px] font-medium tabular-nums opacity-60">
              {charCount}/{TRANSLATOR_MAX_CHARS}
            </span>
          </div>
        </div>

        {/* Colonna centrale: Traduci → e Scambia ↔ */}
        <div className="flex w-10 shrink-0 flex-col items-center justify-center gap-2">
          <button
            type="button"
            disabled={!sourceText.trim() || isTranslating}
            onClick={onTranslate}
            title="Traduci ora (Ctrl+Invio)"
            aria-label="Traduci testo"
            className="wdi-accent-solid flex h-9 w-9 items-center justify-center rounded-full shadow-sm transition active:scale-95 disabled:opacity-40 cursor-pointer"
          >
            {isTranslating ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                viewBox="0 0 24 24"
              >
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            )}
          </button>

          <button
            type="button"
            disabled={!canSwap}
            onClick={onSwap}
            title="Scambia lingua di origine e destinazione"
            aria-label="Scambia lingue"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/6 text-zinc-800 transition hover:bg-black/12 disabled:opacity-35 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/16 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
            >
              <path d="M7 10h14l-4-4M17 14H3l4 4" />
            </svg>
          </button>
        </div>

        {/* Output tradotto */}
        <div className="flex min-w-0 flex-1 flex-col justify-between rounded-2xl border border-black/10 bg-black/4 p-2.5 dark:border-white/10 dark:bg-white/5">
          <div className="h-24 overflow-y-auto pr-1 text-[12px] font-medium leading-relaxed select-text whitespace-pre-wrap wrap-break-word text-zinc-950 dark:text-white">
            {errorMsg ? (
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                {errorMsg}
              </span>
            ) : translatedText ? (
              translatedText
            ) : (
              <span className="opacity-55">
                {isTranslating
                  ? "Traduzione in corso…"
                  : `Traduzione in ${targetBadge}…`}
              </span>
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 pt-1 text-[10px]">
            <span className="truncate font-semibold opacity-65">
              {engineLabel}
              {autoFlipped
                ? ` · Auto → ${effectiveTargetLang.toUpperCase()}`
                : ""}
            </span>
            {warning && !errorMsg && (
              <span
                title={warning}
                className="truncate font-semibold text-amber-700 dark:text-amber-300"
              >
                Verifica lingua
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Cronologia rapida richiudibile delle ultime traduzioni */}
      {historyOpen && (
        <div
          id="wdi-translator-history"
          className="border-t border-black/8 pt-2 dark:border-white/10"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">
              Ultime traduzioni{history.length > 0 ? ` (${history.length})` : ""}
            </span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="rounded-lg bg-black/5 px-2 py-0.5 text-[10px] font-semibold opacity-75 transition hover:bg-black/10 hover:opacity-100 dark:bg-white/8 dark:hover:bg-white/14 cursor-pointer"
              >
                Svuota
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="rounded-xl bg-black/3 px-3 py-2 text-[11px] opacity-65 dark:bg-white/4">
              Nessuna traduzione salvata finora. Le traduzioni riuscite compaiono qui automaticamente.
            </div>
          ) : (
            <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
              {history.map((entry) => {
                const isCopied = copiedHistoryId === entry.id;
                const pairLabel = formatHistoryPairBadge(
                  entry.effectiveSourceLang,
                  entry.effectiveTargetLang
                );
                const timeLabel = formatHistoryTimestamp(entry.createdAt);
                return (
                  <div
                    key={entry.id}
                    onClick={() => {
                      onRestoreHistoryItem(entry);
                      setHistoryOpen(false);
                      textareaRef.current?.focus();
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onRestoreHistoryItem(entry);
                        setHistoryOpen(false);
                        textareaRef.current?.focus();
                      }
                    }}
                    title="Clicca per ripristinare questa traduzione"
                    className="group flex items-center gap-2 rounded-xl bg-black/3 px-2.5 py-1.5 transition hover:bg-black/7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/30 dark:bg-white/4 dark:hover:bg-white/9 cursor-pointer"
                  >
                    <span className="wdi-accent-chip shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                      {pairLabel}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-semibold leading-tight text-zinc-950 dark:text-white">
                        {entry.sourceText}
                      </div>
                      <div className="truncate text-[10px] leading-tight opacity-70">
                        {entry.translatedText}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {timeLabel && (
                        <span className="mr-0.5 text-[10px] tabular-nums opacity-55">
                          {timeLabel}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopyHistoryItem(entry);
                        }}
                        title="Copia traduzione"
                        aria-label="Copia traduzione dalla cronologia"
                        className={`flex h-5 w-5 items-center justify-center rounded-md transition cursor-pointer ${
                          isCopied
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-black/6 text-zinc-800 hover:bg-black/14 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/18"
                        }`}
                      >
                        {isCopied ? (
                          <svg
                            aria-hidden="true"
                            className="h-3 w-3"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            viewBox="0 0 24 24"
                          >
                            <path d="m5 12 4 4 10-10" />
                          </svg>
                        ) : (
                          <svg
                            aria-hidden="true"
                            className="h-3 w-3"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                          >
                            <rect x="9" y="9" width="12" height="12" rx="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveHistoryItem(entry.id);
                        }}
                        title="Rimuovi dalla cronologia"
                        aria-label="Rimuovi voce dalla cronologia"
                        className="flex h-5 w-5 items-center justify-center rounded-md bg-black/6 text-zinc-700 transition hover:bg-rose-500/20 hover:text-rose-600 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-rose-500/25 dark:hover:text-rose-300 cursor-pointer"
                      >
                        <svg
                          aria-hidden="true"
                          className="h-3 w-3"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          viewBox="0 0 24 24"
                        >
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
