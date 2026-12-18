import React from "react";
import { ToggleSwitch } from "./shared";
import type { SettingsSectionsContext } from "./context";

export const SystemSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    settings,
    setAutostart,
    setStartInUltraCompact,
    backupStatus,
    handleExportBackup,
    handleImportBackup
  } = ctx;

  return (
    <>
        {/* 4. SEZIONE: AVVIO, RISPARMIO & BACKUP */}
        {activeSection === "system" && (
          <div className="mx-auto max-w-xl space-y-5">
            <div>
              <h1 className="text-lg font-bold">Avvio, Risparmio & Backup</h1>
              <p className="text-xs opacity-65">
                Configura l'esecuzione con Windows, il risparmio memoria all'avvio, il backup e gli account collegati.
              </p>
            </div>

            {/* Card Avvio & Risparmio Memoria */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                Avvio & Consumo Risorse
              </h2>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Avvio automatico con Windows
                  </div>
                  <div className="text-[11px] opacity-60">
                    Avvia automaticamente Dynamic Island all'accesso utente.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAutostart(!settings.autostart)}
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.autostart} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Avvia in modalità Ultra-compatta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Mantiene la barra in modalità riposo e i widget totalmente spenti all'avvio per non consumare memoria.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setStartInUltraCompact(!settings.startInUltraCompact)
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.startInUltraCompact} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Backup impostazioni
                  </div>
                  <div className="text-[11px] opacity-60">
                    Esporta o ripristina ordine widget, tema, motion e preferenze in un file JSON.
                  </div>
                  {backupStatus && (
                    <div className="mt-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                      {backupStatus}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
                  >
                    Esporta
                  </button>
                  <label className="rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer">
                    <span>Importa</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </section>

          </div>
        )}

    </>
  );
};
