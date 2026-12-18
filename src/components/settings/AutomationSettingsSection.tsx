import React from "react";
import { DEFAULT_HOTKEY_BINDINGS } from "../../hooks/useSystemSettings";
import { ToggleSwitch } from "./shared";
import type { SettingsSectionsContext } from "./context";

export const AutomationSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    settings,
    setGlobalHotkeys,
    updateHotkeyBindings,
    recordingHotkey,
    setRecordingHotkey,
    handleCaptureHotkey,
    liveActivityPrefs,
    updateLiveActivityPrefs,
    clipboard,
    notes
  } = ctx;

  return (
    <>
        {/* 3. SEZIONE: AUTOMAZIONI & SCORCIATOIE */}
        {activeSection === "automation" && (
          <div className="mx-auto max-w-xl space-y-5">
            <div>
              <h1 className="text-lg font-bold">Automazioni & Scorciatoie</h1>
              <p className="text-xs opacity-65">
                Gestisci le aperture automatiche (Live Activities) e le scorciatoie da tastiera globali di Windows.
              </p>
            </div>

            {/* Card Live Activities */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Live Activities (Apertura Automatica)
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Espande brevemente la linguetta in automatico in presenza di eventi rilevanti.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateLiveActivityPrefs({
                      enabled: !liveActivityPrefs.enabled,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={liveActivityPrefs.enabled} />
                </button>
              </div>

              <div
                className={`space-y-2.5 border-t border-zinc-200 pt-3 transition-opacity dark:border-zinc-800 ${
                  liveActivityPrefs.enabled
                    ? "opacity-100"
                    : "opacity-45 pointer-events-none"
                }`}
              >
                {[
                  {
                    key: "calendarAlert" as const,
                    label: "Riunioni Google Calendar (2 minuti prima)",
                  },
                  {
                    key: "whatsappAlert" as const,
                    label: "Nuovi messaggi WhatsApp (widget Contatti)",
                  },
                  {
                    key: "pomodoroComplete" as const,
                    label: "Termine ciclo Timer Pomodoro",
                  },
                  {
                    key: "mediaTrackChange" as const,
                    label: "Cambio brano in riproduzione",
                  },
                  {
                    key: "batteryLow" as const,
                    label: "Avviso batteria scarica",
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between"
                  >
                    <span className="text-xs">{item.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateLiveActivityPrefs({
                          [item.key]: !liveActivityPrefs[item.key],
                        })
                      }
                      className="cursor-pointer"
                    >
                      <ToggleSwitch checked={liveActivityPrefs[item.key]} />
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                  <span className="text-xs font-medium">
                    Durata visualizzazione automatica
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[4, 6, 8, 10].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          updateLiveActivityPrefs({ autoCloseSeconds: sec })
                        }
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          liveActivityPrefs.autoCloseSeconds === sec
                            ? "bg-sky-500 text-white"
                            : "border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Card Scorciatoie Globali */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Scorciatoie da Tastiera Globali
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Richiama rapidamente i moduli da qualsiasi finestra attiva in Windows.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGlobalHotkeys(!settings.globalHotkeysEnabled)
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.globalHotkeysEnabled} />
                </button>
              </div>

              <div
                className={`space-y-2 border-t border-zinc-200 pt-3 transition-opacity dark:border-zinc-800 ${
                  settings.globalHotkeysEnabled
                    ? "opacity-100"
                    : "opacity-45 pointer-events-none"
                }`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] opacity-65">
                    Clicca su una scorciatoia e premi la nuova combinazione (es. Alt+Space, Ctrl+Shift+K).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRecordingHotkey(null);
                      updateHotkeyBindings(DEFAULT_HOTKEY_BINDINGS);
                    }}
                    className="shrink-0 rounded-lg border border-zinc-200 px-2 py-0.5 text-[10.5px] font-semibold opacity-80 hover:opacity-100 dark:border-zinc-700 cursor-pointer"
                  >
                    Predefinite
                  </button>
                </div>

                {(
                  [
                    {
                      field: "spotlight" as const,
                      desc: "Apri Ricerca Rapida (Spotlight)",
                    },
                    {
                      field: "clipboard" as const,
                      desc: "Apri / chiudi Appunti & Area di Appoggio",
                    },
                    {
                      field: "notes" as const,
                      desc: "Apri / chiudi Note Rapide",
                    },
                    {
                      field: "screenshot" as const,
                      desc: "Cattura Screenshot rapido",
                    },
                    {
                      field: "ultraCompact" as const,
                      desc: "Modalità riposo Ultra-compatta",
                    },
                  ] as const
                ).map((sc) => {
                  const isRec = recordingHotkey === sc.field;
                  const val =
                    settings.hotkeyBindings?.[sc.field] ??
                    DEFAULT_HOTKEY_BINDINGS[sc.field];
                  return (
                    <div
                      key={sc.field}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/50"
                    >
                      <span className="text-xs font-medium">{sc.desc}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRecordingHotkey(isRec ? null : sc.field)
                        }
                        onKeyDown={(e) => handleCaptureHotkey(sc.field, e)}
                        className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition cursor-pointer ${
                          isRec
                            ? "border-sky-500 bg-sky-500 text-white animate-pulse"
                            : "border-zinc-300 bg-white hover:border-sky-500 dark:border-zinc-700 dark:bg-zinc-800"
                        }`}
                      >
                        {isRec ? "Premi tasti..." : val}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

    </>
  );
};
