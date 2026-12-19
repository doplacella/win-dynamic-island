import React from "react";
import { SidebarStaticPluginIcon, ToggleSwitch } from "./shared";
import type { SettingsSectionsContext } from "./context";

export const BarSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    plugins,
    activeWidgetsCount,
    togglePlugin,
    enableAllPlugins,
    resetPluginOrder,
    draggingTileId,
    tileRefs,
    tileDragSessionRef,
    settings,
    selectMonitor,
    setHideInFullscreen,
    barBehaviorPrefs,
    updateBarBehaviorPrefs,
    compactPrefs,
    handleSelectSection
  } = ctx;

  return (
    <>
        {/* 1. SEZIONE: BARRA & MONITOR */}
        {activeSection === "bar" && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Barra & Monitor</h1>
                <p className="text-xs opacity-65">
                  Scegli quali icone mostrare, il loro ordine nella barra e lo schermo su cui ancorare la linguetta.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                {activeWidgetsCount}/{plugins.length} attivi
              </span>
            </div>

            {/* Card Ordine e Visibilità Icone */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Ordine e Visibilità Icone
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Trascina i tile per riordinare le icone nella barra e usa l'interruttore in alto a destra per attivarli o nasconderli.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeWidgetsCount < plugins.length && (
                    <button
                      type="button"
                      onClick={enableAllPlugins}
                      className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
                    >
                      Attiva tutti
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetPluginOrder}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Ripristina ordine
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {plugins.map((plugin) => {
                  const isDragging = draggingTileId === plugin.id;
                  return (
                    <div
                      key={plugin.id}
                      ref={(el) => {
                        tileRefs.current[plugin.id] = el;
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        if ((e.target as HTMLElement).closest("button")) return;
                        e.preventDefault();
                        tileDragSessionRef.current = {
                          id: plugin.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          activated: false,
                          didReorder: false,
                        };
                      }}
                      style={
                        isDragging
                          ? {
                              borderColor: "var(--wdi-accent)",
                              boxShadow: "0 0 0 2px var(--wdi-accent-soft)",
                            }
                          : undefined
                      }
                      title={`${plugin.label} · Trascina per riordinare`}
                      className={`group relative flex min-h-[84px] select-none touch-none flex-col items-center justify-center rounded-xl border px-2.5 pb-2.5 pt-6 text-center transition ${
                        isDragging
                          ? "z-20 scale-[1.03] bg-white shadow-md dark:bg-zinc-800 cursor-grabbing"
                          : plugin.enabled
                          ? "border-zinc-200/90 bg-zinc-50/80 hover:border-zinc-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/70 cursor-grab"
                          : "border-zinc-200/60 bg-zinc-100/50 hover:bg-zinc-100/80 dark:border-zinc-800/60 dark:bg-zinc-950/30 dark:hover:bg-zinc-900/50 cursor-grab"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => togglePlugin(plugin.id)}
                        title={
                          plugin.enabled
                            ? "Disattiva icona nella barra"
                            : "Attiva icona nella barra"
                        }
                        aria-label={`Attiva o disattiva ${plugin.label}`}
                        className="absolute right-2 top-2 flex items-center cursor-pointer"
                      >
                        <ToggleSwitch size="sm" checked={plugin.enabled} />
                      </button>

                      <div
                        style={
                          plugin.enabled
                            ? {
                                backgroundColor: "var(--wdi-accent-soft)",
                                color: "var(--wdi-accent)",
                              }
                            : undefined
                        }
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                          plugin.enabled
                            ? "opacity-100"
                            : "bg-zinc-200/70 text-zinc-500 opacity-50 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        <SidebarStaticPluginIcon
                          id={plugin.id}
                          className="h-5 w-5 shrink-0 text-current"
                        />
                      </div>

                      <span
                        className={`mt-1.5 line-clamp-2 w-full text-[11px] font-semibold leading-tight transition ${
                          plugin.enabled ? "opacity-95" : "opacity-45"
                        }`}
                      >
                        {plugin.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Card Schermo & Comportamento Finestra */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                Monitor & Visibilità a Schermo Intero
              </h2>

              {settings.monitors.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium opacity-75">
                    Schermo di ancoraggio
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {settings.monitors.map((mon) => {
                      const active = mon.id === settings.activeMonitorId;
                      return (
                        <button
                          key={mon.id}
                          type="button"
                          onClick={() => selectMonitor(mon.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition cursor-pointer ${
                            active
                              ? "border-sky-500 bg-sky-500/10 text-sky-700 font-semibold dark:text-sky-300"
                              : "border-zinc-200 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800"
                          }`}
                        >
                          <span className="truncate">{mon.label}</span>
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              active ? "bg-sky-500" : "border border-zinc-400"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Nascondi automaticamente a schermo intero
                  </div>
                  <div className="text-[11px] opacity-60">
                    Nasconde la linguetta durante giochi o video a schermo intero sul monitor attivo.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHideInFullscreen(!settings.hideInFullscreen)
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.hideInFullscreen} />
                </button>
              </div>
            </section>

            {/* Card Overflow & Visibilità Contestuale Barra */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Larghezza Adattiva, Overflow & Privacy
                </h2>
                <p className="text-[11px] opacity-60">
                  La barra da chiusa ora si adatta alla sola riga icone; limita il numero massimo di icone visibili raccogliendo le altre nel cassetto ⋯.
                </p>
              </div>

              <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Icone massime visibili sulla barra
                  </span>
                  <span className="text-[11px] font-bold opacity-75">
                    {barBehaviorPrefs.maxVisibleBarIcons === 0
                      ? "Tutte"
                      : `${barBehaviorPrefs.maxVisibleBarIcons} + ⋯`}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {([0, 6, 7, 8, 10] as const).map((limit) => {
                    const active = barBehaviorPrefs.maxVisibleBarIcons === limit;
                    return (
                      <button
                        key={limit}
                        type="button"
                        onClick={() =>
                          updateBarBehaviorPrefs({ maxVisibleBarIcons: limit })
                        }
                        style={
                          active
                            ? { backgroundColor: "var(--wdi-accent)" }
                            : undefined
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {limit === 0 ? "Tutte" : limit}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Nascondi Riunioni quando microfono/webcam sono spenti
                  </div>
                  <div className="text-[11px] opacity-60">
                    L'icona compare automaticamente appena un'app usa microfono o fotocamera.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateBarBehaviorPrefs({
                      autoHideMeetingsWhenIdle:
                        !barBehaviorPrefs.autoHideMeetingsWhenIdle,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch
                    checked={barBehaviorPrefs.autoHideMeetingsWhenIdle}
                  />
                </button>
              </div>
            </section>

            {/* Card Rotella Mouse & Tasto Destro */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold">
                    Rotella del mouse per ridurre/espandere Ultra-compatta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Scorri verso l'alto sulla riga icone (anche con pannello aperto in hover) per ridurre con transizione fluida; scorri verso il basso sulla pillola per espandere. Sull'icona Volume la rotellina continua a regolare l'audio.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateBarBehaviorPrefs({
                      wheelToggleUltraCompact: !(
                        barBehaviorPrefs.wheelToggleUltraCompact ?? true
                      ),
                    })
                  }
                  className="shrink-0 cursor-pointer"
                >
                  <ToggleSwitch
                    checked={barBehaviorPrefs.wheelToggleUltraCompact ?? true}
                  />
                </button>
              </div>

              <div className="border-t border-zinc-200 pt-3 text-[11px] opacity-70 dark:border-zinc-800">
                <span className="font-semibold">Tasto destro sulla barra:</span> non apre più le Impostazioni. Esegue azioni rapide sulle icone (es. Volume → Muto, Media → Play/Pausa, Riunioni → Mute Mic, Focus → Avvia/Pausa timer, Screenshot → Cattura) e alterna la modalità Ultra-compatta sullo sfondo della barra o sulla pillola.
              </div>
            </section>

            {/* Collegamento rapido alla nuova sezione dedicata Pillole Ultra-compatta */}
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Pillole in Modalità Ultra-compatta
                </h2>
                <p className="text-[11px] opacity-60">
                  {compactPrefs.enabled
                    ? "Configura Privacy, Media, Pomodoro, Meteo, Mail Gmail, WhatsApp, Calendar e Batteria nella sezione dedicata."
                    : "Attualmente disattivate. Aprila per riattivarle e scegliere quali indicatori mostrare."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectSection("pills")}
                style={{
                  backgroundColor: "var(--wdi-accent-soft)",
                  color: "var(--wdi-accent)",
                }}
                className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition hover:opacity-85 cursor-pointer"
              >
                Gestisci pillole →
              </button>
            </section>
          </div>
        )}

    </>
  );
};
