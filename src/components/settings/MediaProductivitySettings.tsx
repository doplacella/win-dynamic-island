import React from "react";
import { GlassSlider } from "../ui/GlassSlider";
import { ToggleSwitch } from "./shared";
import type { SettingsSectionsContext } from "./context";

export const MediaProductivitySettings: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    handleSelectSection,
    mediaPrefs,
    updateMediaPrefs,
    detectedApps,
    refreshDetectedApps,
    toggleAppAllowed,
    volume,
    volumePrefs,
    updateVolumePrefs,
    setVolumePercent,
    toggleMute,
    meetings,
    toggleMicMute,
    launchMeetingPlatform,
    calendarPrefs,
    updateCalendarPrefs,
    toggleSingleCalendar,
    drivePrefs,
    updateDrivePrefs,
    recentFiles,
    recentFilesPrefs,
    updateRecentFilesPrefs,
    isRefreshingRecentFiles,
    refreshRecentFiles,
    openRecentFolder,
    filesSubmenu,
    setFilesSubmenu,
    toggleSingleSharedDrive,
    fileToolsPrefs,
    updateFileToolsPrefs,
    google,
    isGoogleSyncing,
    refreshGoogle,
    connectGoogle,
    setShowGoogleModal,
    setEditingOauth,
    openUrl
  } = ctx;

  return (
    <>
        {/* 3. WIDGET: MEDIA CONTROL (SMTC) */}
        {activeSection === "media" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Media Control (SMTC)</h1>
                <p className="text-xs opacity-65">
                  Rileva i lettori sul PC e personalizza il palco Karaoke nella tendina Media.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("media")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra palco Karaoke nella linguetta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Affianca ai controlli del brano il palco testi sincronizzati a 5 righe con scorrimento fluido.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateMediaPrefs({ showLyrics: !mediaPrefs.showLyrics });
                  }}
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={mediaPrefs.showLyrics} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <span className="text-[11px] opacity-65">
                  La visibilità della pillola Media e del verso Karaoke in Ultra-compatta si gestisce nella sezione <span className="font-semibold">Pillole Ultra-compatta</span>.
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectSection("pills")}
                  className="shrink-0 rounded-lg bg-black/6 px-2.5 py-1 text-[10.5px] font-semibold transition hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 cursor-pointer"
                >
                  Pillole →
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-3.5 sm:grid-cols-2 dark:border-zinc-800">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Stile evidenziazione Karaoke
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: "fill" as const, label: "Fill Karaoke" },
                      { id: "glow" as const, label: "Focus Glow" },
                    ].map((opt) => {
                      const active =
                        (mediaPrefs.karaokeHighlightMode ?? "fill") === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            updateMediaPrefs({ karaokeHighlightMode: opt.id });
                          }}
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? "text-white shadow-xs"
                              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Dimensione testo Karaoke
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "sm" as const, label: "Compatto" },
                      { id: "md" as const, label: "Normale" },
                      { id: "lg" as const, label: "Grande" },
                    ].map((sz) => {
                      const active =
                        (mediaPrefs.karaokeFontSize ?? "md") === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => {
                            updateMediaPrefs({ karaokeFontSize: sz.id });
                          }}
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? "text-white shadow-xs"
                              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                          }`}
                        >
                          {sz.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">
                      Anticipo / Ritardo sincronia testo
                    </div>
                    <div className="text-[11px] opacity-60">
                      Compensa eventuali intro video o ritardi tra audio e testo sincronizzato.
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{
                        backgroundColor: "var(--wdi-accent-soft)",
                        color: "var(--wdi-accent)",
                      }}
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                    >
                      {(mediaPrefs.lyricsOffsetMs ?? 0) > 0
                        ? `+${((mediaPrefs.lyricsOffsetMs ?? 0) / 1000).toFixed(2)}s`
                        : `${((mediaPrefs.lyricsOffsetMs ?? 0) / 1000).toFixed(2)}s`}
                    </span>
                    {(mediaPrefs.lyricsOffsetMs ?? 0) !== 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          updateMediaPrefs({ lyricsOffsetMs: 0 });
                        }}
                        className="rounded-lg border border-zinc-200 px-2 py-0.5 text-[10.5px] font-semibold opacity-75 hover:opacity-100 dark:border-zinc-700 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <GlassSlider
                  min={-3000}
                  max={3000}
                  step={250}
                  value={mediaPrefs.lyricsOffsetMs ?? 0}
                  onChange={(val) => updateMediaPrefs({ lyricsOffsetMs: val })}
                  size="md"
                  formatValue={(v) => (v > 0 ? `+${(v / 1000).toFixed(2)}s` : `${(v / 1000).toFixed(2)}s`)}
                  ariaLabel="Anticipo o ritardo testo Karaoke"
                />
              </div>
            </section>

            <section className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Web Radio Italiane
                </h2>
                <p className="text-[11px] opacity-60">
                  La gestione di stazioni, URL stream e icone TVITALIA si trova nella sezione dedicata Radio.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectSection("radio")}
                style={{
                  backgroundColor: "var(--wdi-accent-soft)",
                  color: "var(--wdi-accent)",
                }}
                className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition hover:opacity-85 cursor-pointer"
              >
                Gestisci Radio →
              </button>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Lettori multimediali rilevati sul PC
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Solo le app abilitate verranno mostrate e comandate dal widget Media.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshDetectedApps}
                  className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300 cursor-pointer"
                >
                  Scansiona ora
                </button>
              </div>

              {detectedApps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessun lettore rilevato al momento. Avvia Spotify, VLC o un browser e premi Scansiona ora.
                </div>
              ) : (
                <div className="space-y-2">
                  {detectedApps.map((app) => (
                    <div
                      key={app.id}
                      onClick={() => toggleAppAllowed(app.id, !app.enabled)}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/50 dark:hover:bg-zinc-800/70 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold">
                            {app.displayName}
                          </span>
                          {app.isActiveSession && (
                            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-600 dark:text-emerald-300">
                              ATTIVO
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] opacity-60">
                          {app.sourceDetail}
                        </div>
                      </div>
                      <ToggleSwitch checked={app.enabled} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 4. WIDGET: CONTROLLI VOLUME */}
        {activeSection === "volume" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Controlli Volume</h1>
                <p className="text-xs opacity-65">
                  Regola il comportamento dell'icona volume e il livello audio principale di Windows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("volume")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold">Livello Audio Master</span>
                  <span className="font-bold tabular-nums text-sky-600 dark:text-sky-400">
                    {volume ? (volume.isMuted ? "Muto" : `${volume.volumePercent}%`) : "--%"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!volume}
                    onClick={toggleMute}
                    className="rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-600 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
                  >
                    {volume?.isMuted ? "Riattiva" : "Muto"}
                  </button>
                  <GlassSlider
                    min={0}
                    max={100}
                    disabled={!volume}
                    value={volume ? (volume.isMuted ? 0 : volume.volumePercent) : 0}
                    onChange={setVolumePercent}
                    accentColor="#0ea5e9"
                    size="md"
                    formatValue={(v) => `${v}%`}
                    ariaLabel="Volume master Windows"
                    className="flex-1"
                  />
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Incremento rotellina del mouse sull'icona della barra
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 5, 10].map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => updateVolumePrefs({ wheelStep: step })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        volumePrefs.wheelStep === step
                          ? "bg-sky-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      ±{step}% per scatto
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 4B. WIDGET: RIUNIONI & PRIVACY */}
        {activeSection === "meetings" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Riunioni & Privacy</h1>
                <p className="text-xs opacity-65">
                  Monitora l'uso hardware di microfono e fotocamera, silenzia il microfono al volo e avvia Zoom, Google Meet o Microsoft Teams.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("meetings")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] opacity-65">
                  La pillola LED privacy in modalità Ultra-compatta si attiva o disattiva nella sezione <span className="font-semibold">Pillole Ultra-compatta</span>.
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectSection("pills")}
                  className="shrink-0 rounded-lg bg-black/6 px-2.5 py-1 text-[10.5px] font-semibold transition hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 cursor-pointer"
                >
                  Pillole →
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Microfono predefinito di sistema
                  </div>
                  <div className="text-[11px] opacity-60">
                    {!meetings.micAvailable
                      ? "Nessun microfono rilevato"
                      : meetings.micMuted
                      ? "Microfono attualmente silenziato (Muto)"
                      : meetings.micInUse
                      ? `In uso da: ${meetings.micApps.join(", ")}`
                      : "Attivo e pronto"}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!meetings.micAvailable}
                  onClick={toggleMicMute}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 cursor-pointer ${
                    meetings.micMuted
                      ? "bg-rose-500 text-white hover:bg-rose-600"
                      : "bg-violet-500/15 text-violet-700 hover:bg-violet-500/25 dark:text-violet-300"
                  }`}
                >
                  {meetings.micMuted ? "Riattiva Microfono" : "Silenzia Microfono"}
                </button>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Test avvio rapido piattaforme
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => launchMeetingPlatform("zoom")}
                    className="rounded-xl border border-blue-500/25 bg-blue-500/10 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 dark:text-blue-300 cursor-pointer"
                  >
                    Apri Zoom
                  </button>
                  <button
                    type="button"
                    onClick={() => launchMeetingPlatform("meet")}
                    className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
                  >
                    Nuovo Google Meet
                  </button>
                  <button
                    type="button"
                    onClick={() => launchMeetingPlatform("teams")}
                    className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
                  >
                    Apri Teams
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 5. WIDGET: GOOGLE CALENDAR */}
        {activeSection === "calendar" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Google Calendar</h1>
                <p className="text-xs opacity-65">
                  Configura la visualizzazione degli eventi giornalieri e degli appuntamenti nella linguetta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("calendar")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra anche gli eventi passati di oggi
                  </div>
                  <div className="text-[11px] opacity-60">
                    Include nella tendina gli appuntamenti già conclusi della giornata odierna.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateCalendarPrefs({
                      showPastEvents: !calendarPrefs.showPastEvents,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={calendarPrefs.showPastEvents} />
                </button>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Numero di appuntamenti mostrati nella linguetta
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[3, 4, 6, 8, 10].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => updateCalendarPrefs({ maxItems: count })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        calendarPrefs.maxItems === count
                          ? "bg-indigo-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">
                      Anticipo avviso Live Activity
                    </div>
                    <div className="text-[11px] opacity-60">
                      Quanti minuti prima espandere automaticamente la linguetta per una riunione.
                    </div>
                  </div>
                  <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300">
                    {calendarPrefs.reminderMinutes ?? 2} min
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {([2, 5, 10, 15] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => updateCalendarPrefs({ reminderMinutes: mins })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        (calendarPrefs.reminderMinutes ?? 2) === mins
                          ? "bg-indigo-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>

              {google.authenticated && (
                <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <div>
                    <div className="text-xs font-semibold">
                      Calendari secondari visibili
                    </div>
                    <div className="text-[11px] opacity-60">
                      Scegli quali calendari Google mostrare insieme al calendario principale.
                    </div>
                  </div>
                  {google.hasCalendarListAccess === false && (
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] font-medium text-amber-900 dark:text-amber-200">
                      Permesso elenco calendari non ancora concesso: premi <span className="font-bold">Ricollega</span> dal pulsante Google in alto a sinistra per mostrare anche i calendari secondari.
                    </div>
                  )}
                  {(google.calendars ?? []).length > 0 && (
                    <div className="space-y-1.5">
                      {(google.calendars ?? []).map((cal) => {
                        const keyId = cal.primary ? "primary" : cal.id;
                        const activeIds = google.enabledCalendarIds;
                        const checked =
                          activeIds === null || activeIds === undefined
                            ? cal.selected || cal.primary
                            : activeIds.includes(cal.id) || (cal.primary && activeIds.includes("primary"));
                        return (
                          <button
                            key={cal.id}
                            type="button"
                            onClick={() => toggleSingleCalendar(keyId)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-left transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:bg-zinc-800/70 cursor-pointer"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                style={{ backgroundColor: cal.backgroundColor || "#6366f1" }}
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                              />
                              <span className="truncate text-xs font-semibold">
                                {cal.summary}
                              </span>
                              {cal.primary && (
                                <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.2 text-[9px] font-bold text-indigo-700 dark:text-indigo-300">
                                  Principale
                                </span>
                              )}
                            </div>
                            <ToggleSwitch checked={checked} size="sm" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

            </section>
          </div>
        )}

        {/* 6. WIDGET: FILE RECENTI & GOOGLE DRIVE (CON SOTTOMENU GOOGLE DRIVE) */}
        {activeSection === "drive" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">File Recenti & Drive</h1>
                <p className="text-xs opacity-65">
                  Configura il numero di elementi visualizzati e gestisci le sorgenti File Recenti Windows e Google Drive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("drive")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            {/* Selettore unico condiviso per File Recenti Windows e Google Drive */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Numero di file recenti mostrati
                  </div>
                  <div className="text-[11px] opacity-60">
                    Applicato in modo identico sia ai file recenti Windows sia a Google Drive.
                  </div>
                </div>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-sky-700 dark:text-sky-300">
                  {recentFilesPrefs.maxItems} file
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 6, 8].map((count) => {
                  const active =
                    recentFilesPrefs.maxItems === count &&
                    drivePrefs.maxItems === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        updateRecentFilesPrefs({ maxItems: count });
                        updateDrivePrefs({ maxItems: count });
                      }}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? "bg-sky-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {count} file
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Sottomenu di navigazione: File Recenti (Dispositivo) / Google Drive */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-200 bg-zinc-100/90 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setFilesSubmenu("local");
                  refreshRecentFiles();
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  filesSubmenu === "local"
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <span>File Recenti (Dispositivo)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFilesSubmenu("drive");
                  if (google.authenticated) refreshGoogle();
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  filesSubmenu === "drive"
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <span>Google Drive</span>
              </button>
            </div>

            {/* SOTTOMENU 1: FILE RECENTI APERTI SUL DISPOSITIVO */}
            {filesSubmenu === "local" && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">
                      Cronologia file recenti Windows
                    </div>
                    <div className="truncate font-mono text-[10.5px] opacity-60">
                      {recentFiles.folderPath || "%APPDATA%\Microsoft\Windows\Recent"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={refreshRecentFiles}
                      className="rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
                    >
                      {isRefreshingRecentFiles ? "Aggiorno..." : "Aggiorna"}
                    </button>
                    <button
                      type="button"
                      onClick={openRecentFolder}
                      className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                    >
                      Apri cartella
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* SOTTOMENU 2: GOOGLE DRIVE & SELEZIONE PUNTUALE DRIVE CONDIVISI */}
            {filesSubmenu === "drive" && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">
                      Includi Drive condivisi
                    </div>
                    <div className="text-[11px] opacity-60">
                      Mostra anche i file modificati nei Drive condivisi e l'autore dell'ultima modifica.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDrivePrefs({
                        includeSharedDrives: !drivePrefs.includeSharedDrives,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={drivePrefs.includeSharedDrives} />
                  </button>
                </div>

                {!google.authenticated && (
                  <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                    <div className="text-[11px] opacity-70">
                      Collega il tuo account Google per caricare i file recenti e i Drive condivisi.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!google.hasClientCredentials) {
                          setEditingOauth(true);
                          setShowGoogleModal(true);
                        } else {
                          connectGoogle();
                        }
                      }}
                      className="shrink-0 rounded-xl bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-500/25 dark:text-violet-300 cursor-pointer"
                    >
                      Connetti Google
                    </button>
                  </div>
                )}

                {/* Selezione puntuale dei singoli Drive condivisi */}
                {google.authenticated && drivePrefs.includeSharedDrives && (
                  <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">
                          Drive condivisi da monitorare
                        </div>
                        <div className="text-[11px] opacity-60">
                          {google.sharedDrives.length === 0
                            ? "Nessun Drive condiviso Workspace rilevato (eventuali cartelle condivise appaiono tra i file recenti)."
                            : (() => {
                                const activeCount =
                                  drivePrefs.enabledSharedDriveIds === null
                                    ? google.sharedDrives.length
                                    : google.sharedDrives.filter((d) =>
                                        drivePrefs.enabledSharedDriveIds?.includes(
                                          d.id
                                        )
                                      ).length;
                                return `${activeCount} di ${google.sharedDrives.length} Drive condivisi selezionati`;
                              })()}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={refreshGoogle}
                          disabled={isGoogleSyncing}
                          className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold opacity-85 transition hover:bg-zinc-100 hover:opacity-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                        >
                          {isGoogleSyncing ? "Aggiorno..." : "Aggiorna"}
                        </button>
                        {google.sharedDrives.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                updateDrivePrefs({ enabledSharedDriveIds: null })
                              }
                              className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-500/25 dark:text-violet-300 cursor-pointer"
                            >
                              Seleziona tutti
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateDrivePrefs({ enabledSharedDriveIds: [] })
                              }
                              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                            >
                              Deseleziona tutti
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {(google.sharedDrivesError || google.driveError) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                        <span className="min-w-0 flex-1">
                          {google.sharedDrivesError || google.driveError}
                        </span>
                        <button
                          type="button"
                          disabled={google.authInProgress}
                          onClick={connectGoogle}
                          className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[10.5px] font-bold text-amber-900 transition hover:bg-amber-500/30 disabled:opacity-50 dark:text-amber-100 cursor-pointer"
                        >
                          Ricollega
                        </button>
                      </div>
                    )}

                    {google.sharedDrives.length > 0 && (
                      <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                        {google.sharedDrives.map((sd) => {
                          const isChecked =
                            drivePrefs.enabledSharedDriveIds === null ||
                            drivePrefs.enabledSharedDriveIds.includes(sd.id);
                          return (
                            <div
                              key={sd.id}
                              onClick={() => toggleSingleSharedDrive(sd.id)}
                              className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 transition cursor-pointer ${
                                isChecked
                                  ? "border-violet-500/35 bg-violet-500/6 dark:bg-violet-400/8"
                                  : "border-zinc-200/80 bg-zinc-50/70 opacity-75 hover:opacity-100 dark:border-zinc-800 dark:bg-zinc-950/50"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <svg
                                  className="h-4 w-4 shrink-0 text-current opacity-80"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
                                  />
                                  <path
                                    strokeLinecap="round"
                                    d="M9 13h6M12 10v6"
                                  />
                                </svg>
                                <span className="truncate text-xs font-semibold">
                                  {sd.name}
                                </span>
                              </div>

                              <ToggleSwitch checked={isChecked} />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => openUrl("https://drive.google.com")}
                    className="rounded-xl bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-600 transition hover:bg-violet-500/25 dark:text-violet-300 cursor-pointer"
                  >
                    Apri Drive
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* 6C. WIDGET: STRUMENTI FILE & UFFICIO */}
        {activeSection === "filetools" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Strumenti File</h1>
                <p className="text-xs opacity-65">
                  Valori predefiniti per ridimensionamento immagini, compressione JPEG e creazione PDF dalla linguetta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("filetools")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Percentuale ridimensionamento predefinita</span>
                  <span className="tabular-nums opacity-75">
                    {fileToolsPrefs.defaultScalePercent}%
                  </span>
                </div>
                <GlassSlider
                  min={10}
                  max={100}
                  step={5}
                  value={fileToolsPrefs.defaultScalePercent}
                  onChange={(val) => updateFileToolsPrefs({ defaultScalePercent: val })}
                  size="md"
                  formatValue={(v) => `${v}%`}
                  ariaLabel="Percentuale ridimensionamento predefinita"
                />
              </div>

              <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Qualità / compressione JPEG predefinita</span>
                  <span className="tabular-nums opacity-75">
                    {fileToolsPrefs.defaultQualityPercent}%
                  </span>
                </div>
                <GlassSlider
                  min={15}
                  max={100}
                  step={5}
                  value={fileToolsPrefs.defaultQualityPercent}
                  onChange={(val) => updateFileToolsPrefs({ defaultQualityPercent: val })}
                  size="md"
                  formatValue={(v) => `${v}%`}
                  ariaLabel="Qualità JPEG predefinita"
                />
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Converti PNG/BMP/WebP in JPEG per compressione spinta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Attiva di default la conversione in JPEG durante il ridimensionamento.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateFileToolsPrefs({
                      defaultConvertToJpeg: !fileToolsPrefs.defaultConvertToJpeg,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={fileToolsPrefs.defaultConvertToJpeg} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Formato pagina Immagini → PDF
                  </div>
                  <div className="text-[11px] opacity-60">
                    Scegli se centrare ogni foto su A4 oppure adattare il foglio all'immagine.
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateFileToolsPrefs({ defaultPdfPageMode: "a4" })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      fileToolsPrefs.defaultPdfPageMode === "a4"
                        ? "bg-sky-500 text-white"
                        : "border border-zinc-200 dark:border-zinc-700"
                    }`}
                  >
                    A4
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateFileToolsPrefs({ defaultPdfPageMode: "fit" })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      fileToolsPrefs.defaultPdfPageMode === "fit"
                        ? "bg-sky-500 text-white"
                        : "border border-zinc-200 dark:border-zinc-700"
                    }`}
                  >
                    Adatta
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

    </>
  );
};
