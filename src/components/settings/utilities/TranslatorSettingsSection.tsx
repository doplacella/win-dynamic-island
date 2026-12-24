import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  TranslatorConfigStatus,
  TranslatorEngine,
} from "../../../types/plugins";
import { TRANSLATOR_LANGUAGES } from "../../../utils/translatorCore";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

export const TranslatorSettingsSection: React.FC<{
  ctx: SettingsSectionsContext;
}> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    translatorPrefs,
    updateTranslatorPrefs,
    translatorConfig,
    setTranslatorConfig,
  } = ctx;

  const [deeplDraft, setDeeplDraft] = useState("");
  const [emailDraft, setEmailDraft] = useState(
    translatorConfig?.mymemoryEmail ?? ""
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setEmailDraft(translatorConfig?.mymemoryEmail ?? "");
  }, [translatorConfig?.mymemoryEmail]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (activeSection !== "translator" || !selectedPluginObj) return null;

  const handleSaveDeepl = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const next = await invoke<TranslatorConfigStatus>(
        "save_translator_deepl_key",
        { apiKey: deeplDraft }
      );
      setTranslatorConfig(next);
      setDeeplDraft("");
      setStatusMsg(
        next.hasDeeplKey
          ? `Chiave DeepL salvata (${next.deeplIsFreeTier ? "Free" : "Pro"}).`
          : "Chiave DeepL rimossa."
      );
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const next = await invoke<TranslatorConfigStatus>(
        "save_translator_mymemory_email",
        { email: emailDraft }
      );
      setTranslatorConfig(next);
      setStatusMsg("Email MyMemory aggiornata.");
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-lg font-bold">Traduttore</h1>
        <p className="text-xs opacity-65">
          Scegli il motore di traduzione, le lingue predefinite e le opzioni di riconoscimento automatico e dettatura vocale (Win+H).
        </p>
      </div>

      {/* Motore */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
          Motore di traduzione
        </h2>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(
            [
              {
                id: "mymemory",
                title: "MyMemory (Predefinito)",
                desc: "Funziona subito senza chiave API. Abbinato al rilevamento lingua locale offline.",
              },
              {
                id: "deepl",
                title: "DeepL API (Opzionale)",
                desc: "Qualità superiore sulle lingue europee. Richiede una chiave personale Free (:fx) o Pro.",
              },
            ] as { id: TranslatorEngine; title: string; desc: string }[]
          ).map((item) => {
            const active = translatorPrefs.engine === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => updateTranslatorPrefs({ engine: item.id })}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  active
                    ? "wdi-accent-border-strong wdi-accent-soft"
                    : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{item.title}</span>
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      active ? "wdi-accent-bg" : "border border-zinc-400"
                    }`}
                  />
                </div>
                <p className="mt-1 text-[11px] opacity-65">{item.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Chiave DeepL salvata in %APPDATA% (mai nel backup JSON) */}
        <form
          onSubmit={handleSaveDeepl}
          className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold">
              Chiave API DeepL (salvata solo in locale)
            </label>
            <span className="text-[11px] font-medium opacity-75">
              {translatorConfig?.hasDeeplKey
                ? `Configurata (${translatorConfig.deeplKeyPreview} · ${
                    translatorConfig.deeplIsFreeTier ? "Free" : "Pro"
                  })`
                : "Non configurata"}
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={deeplDraft}
              onChange={(e) => setDeeplDraft(e.target.value)}
              placeholder="Incolla chiave DeepL (es. xxxxxxxx:fx)"
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="submit"
              disabled={busy || !deeplDraft.trim()}
              className="wdi-accent-solid shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              Salva
            </button>
            {translatorConfig?.hasDeeplKey && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const next = await invoke<TranslatorConfigStatus>(
                      "save_translator_deepl_key",
                      { apiKey: "" }
                    );
                    setTranslatorConfig(next);
                    setStatusMsg("Chiave DeepL rimossa.");
                  } catch (err) {
                    setErrorMsg(String(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="shrink-0 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                Rimuovi
              </button>
            )}
          </div>
        </form>

        {/* Email opzionale MyMemory */}
        <form
          onSubmit={handleSaveEmail}
          className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
        >
          <label className="text-xs font-semibold">
            Email contatto MyMemory (opzionale)
          </label>
          <div className="flex gap-2">
            <input
              type="email"
              value={emailDraft}
              onChange={(e) => setEmailDraft(e.target.value)}
              placeholder="Aumenta il limite giornaliero anonimo di MyMemory"
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="submit"
              disabled={busy}
              className="shrink-0 rounded-xl border border-zinc-300 px-3.5 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Aggiorna
            </button>
          </div>
        </form>

        {statusMsg && (
          <div className="text-[11px] font-semibold wdi-accent-text">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Lingue e comportamento */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
          Lingue & Comportamento
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold">
              Lingua di destinazione predefinita
            </label>
            <select
              value={
                translatorPrefs.targetLang ||
                translatorConfig?.defaultTargetLang ||
                "it"
              }
              onChange={(e) =>
                updateTranslatorPrefs({ targetLang: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-950"
            >
              {TRANSLATOR_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label} ({lang.shortLabel})
                </option>
              ))}
            </select>
            {translatorConfig?.systemLocale && (
              <p className="text-[11px] opacity-60">
                Locale rilevato dal sistema: {translatorConfig.systemLocale}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">
              Lingua secondaria (auto-scambio)
            </label>
            <select
              value={translatorPrefs.fallbackTargetLang || "en"}
              onChange={(e) =>
                updateTranslatorPrefs({ fallbackTargetLang: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-950"
            >
              {TRANSLATOR_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label} ({lang.shortLabel})
                </option>
              ))}
            </select>
            <p className="text-[11px] opacity-60">
              Usata automaticamente quando scrivi già nella lingua di destinazione.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Traduci automaticamente mentre scrivi
            </div>
            <div className="text-[11px] opacity-60">
              Esegue la traduzione dopo una breve pausa (650 ms) senza premere il pulsante →.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateTranslatorPrefs({
                autoTranslate: !translatorPrefs.autoTranslate,
              })
            }
            className="shrink-0 cursor-pointer"
          >
            <ToggleSwitch checked={translatorPrefs.autoTranslate} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Scambio automatico se scrivi nella tua lingua
            </div>
            <div className="text-[11px] opacity-60">
              In modalità AUTO, se il testo corrisponde già alla destinazione, traduce nella lingua secondaria.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateTranslatorPrefs({ autoFlip: !translatorPrefs.autoFlip })
            }
            className="shrink-0 cursor-pointer"
          >
            <ToggleSwitch checked={translatorPrefs.autoFlip} />
          </button>
        </div>

        <div className="border-t border-zinc-200 pt-3 text-[11px] opacity-70 dark:border-zinc-800">
          <span className="font-semibold">Input vocale (Win+H) e OCR:</span>{" "}
          il tasto microfono attiva la dettatura vocale nativa di Windows sul campo testo; l'icona di scansione estrae il testo da un'immagine offline tramite Windows.Media.Ocr e lo traduce subito.
        </div>
      </section>
    </div>
  );
};
