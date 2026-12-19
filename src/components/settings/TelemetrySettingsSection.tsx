import React from "react";
import { PowerProfileId } from "../../types/plugins";
import { formatBytesTotal } from "../plugins/NetworkWidget";
import { GlassSelect } from "../ui/GlassSelect";
import { ToggleSwitch } from "./shared";
import type { SettingsSectionsContext } from "./context";

export const TelemetrySettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    sysmon,
    sysMonPrefs,
    updateSysMonPrefs,
    network,
    networkPrefs,
    updateNetworkPrefs,
    pingHostDraft,
    setPingHostDraft,
    resetNetworkSession,
    batteryPrefs,
    updateBatteryPrefs
  } = ctx;

  return (
    <>
        {/* 14. WIDGET: MONITORAGGIO CPU/RAM */}
        {activeSection === "sysmon" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Sistema & Telemetria</h1>
                <p className="text-xs opacity-65">
                  Pannello unificato a 3 schede: Salute PC (CPU/RAM/Dischi), Rete Live e Batteria & Luminosità.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("sysmon")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Monitoraggio attivo della CPU
                  </div>
                  <div className="text-[11px] opacity-60">
                    Mostra il carico percentuale del processore nella linguetta.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showCpuCompact: !sysMonPrefs.showCpuCompact,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showCpuCompact} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Monitoraggio attivo della RAM
                  </div>
                  <div className="text-[11px] opacity-60">
                    Mostra la memoria RAM in uso e il grafico live nella linguetta.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showRamCompact: !sysMonPrefs.showRamCompact,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showRamCompact} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra unità disco collegate (usato / residuo)
                  </div>
                  <div className="text-[11px] opacity-60">
                    Visualizza lo spazio usato e libero per tutti i dischi fissi ed esterni collegati.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showDiskSection: !sysMonPrefs.showDiskSection,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showDiskSection} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra Top 3 processi (CPU / RAM)
                  </div>
                  <div className="text-[11px] opacity-60">
                    Elenca i 3 processi con maggior consumo di CPU o RAM con chiusura rapida.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showTopProcesses: !sysMonPrefs.showTopProcesses,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showTopProcesses} />
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">Rete & Velocità Live</h2>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold">
                    Server destinazione Ping
                  </label>
                  <span className="text-[11px] font-mono opacity-60">
                    {network?.pingTarget ?? networkPrefs.pingHost}
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!pingHostDraft.trim()) return;
                    updateNetworkPrefs({ pingHost: pingHostDraft.trim() });
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={pingHostDraft}
                    onChange={(e) => setPingHostDraft(e.target.value)}
                    placeholder="Es. 1.1.1.1 oppure 8.8.8.8"
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-blue-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-400 cursor-pointer"
                  >
                    Salva
                  </button>
                </form>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra totali traffico sessione nella tendina
                  </div>
                  <div className="text-[11px] opacity-60">
                    {network
                      ? `Attuale: ↓${formatBytesTotal(
                          network.sessionDownloadBytes
                        )} · ↑${formatBytesTotal(network.sessionUploadBytes)}`
                      : "Contatore cumulativo dall'avvio"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetNetworkSession}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold opacity-80 hover:opacity-100 dark:border-zinc-700 cursor-pointer"
                  >
                    Azzera
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateNetworkPrefs({
                        showSessionTotals: !networkPrefs.showSessionTotals,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={networkPrefs.showSessionTotals} />
                  </button>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">Batteria & Luminosità</h2>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">
                      Cambio automatico profilo su CA / Batteria
                    </div>
                    <div className="text-[11px] opacity-60">
                      Applica il piano preferito quando colleghi o scolleghi l'alimentatore.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateBatteryPrefs({
                        autoSwitchProfiles: !batteryPrefs.autoSwitchProfiles,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={Boolean(batteryPrefs.autoSwitchProfiles)} />
                  </button>
                </div>

                {batteryPrefs.autoSwitchProfiles && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="mb-1 text-[11px] font-semibold opacity-75">
                        Con alimentatore (CA)
                      </div>
                      <GlassSelect
                        value={batteryPrefs.preferredAcProfile ?? "balanced"}
                        onChange={(val) =>
                          updateBatteryPrefs({
                            preferredAcProfile: val as PowerProfileId,
                          })
                        }
                        options={[
                          { value: "power-saver", label: "Risparmio" },
                          { value: "balanced", label: "Bilanciato" },
                          { value: "high-performance", label: "Prestazioni" },
                        ]}
                        ariaLabel="Profilo energetico con alimentatore"
                        size="md"
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] font-semibold opacity-75">
                        A batteria
                      </div>
                      <GlassSelect
                        value={batteryPrefs.preferredBatteryProfile ?? "power-saver"}
                        onChange={(val) =>
                          updateBatteryPrefs({
                            preferredBatteryProfile: val as PowerProfileId,
                          })
                        }
                        options={[
                          { value: "power-saver", label: "Risparmio" },
                          { value: "balanced", label: "Bilanciato" },
                          { value: "high-performance", label: "Prestazioni" },
                        ]}
                        ariaLabel="Profilo energetico a batteria"
                        size="md"
                        className="w-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
    </>
  );
};
