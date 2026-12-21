import React from "react";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

{/* 8. WIDGET UNIFICATO: APPUNTI & AREA DI APPOGGIO FILE */}
export const ClipboardDropShelfSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    clipboard,
    clipboardPrefs,
    updateClipboardPrefs,
    setClipboardTracking,
    setClipboardSaveImages,
    setClipboardMaxItems,
    dropShelf,
    dropShelfPrefs,
    updateDropShelfPrefs,
    clearDropShelf,
  } = ctx;

  if (activeSection !== "clipboard" || !selectedPluginObj) return null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">Appunti & Area di Appoggio</h1>
          <p className="text-xs opacity-65">
            Pannello unificato con cronologia testi copiati a sinistra e mensola temporanea per file trascinati a destra.
          </p>
        </div>
        <button
          type="button"
          onClick={() => togglePlugin("clipboard")}
          className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
        >
          <span>Mostra icona</span>
          <ToggleSwitch checked={selectedPluginObj.enabled} />
        </button>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
          Cronologia Appunti (Sezione Sinistra)
        </h2>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold">
              Salvataggio automatico cronologia (listener nativo Win32)
            </div>
            <div className="text-[11px] opacity-60">
              Registra istantaneamente testi e immagini copiati tramite AddClipboardFormatListener (0% CPU in attesa).
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setClipboardTracking(!clipboard.trackingEnabled)
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={clipboard.trackingEnabled} />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Salva automaticamente immagini copiate (CF_DIB)
            </div>
            <div className="text-[11px] opacity-60">
              Memorizza miniature compresse in cronologia e i file PNG originali sul disco per incollare di nuovo alla massima risoluzione.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setClipboardSaveImages(!(clipboard.saveImages ?? true))
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={clipboard.saveImages ?? true} />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Incolla rapido al clic (auto Ctrl + V)
            </div>
            <div className="text-[11px] opacity-60">
              Quando clicchi un testo nella tendina, lo copia e lo incolla subito nella finestra attiva.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateClipboardPrefs({
                autoPasteOnClick: !clipboardPrefs.autoPasteOnClick,
              })
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={clipboardPrefs.autoPasteOnClick} />
          </button>
        </div>

        <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="mb-2 text-xs font-semibold">
            Numero massimo di testi salvati (esclusi i fissati)
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[10, 20, 30, 50].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setClipboardMaxItems(count)}
                className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  clipboard.maxItems === count
                    ? "bg-orange-500 text-white shadow-sm"
                    : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                }`}
              >
                {count} voci
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="text-xs font-semibold">
            Rimozione automatica voci sensibili (OTP, chiavi API, password)
          </div>
          <div className="mb-2 text-[11px] opacity-60">
            Elimina automaticamente dalla cronologia non fissata i codici e segreti copiati dopo il tempo scelto.
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { value: 0, label: "Off" },
                { value: 2, label: "2 min" },
                { value: 5, label: "5 min" },
                { value: 15, label: "15 min" },
              ] as const
            ).map((opt) => {
              const active = (clipboardPrefs.autoClearSensitiveMinutes ?? 0) === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    updateClipboardPrefs({ autoClearSensitiveMinutes: opt.value })
                  }
                  className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-sky-500 text-white shadow-sm"
                      : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
          Area di Appoggio File (Sezione Destra)
        </h2>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold">
              Apri automaticamente trascinando file sulla barra
            </div>
            <div className="text-[11px] opacity-60">
              Espande istantaneamente il pannello quando trascini file da Esplora Risorse verso il bordo superiore.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateDropShelfPrefs({
                autoOpenOnDrag: !dropShelfPrefs.autoOpenOnDrag,
              })
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={dropShelfPrefs.autoOpenOnDrag} />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Svuota mensola alla chiusura dell'app
            </div>
            <div className="text-[11px] opacity-60">
              Rimuove automaticamente l'elenco dei file parcheggiati quando chiudi Dynamic Island.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateDropShelfPrefs({
                clearOnExit: !dropShelfPrefs.clearOnExit,
              })
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={Boolean(dropShelfPrefs.clearOnExit)} />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              File attualmente parcheggiati
            </div>
            <div className="text-[11px] opacity-60">
              {dropShelf.items.length === 0
                ? "La mensola è attualmente vuota"
                : `${dropShelf.items.length} elementi (${dropShelf.totalSizeLabel})`}
            </div>
          </div>
          {dropShelf.items.length > 0 && (
            <button
              type="button"
              onClick={clearDropShelf}
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
            >
              Svuota mensola
            </button>
          )}
        </div>
      </section>

    </div>
  );
};
