import React from "react";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

{/* 13D. WIDGET: AZIONI RAPIDE & CONNETTIVITÀ */}
export const QuickActionsSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    quickActions,
    quickActionsPrefs,
    updateQuickActionsPrefs,
    quickActionError,
    quickBusyAction,
    toggleBluetooth,
    toggleWifi,
    toggleAirplaneMode,
    emptyRecycleBin,
    runSystemAction,
  } = ctx;

  if (activeSection !== "quickactions" || !selectedPluginObj) return null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">Azioni Rapide & Connettività</h1>
          <p className="text-xs opacity-65">
            Controlla Bluetooth, Wi-Fi, Modalità Aereo, spegnimento display, blocco PC, sospensione, riavvio, Terminale e svuotamento del Cestino.
          </p>
        </div>
        <button
          type="button"
          onClick={() => togglePlugin("quickactions")}
          className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
        >
          <span>Mostra icona</span>
          <ToggleSwitch checked={selectedPluginObj.enabled} />
        </button>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold">Adattatore Bluetooth</div>
            <div className="text-[11px] opacity-60">
              {!quickActions.bluetoothAvailable
                ? "Nessun adattatore Bluetooth rilevato"
                : quickActions.bluetoothEnabled
                ? "Attivo"
                : "Disattivato"}
            </div>
          </div>
          <button
            type="button"
            disabled={!quickActions.bluetoothAvailable || quickBusyAction === "bluetooth"}
            onClick={toggleBluetooth}
            className="cursor-pointer disabled:opacity-40"
          >
            <ToggleSwitch checked={quickActions.bluetoothEnabled} />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">Adattatore Wi-Fi</div>
            <div className="text-[11px] opacity-60">
              {!quickActions.wifiAvailable
                ? "Nessun adattatore Wi-Fi rilevato"
                : quickActions.wifiEnabled
                ? "Attivo"
                : "Disattivato"}
            </div>
          </div>
          <button
            type="button"
            disabled={!quickActions.wifiAvailable || quickBusyAction === "wifi"}
            onClick={toggleWifi}
            className="cursor-pointer disabled:opacity-40"
          >
            <ToggleSwitch checked={Boolean(quickActions.wifiEnabled)} />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">Modalità Aereo (radio wireless)</div>
            <div className="text-[11px] opacity-60">
              {quickActions.airplaneModeActive
                ? quickActions.airplaneRestoreHint
                  ? `Radio spente · ${quickActions.airplaneRestoreHint}`
                  : "Tutte le radio wireless disattivate"
                : "Spegne le radio attive ricordando quali ripristinare all'uscita"}
            </div>
          </div>
          <button
            type="button"
            disabled={
              (!quickActions.wifiAvailable &&
                !quickActions.bluetoothAvailable &&
                !quickActions.airplaneModeActive) ||
              quickBusyAction === "airplane"
            }
            onClick={toggleAirplaneMode}
            className="cursor-pointer disabled:opacity-40"
          >
            <ToggleSwitch checked={Boolean(quickActions.airplaneModeActive)} />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">Cestino di Windows</div>
            <div className="text-[11px] opacity-60">
              {quickActions.recycleBinItems === 0
                ? "Il Cestino è vuoto"
                : `${quickActions.recycleBinItems} elementi (${quickActions.recycleBinSizeMb.toFixed(1)} MB)`}
            </div>
          </div>
          <button
            type="button"
            disabled={quickActions.recycleBinItems === 0 || quickBusyAction === "recycle"}
            onClick={emptyRecycleBin}
            className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 disabled:opacity-40 dark:text-emerald-300 cursor-pointer"
          >
            Svuota Cestino
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <span className="text-xs font-semibold">Comandi immediati</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => runSystemAction("display_off")}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
            >
              Spegni Display
            </button>
            <button
              type="button"
              onClick={() => runSystemAction("lock")}
              className="rounded-xl bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-300 cursor-pointer"
            >
              Blocca PC
            </button>
          </div>
        </div>

        <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="text-xs font-semibold">
            Tile visibili nel pannello Azioni Rapide
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(
              [
                { id: "bluetooth", label: "Bluetooth" },
                { id: "wifi", label: "Wi-Fi" },
                { id: "airplane", label: "Modalità Aereo" },
                { id: "display_off", label: "Spegni Display" },
                { id: "lock", label: "Blocca PC" },
                { id: "recycle", label: "Svuota Cestino" },
                { id: "sleep", label: "Sospendi" },
                { id: "restart", label: "Riavvia" },
                { id: "terminal", label: "Terminale" },
                { id: "settings_sound", label: "Audio PC" },
                { id: "settings_focus", label: "Non disturbare" },
              ] as const
            ).map((tile) => {
              const active = quickActionsPrefs.enabledActions.includes(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => {
                    const prev = quickActionsPrefs.enabledActions;
                    const next = active
                      ? prev.filter((x) => x !== tile.id)
                      : [...prev, tile.id];
                    if (next.length === 0) return;
                    updateQuickActionsPrefs({ enabledActions: next });
                  }}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--wdi-accent-soft)",
                          borderColor: "var(--wdi-accent)",
                          color: "var(--wdi-accent)",
                        }
                      : undefined
                  }
                  className={`rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? ""
                      : "border-zinc-200 bg-zinc-50 opacity-70 hover:opacity-100 dark:border-zinc-800 dark:bg-zinc-950"
                  }`}
                >
                  {tile.label}
                </button>
              );
            })}
          </div>
        </div>

        {quickActionError && (
          <div className="text-xs text-rose-500">{quickActionError}</div>
        )}
      </section>
    </div>
  );
};
