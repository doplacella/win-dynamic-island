import React, { forwardRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  CalendarPreferences,
  DetectedMediaApp,
  DrivePreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  SysMonPreferences,
  VolumePreferences,
  WeatherPreferences,
} from "../types/plugins";
import { SystemSettingsPayload } from "../hooks/useSystemSettings";

interface ContextMenuProps {
  open: boolean;
  position: { x: number; y: number };
  plugins: PluginConfig[];
  systemSettings: SystemSettingsPayload;
  googleEmail: string | null;
  googleAuthenticated: boolean;
  detectedMediaApps: DetectedMediaApp[];
  onRefreshMediaApps: () => void;
  onToggleMediaApp: (appId: string, enabled: boolean) => void;
  weatherPrefs: WeatherPreferences;
  onUpdateWeatherPrefs: (patch: Partial<WeatherPreferences>) => void;
  calendarPrefs: CalendarPreferences;
  onUpdateCalendarPrefs: (patch: Partial<CalendarPreferences>) => void;
  onRefreshGoogle: () => void;
  drivePrefs: DrivePreferences;
  onUpdateDrivePrefs: (patch: Partial<DrivePreferences>) => void;
  sysMonPrefs: SysMonPreferences;
  onUpdateSysMonPrefs: (patch: Partial<SysMonPreferences>) => void;
  volumePrefs: VolumePreferences;
  onUpdateVolumePrefs: (patch: Partial<VolumePreferences>) => void;
  onToggleMute: () => void;
  pomodoroPrefs: PomodoroPreferences;
  onUpdatePomodoroPrefs: (patch: Partial<PomodoroPreferences>) => void;
  onTogglePlugin: (id: PluginId) => void;
  onMovePlugin: (id: PluginId, direction: "up" | "down") => void;
  onResetPluginOrder: () => void;
  onToggleAutostart: (enabled: boolean) => void;
  onSelectMonitor: (monitorId: string) => void;
  onManageGoogle: () => void;
  onOpenBrowserUrl: (url: string) => void;
  onQuit: () => void;
  onClose: () => void;
}

const ToggleSwitch: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
      checked ? "bg-emerald-500" : "bg-zinc-400/40 dark:bg-zinc-700"
    }`}
  >
    <span
      className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
        checked ? "translate-x-3.5" : "translate-x-0.5"
      }`}
    />
  </span>
);

export const ContextMenu = forwardRef<HTMLDivElement, ContextMenuProps>(
  (
    {
      open,
      position,
      plugins,
      systemSettings,
      googleEmail,
      googleAuthenticated,
      detectedMediaApps,
      onRefreshMediaApps,
      onToggleMediaApp,
      weatherPrefs,
      onUpdateWeatherPrefs,
      calendarPrefs,
      onUpdateCalendarPrefs,
      onRefreshGoogle,
      drivePrefs,
      onUpdateDrivePrefs,
      sysMonPrefs,
      onUpdateSysMonPrefs,
      volumePrefs,
      onUpdateVolumePrefs,
      onToggleMute,
      pomodoroPrefs,
      onUpdatePomodoroPrefs,
      onTogglePlugin,
      onMovePlugin,
      onResetPluginOrder,
      onToggleAutostart,
      onSelectMonitor,
      onManageGoogle,
      onOpenBrowserUrl,
      onQuit,
      onClose,
    },
    ref
  ) => {
    const [activeSubmenu, setActiveSubmenu] = useState<PluginId | null>(null);
    const [cityDraft, setCityDraft] = useState(weatherPrefs.city);

    useEffect(() => {
      if (!open) {
        setActiveSubmenu(null);
      } else {
        setCityDraft(weatherPrefs.city);
      }
    }, [open, weatherPrefs.city]);

    const openSubmenuFor = (id: PluginId) => {
      if (id === "media") {
        onRefreshMediaApps();
      }
      setActiveSubmenu(id);
    };

    const currentSubmenuLabel =
      plugins.find((p) => p.id === activeSubmenu)?.label ?? "Configurazione";

    return (
      <AnimatePresence>
        {open && (
          <motion.div
            ref={ref}
            initial={{ opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -6 }}
            transition={{ type: "spring", stiffness: 450, damping: 30 }}
            style={{ left: position.x, top: position.y }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-80 rounded-2xl border p-2 shadow-2xl backdrop-blur-2xl
                       bg-white/95 border-black/15 text-zinc-900
                       dark:bg-zinc-900/96 dark:border-white/20 dark:text-zinc-100"
          >
            {activeSubmenu === null ? (
              <div>
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-[10px] font-bold tracking-wider uppercase opacity-55">
                    Ordine & Configurazione Moduli
                  </span>
                  <button
                    onClick={onResetPluginOrder}
                    title="Ripristina ordine predefinito"
                    className="text-[9.5px] font-semibold text-sky-600 opacity-80 hover:opacity-100 dark:text-sky-400"
                  >
                    Reset ordine
                  </button>
                </div>

                <div className="space-y-0.5">
                  {plugins.map((plugin, idx) => (
                    <div
                      key={plugin.id}
                      className="flex items-center justify-between gap-1 rounded-xl px-2 py-1 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <button
                        onClick={() => onTogglePlugin(plugin.id)}
                        className="flex flex-1 items-center gap-2 text-left text-xs font-medium min-w-0"
                      >
                        <span
                          className={`inline-block h-2 w-2 shrink-0 rounded-full transition-colors ${
                            plugin.enabled
                              ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]"
                              : "bg-zinc-400/40"
                          }`}
                        />
                        <span className="truncate">{plugin.label}</span>
                      </button>

                      {/* Controlli ordinamento su/giù */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          disabled={idx === 0}
                          onClick={() => onMovePlugin(plugin.id, "up")}
                          title="Sposta a sinistra nella barra"
                          className="rounded px-1 py-0.5 text-[10px] font-bold opacity-70 transition hover:bg-black/10 hover:opacity-100 disabled:opacity-20 dark:hover:bg-white/15"
                        >
                          ↑
                        </button>
                        <button
                          disabled={idx === plugins.length - 1}
                          onClick={() => onMovePlugin(plugin.id, "down")}
                          title="Sposta a destra nella barra"
                          className="rounded px-1 py-0.5 text-[10px] font-bold opacity-70 transition hover:bg-black/10 hover:opacity-100 disabled:opacity-20 dark:hover:bg-white/15"
                        >
                          ↓
                        </button>
                        <button
                          onClick={() => openSubmenuFor(plugin.id)}
                          title={`Configura ${plugin.label}`}
                          className="ml-0.5 flex items-center gap-0.5 rounded-lg border border-black/10 bg-black/[0.04] px-1.5 py-0.5 text-[10px] font-semibold opacity-80 transition hover:bg-black/10 hover:opacity-100 dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/20"
                        >
                          <span>⚙</span>
                          <span>›</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {systemSettings.monitors.length > 0 && (
                  <>
                    <div className="my-1.5 h-px bg-black/10 dark:bg-white/10" />
                    <div className="px-2 py-1 text-[10px] font-bold tracking-wider uppercase opacity-55">
                      Posizione Schermo
                    </div>
                    <div className="space-y-0.5">
                      {systemSettings.monitors.map((mon) => {
                        const active = mon.id === systemSettings.activeMonitorId;
                        return (
                          <button
                            key={mon.id}
                            onClick={() => onSelectMonitor(mon.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1 text-xs font-medium transition-colors
                                       hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <span className="truncate">{mon.label}</span>
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                active
                                  ? "bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.75)]"
                                  : "border border-zinc-400/50"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                <div className="my-1.5 h-px bg-black/10 dark:bg-white/10" />

                <button
                  onClick={() => onToggleAutostart(!systemSettings.autostart)}
                  className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-xs font-medium transition-colors
                             hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <span>Avvio con Windows</span>
                  <ToggleSwitch checked={systemSettings.autostart} />
                </button>

                <button
                  onClick={() => {
                    onManageGoogle();
                    onClose();
                  }}
                  className="mt-0.5 flex w-full items-center justify-between rounded-xl px-2 py-1 text-xs font-medium transition-colors
                             hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <span className="truncate max-w-[185px]">
                    {googleEmail ? googleEmail : "Connetti Google"}
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      googleEmail ? "text-rose-500" : "text-sky-500"
                    }`}
                  >
                    {googleEmail ? "Esci" : "OAuth2"}
                  </span>
                </button>

                <button
                  onClick={onQuit}
                  className="mt-0.5 flex w-full items-center justify-between rounded-xl px-2 py-1 text-xs font-medium text-rose-600 transition-colors
                             hover:bg-rose-500/10 dark:text-rose-400"
                >
                  <span>Chiudi Dynamic Island</span>
                  <span className="text-[10px] opacity-60">Esci</span>
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-1.5 flex items-center justify-between border-b border-black/10 pb-1.5 dark:border-white/10">
                  <button
                    onClick={() => setActiveSubmenu(null)}
                    className="flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-semibold text-sky-600 transition hover:bg-sky-500/10 dark:text-sky-400"
                  >
                    <span>‹</span>
                    <span>Indietro</span>
                  </button>
                  <span className="truncate max-w-[175px] text-[11px] font-bold">
                    {currentSubmenuLabel}
                  </span>
                </div>

                {/* SOTTOMENU 1: SMTC MEDIA CONTROL */}
                {activeSubmenu === "media" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-semibold uppercase opacity-60">
                        Lettori rilevati sul PC
                      </span>
                      <button
                        onClick={onRefreshMediaApps}
                        className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 hover:bg-emerald-500/25 dark:text-emerald-300"
                      >
                        Aggiorna
                      </button>
                    </div>

                    {detectedMediaApps.length === 0 ? (
                      <p className="px-1 py-2 text-[11px] opacity-65">
                        Nessun lettore multimediale rilevato. Avvia Spotify, VLC o un browser e premi Aggiorna.
                      </p>
                    ) : (
                      <div className="max-h-56 space-y-1 overflow-y-auto pr-0.5">
                        {detectedMediaApps.map((app) => (
                          <button
                            key={app.id}
                            onClick={() => onToggleMediaApp(app.id, !app.enabled)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-black/5 bg-black/[0.03] px-2.5 py-1.5 text-left transition hover:bg-black/10 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/10"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-semibold">
                                  {app.displayName}
                                </span>
                                {app.isActiveSession && (
                                  <span className="rounded bg-emerald-500/20 px-1 text-[9px] font-bold text-emerald-600 dark:text-emerald-300">
                                    ATTIVO
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] opacity-60">
                                {app.sourceDetail}
                              </div>
                            </div>
                            <ToggleSwitch checked={app.enabled} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* SOTTOMENU 2: METEO LOCALE */}
                {activeSubmenu === "weather" && (
                  <div className="space-y-2.5 px-1">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-semibold uppercase opacity-60">
                          Località
                        </label>
                        <span className="text-[10px] font-medium text-amber-600 dark:text-amber-300">
                          {weatherPrefs.city.trim() ? weatherPrefs.city.trim() : "Automatica (IP)"}
                        </span>
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          onUpdateWeatherPrefs({ city: cityDraft.trim() });
                        }}
                        className="flex gap-1"
                      >
                        <input
                          type="text"
                          value={cityDraft}
                          onChange={(e) => setCityDraft(e.target.value)}
                          placeholder="Es. Torino, Milano..."
                          className="w-full rounded-lg border border-black/15 bg-white px-2 py-1 text-xs outline-none dark:border-white/15 dark:bg-zinc-800"
                        />
                        <button
                          type="submit"
                          className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-xs font-semibold text-white hover:bg-amber-400"
                        >
                          Salva
                        </button>
                        {weatherPrefs.city.trim() !== "" && (
                          <button
                            type="button"
                            onClick={() => {
                              setCityDraft("");
                              onUpdateWeatherPrefs({ city: "" });
                            }}
                            title="Torna a rilevamento automatico"
                            className="shrink-0 rounded-lg border border-black/15 px-1.5 py-1 text-[10px] font-semibold opacity-80 hover:opacity-100 dark:border-white/15"
                          >
                            Auto
                          </button>
                        )}
                      </form>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold uppercase opacity-60 mb-1">
                        Unità di temperatura
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(["C", "F"] as const).map((unit) => (
                          <button
                            key={unit}
                            onClick={() => onUpdateWeatherPrefs({ unit })}
                            className={`rounded-xl py-1.5 text-xs font-semibold transition ${
                              weatherPrefs.unit === unit
                                ? "bg-amber-500 text-white shadow-sm"
                                : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                            }`}
                          >
                            {unit === "C" ? "Celsius (°C)" : "Fahrenheit (°F)"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1 pt-0.5">
                      <div className="text-[10px] font-semibold uppercase opacity-60">
                        Dettagli visibili nel plugin
                      </div>
                      <button
                        onClick={() =>
                          onUpdateWeatherPrefs({ showMinMax: !weatherPrefs.showMinMax })
                        }
                        className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <span>Temperatura Max / Min</span>
                        <ToggleSwitch checked={weatherPrefs.showMinMax} />
                      </button>
                      <button
                        onClick={() =>
                          onUpdateWeatherPrefs({ showHumidity: !weatherPrefs.showHumidity })
                        }
                        className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <span>Percentuale Umidità</span>
                        <ToggleSwitch checked={weatherPrefs.showHumidity} />
                      </button>
                      <button
                        onClick={() =>
                          onUpdateWeatherPrefs({ showWind: !weatherPrefs.showWind })
                        }
                        className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <span>Velocità Vento</span>
                        <ToggleSwitch checked={weatherPrefs.showWind} />
                      </button>
                    </div>
                  </div>
                )}

                {/* SOTTOMENU 3: GOOGLE CALENDAR */}
                {activeSubmenu === "calendar" && (
                  <div className="space-y-2.5 px-1">
                    <button
                      onClick={() =>
                        onUpdateCalendarPrefs({
                          showPastEvents: !calendarPrefs.showPastEvents,
                        })
                      }
                      className="flex w-full items-center justify-between rounded-xl border border-black/5 bg-black/[0.03] px-2.5 py-2 text-xs font-medium hover:bg-black/10 dark:border-white/10 dark:bg-white/[0.04]"
                    >
                      <span>Mostra eventi passati di oggi</span>
                      <ToggleSwitch checked={calendarPrefs.showPastEvents} />
                    </button>

                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          onRefreshGoogle();
                          onClose();
                        }}
                        disabled={!googleAuthenticated}
                        className="flex-1 rounded-xl bg-indigo-500/15 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-500/25 disabled:opacity-40 dark:text-indigo-300"
                      >
                        Sincronizza ora
                      </button>
                      <button
                        onClick={() => {
                          onManageGoogle();
                          onClose();
                        }}
                        className="flex-1 rounded-xl bg-indigo-500 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
                      >
                        {googleAuthenticated ? "Disconnetti" : "Connetti"}
                      </button>
                    </div>
                  </div>
                )}

                {/* SOTTOMENU 4: GOOGLE DRIVE */}
                {activeSubmenu === "drive" && (
                  <div className="space-y-2.5 px-1">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase opacity-60 mb-1">
                        Numero file recenti nella tendina
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[2, 3, 4].map((count) => (
                          <button
                            key={count}
                            onClick={() => onUpdateDrivePrefs({ maxItems: count })}
                            className={`rounded-xl py-1 text-xs font-semibold transition ${
                              drivePrefs.maxItems === count
                                ? "bg-violet-500 text-white"
                                : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                            }`}
                          >
                            {count} file
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        onOpenBrowserUrl("https://drive.google.com");
                        onClose();
                      }}
                      className="w-full rounded-xl bg-violet-500/15 py-1.5 text-xs font-semibold text-violet-600 transition hover:bg-violet-500/25 dark:text-violet-300"
                    >
                      Apri Google Drive nel browser
                    </button>
                  </div>
                )}

                {/* SOTTOMENU 5: MONITORAGGIO CPU/RAM */}
                {activeSubmenu === "sysmon" && (
                  <div className="space-y-1.5 px-1">
                    <div className="text-[10px] font-semibold uppercase opacity-60">
                      Metriche visibili nella tendina
                    </div>
                    <button
                      onClick={() =>
                        onUpdateSysMonPrefs({
                          showCpuCompact: !sysMonPrefs.showCpuCompact,
                        })
                      }
                      className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <span>Evidenzia utilizzo CPU (%)</span>
                      <ToggleSwitch checked={sysMonPrefs.showCpuCompact} />
                    </button>
                    <button
                      onClick={() =>
                        onUpdateSysMonPrefs({
                          showRamCompact: !sysMonPrefs.showRamCompact,
                        })
                      }
                      className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <span>Evidenzia utilizzo RAM (%)</span>
                      <ToggleSwitch checked={sysMonPrefs.showRamCompact} />
                    </button>
                  </div>
                )}

                {/* SOTTOMENU 6: CONTROLLI VOLUME */}
                {activeSubmenu === "volume" && (
                  <div className="space-y-2.5 px-1">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase opacity-60 mb-1">
                        Incremento rotellina mouse sull'icona
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[2, 5, 10].map((step) => (
                          <button
                            key={step}
                            onClick={() => onUpdateVolumePrefs({ wheelStep: step })}
                            className={`rounded-xl py-1 text-xs font-semibold transition ${
                              volumePrefs.wheelStep === step
                                ? "bg-sky-500 text-white"
                                : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                            }`}
                          >
                            ±{step}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={onToggleMute}
                      className="w-full rounded-xl bg-sky-500/15 py-1.5 text-xs font-semibold text-sky-600 transition hover:bg-sky-500/25 dark:text-sky-300"
                    >
                      Attiva / Disattiva Muto
                    </button>
                  </div>
                )}

                {/* SOTTOMENU 7: TIMER POMODORO */}
                {activeSubmenu === "pomodoro" && (
                  <div className="space-y-2.5 px-1">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase opacity-60 mb-1">
                        Durata sessione Focus
                      </label>
                      <div className="grid grid-cols-4 gap-1">
                        {[15, 25, 45, 60].map((mins) => (
                          <button
                            key={mins}
                            onClick={() =>
                              onUpdatePomodoroPrefs({ focusMinutes: mins })
                            }
                            className={`rounded-xl py-1 text-xs font-semibold transition ${
                              pomodoroPrefs.focusMinutes === mins
                                ? "bg-rose-500 text-white"
                                : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                            }`}
                          >
                            {mins}m
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold uppercase opacity-60 mb-1">
                        Durata Pausa Breve
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[5, 10].map((mins) => (
                          <button
                            key={mins}
                            onClick={() =>
                              onUpdatePomodoroPrefs({ shortBreakMinutes: mins })
                            }
                            className={`rounded-xl py-1 text-xs font-semibold transition ${
                              pomodoroPrefs.shortBreakMinutes === mins
                                ? "bg-rose-500 text-white"
                                : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                            }`}
                          >
                            {mins} min
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        onUpdatePomodoroPrefs({
                          soundEnabled: !pomodoroPrefs.soundEnabled,
                        })
                      }
                      className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <span>Segnale sonoro a fine ciclo</span>
                      <ToggleSwitch checked={pomodoroPrefs.soundEnabled} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    );
  }
);
