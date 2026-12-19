import React from "react";
import { WeatherIconStyle } from "../../types/plugins";
import { WeatherConditionGraphic } from "../WeatherConditionGraphic";
import { ToggleSwitch } from "./shared";
import type { SettingsSectionsContext } from "./context";

export const UtilitiesSystemSettings: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    settings,
    appearance,
    updateAppearance,
    screenshots,
    screenshotPrefs,
    updateScreenshotPrefs,
    copiedId,
    folderError,
    folderDraft,
    setFolderDraft,
    refreshScreenshots,
    setCustomFolder,
    captureNow,
    openScreenshotFile,
    openScreenshotsFolder,
    copyScreenshotToClipboard,
    clipboard,
    clipboardPrefs,
    updateClipboardPrefs,
    clipboardFeedbackId,
    triggerClipboardItem,
    togglePinClipboardItem,
    deleteClipboardItem,
    clearClipboardHistory,
    setClipboardTracking,
    setClipboardSaveImages,
    setClipboardMaxItems,
    dropShelf,
    dropShelfPrefs,
    updateDropShelfPrefs,
    clearDropShelf,
    notes,
    notesPrefs,
    updateNotesPrefs,
    newNoteDraft,
    setNewNoteDraft,
    newNoteIsTodo,
    setNewNoteIsTodo,
    addNoteItem,
    toggleNoteDone,
    toggleNotePin,
    deleteNoteItem,
    clearCompletedNotes,
    pomodoroPrefs,
    updatePomodoroPrefs,
    weather,
    weatherPrefs,
    updateWeatherPrefs,
    cityDraft,
    setCityDraft,
    refreshWeather,
    google,
    googleContacts,
    isRefreshingContacts,
    refreshContacts,
    setShowGoogleModal,
    setEditingOauth,
    whatsapp,
    whatsappPrefs,
    updateWhatsAppPrefs,
    refreshWhatsApp,
    markAllWhatsAppRead,
    clearAllWhatsApp,
    openWhatsApp,
    contactsPrefs,
    updateContactsPrefs,
    quickActions,
    quickActionsPrefs,
    updateQuickActionsPrefs,
    quickActionError,
    quickBusyAction,
    toggleBluetooth,
    toggleWifi,
    toggleAirplaneMode,
    emptyRecycleBin,
    runSystemAction
  } = ctx;

  return (
    <>
        {/* 7. WIDGET: SCREENSHOT */}
        {activeSection === "screenshot" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Screenshot</h1>
                <p className="text-xs opacity-65">
                  Avvia rapidamente lo Strumento di cattura Windows e sfoglia gli ultimi screenshot nella raccolta stile CD.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("screenshot")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Cartella Screenshot Monitorata
                  </h2>
                  <p className="truncate text-[11px] font-mono opacity-65 mt-0.5">
                    {screenshots.folderPath || "Rilevamento automatico..."}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={captureNow}
                    className="rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-cyan-400 cursor-pointer"
                  >
                    Cattura ora
                  </button>
                  <button
                    type="button"
                    onClick={openScreenshotsFolder}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    Apri cartella
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setCustomFolder(folderDraft.trim() || null);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={folderDraft}
                  onChange={(e) => setFolderDraft(e.target.value)}
                  placeholder="Percorso personalizzato (vuoto = cartella Screenshot di Windows)"
                  className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-500/25 dark:text-cyan-300 cursor-pointer"
                >
                  Applica
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFolderDraft("");
                    setCustomFolder(null);
                  }}
                  className="shrink-0 rounded-xl border border-zinc-300 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Auto
                </button>
              </form>

              {folderError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] text-rose-600 dark:text-rose-300">
                  {folderError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Screenshot nella raccolta CD
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[5, 8, 12].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() =>
                          updateScreenshotPrefs({ maxItems: count })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          screenshotPrefs.maxItems === count
                            ? "bg-cyan-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        Ultimi {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Clic sulla copertina centrale
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "copy", label: "Copia immagine" },
                        { id: "open", label: "Apri file" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateScreenshotPrefs({ defaultCoverAction: opt.id })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          screenshotPrefs.defaultCoverAction === opt.id
                            ? "bg-cyan-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Ultimi Screenshot Rilevati ({screenshots.items.length})
                </h2>
                <button
                  type="button"
                  onClick={refreshScreenshots}
                  className="text-[11px] font-semibold text-cyan-600 hover:underline dark:text-cyan-400 cursor-pointer"
                >
                  Aggiorna elenco
                </button>
              </div>

              {screenshots.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessuno screenshot trovato nella cartella monitorata.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {screenshots.items
                    .slice(0, screenshotPrefs.maxItems)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="group overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div
                          onClick={() => openScreenshotFile(item.filePath)}
                          className="relative aspect-video w-full overflow-hidden bg-zinc-900 cursor-pointer"
                        >
                          <img
                            src={item.thumbnailDataUrl}
                            alt={item.fileName}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-2">
                          <div className="truncate text-[11px] font-semibold">
                            {item.fileName}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between">
                            <span className="text-[10px] opacity-60">
                              {item.timeLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                copyScreenshotToClipboard(
                                  item.id,
                                  item.filePath
                                )
                              }
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                                copiedId === item.id
                                  ? "bg-emerald-500 text-white"
                                  : "bg-cyan-500/15 text-cyan-700 hover:bg-cyan-500/25 dark:text-cyan-300"
                              }`}
                            >
                              {copiedId === item.id ? "Copiato" : "Copia"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 8. WIDGET UNIFICATO: APPUNTI & AREA DI APPOGGIO FILE */}
        {activeSection === "clipboard" && selectedPluginObj && (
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

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Voci in Cronologia ({clipboard.items.length})
                </h2>

                {clipboard.items.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => clearClipboardHistory(false)}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Svuota non fissati
                    </button>
                    <button
                      type="button"
                      onClick={() => clearClipboardHistory(true)}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                    >
                      Svuota tutto
                    </button>
                  </div>
                )}
              </div>

              {clipboard.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessun elemento salvato. Copia un testo o un'immagine in qualsiasi applicazione Windows per vederlo qui.
                </div>
              ) : (
                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {clipboard.items.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 ${
                        item.pinned
                          ? "border-orange-500/40 bg-orange-500/[0.06]"
                          : "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/50"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {item.itemType === "image" ? (
                          <div className="flex items-center gap-2.5">
                            {item.imageDataUrl && (
                              <img
                                src={item.imageDataUrl}
                                alt={item.preview}
                                className="h-11 w-16 shrink-0 rounded-lg border border-black/10 bg-white object-cover dark:border-white/15 dark:bg-zinc-900"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-semibold">
                                {item.preview}
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-[10.5px] opacity-60">
                                {item.pinned && (
                                  <span className="font-bold text-orange-600 dark:text-orange-300">
                                    Fissato
                                  </span>
                                )}
                                <span className="rounded bg-violet-500/20 px-1 font-bold text-violet-700 dark:text-violet-300">
                                  IMG
                                </span>
                                <span>{item.timeLabel}</span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="line-clamp-2 break-all text-xs font-medium">
                              {item.preview}
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-[10.5px] opacity-60">
                              {item.pinned && (
                                <span className="font-bold text-orange-600 dark:text-orange-300">
                                  Fissato
                                </span>
                              )}
                              <span>{item.timeLabel}</span>
                              <span>· {item.charCount} caratteri</span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePinClipboardItem(item.id)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            item.pinned
                              ? "border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300"
                              : "border-zinc-200 bg-white opacity-75 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800"
                          }`}
                        >
                          {item.pinned ? "Fissato" : "Fissa"}
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerClipboardItem(item.id, false)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            clipboardFeedbackId === item.id
                              ? "bg-emerald-500 text-white"
                              : "bg-orange-500/15 text-orange-700 hover:bg-orange-500/25 dark:text-orange-300"
                          }`}
                        >
                          {clipboardFeedbackId === item.id ? "Copiato" : "Copia"}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteClipboardItem(item.id)}
                          title="Elimina voce"
                          className="rounded-lg border border-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 9. WIDGET: NOTE RAPIDE / TO-DO */}
        {activeSection === "notes" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Focus (Note & Timer)</h1>
                <p className="text-xs opacity-65">
                  Pannello unificato con Note Rapide / To-Do a sinistra e Timer Pomodoro a destra.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("notes")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Modalità predefinita nuovo elemento
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: true, label: "☑ Attività To-Do" },
                      { id: false, label: "✎ Nota semplice" },
                    ].map((opt) => (
                      <button
                        key={String(opt.id)}
                        type="button"
                        onClick={() => {
                          setNewNoteIsTodo(opt.id);
                          updateNotesPrefs({ defaultIsTodo: opt.id });
                        }}
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          notesPrefs.defaultIsTodo === opt.id
                            ? "bg-yellow-500 text-zinc-950 shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:border-l sm:border-zinc-200 sm:pl-4 dark:sm:border-zinc-800">
                  <div>
                    <div className="text-xs font-semibold">
                      Mostra attività completate
                    </div>
                    <div className="text-[11px] opacity-60">
                      Mantieni visibili le voci già spuntate.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateNotesPrefs({
                        showCompleted: !notesPrefs.showCompleted,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={notesPrefs.showCompleted} />
                  </button>
                </div>
              </div>

              {/* Aggiungi nota o attività */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newNoteDraft.trim()) return;
                  addNoteItem(newNoteDraft.trim(), newNoteIsTodo);
                  setNewNoteDraft("");
                }}
                className="flex gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
              >
                <button
                  type="button"
                  onClick={() => setNewNoteIsTodo((v) => !v)}
                  className="shrink-0 rounded-xl border border-yellow-500/40 bg-yellow-500/15 px-2.5 py-1.5 text-xs font-bold text-yellow-800 dark:text-yellow-300 cursor-pointer"
                >
                  {newNoteIsTodo ? "☑ To-Do" : "✎ Nota"}
                </button>
                <input
                  type="text"
                  value={newNoteDraft}
                  onChange={(e) => setNewNoteDraft(e.target.value)}
                  placeholder="Scrivi una nota o un'attività..."
                  className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-yellow-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="submit"
                  disabled={!newNoteDraft.trim()}
                  className="shrink-0 rounded-xl bg-yellow-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-yellow-400 disabled:opacity-40 cursor-pointer"
                >
                  Aggiungi
                </button>
              </form>
            </section>

            {/* Elenco completo note */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Elementi Salvati ({notes.items.length})
                </h2>
                {notes.items.some((i) => i.done) && (
                  <button
                    type="button"
                    onClick={clearCompletedNotes}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                  >
                    Elimina completati
                  </button>
                )}
              </div>

              {notes.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessuna nota o attività salvata.
                </div>
              ) : (
                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {notes.items.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                        item.pinned
                          ? "border-yellow-500/40 bg-yellow-500/[0.06]"
                          : "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/50"
                      }`}
                    >
                      <div
                        onClick={() => {
                          if (item.isTodo) toggleNoteDone(item.id);
                        }}
                        className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                          item.isTodo ? "cursor-pointer" : ""
                        }`}
                      >
                        {item.isTodo ? (
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                              item.done
                                ? "border-emerald-500 bg-emerald-500 text-white"
                                : "border-zinc-400"
                            }`}
                          >
                            {item.done ? "✓" : ""}
                          </span>
                        ) : (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-yellow-500" />
                        )}

                        <div className="min-w-0 flex-1">
                          <div
                            className={`truncate text-xs font-medium ${
                              item.done ? "line-through opacity-50" : ""
                            }`}
                          >
                            {item.text}
                          </div>
                          <div className="text-[10px] opacity-60">
                            {item.isTodo ? "To-Do" : "Nota"} · {item.timeLabel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleNotePin(item.id)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            item.pinned
                              ? "border-yellow-500/40 bg-yellow-500/15 text-yellow-700 dark:text-yellow-300"
                              : "border-zinc-200 bg-white opacity-75 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800"
                          }`}
                        >
                          {item.pinned ? "In evidenza" : "Fissa"}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteNoteItem(item.id)}
                          className="rounded-lg border border-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">Timer Pomodoro (Sezione Destra)</h2>
              <div>
                <div className="mb-2 text-xs font-semibold">
                  Durata sessione Focus
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 25, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        updatePomodoroPrefs({ focusMinutes: mins })
                      }
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        pomodoroPrefs.focusMinutes === mins
                          ? "bg-rose-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="mb-2 text-xs font-semibold">Pausa Breve</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[5, 10].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          updatePomodoroPrefs({ shortBreakMinutes: mins })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          pomodoroPrefs.shortBreakMinutes === mins
                            ? "bg-rose-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-semibold">Pausa Lunga</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[15, 20, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          updatePomodoroPrefs({ longBreakMinutes: mins })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          pomodoroPrefs.longBreakMinutes === mins
                            ? "bg-rose-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Segnale sonoro al termine del ciclo
                  </div>
                  <div className="text-[11px] opacity-60">
                    Riproduce un avviso acustico quando scade il timer.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updatePomodoroPrefs({
                      soundEnabled: !pomodoroPrefs.soundEnabled,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={pomodoroPrefs.soundEnabled} />
                </button>
              </div>
            </section>
          </div>
        )}

        {/* 10. WIDGET: METEO LOCALE */}
        {activeSection === "weather" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Meteo Locale</h1>
                <p className="text-xs opacity-65">
                  Configura la località, l'unità di misura, il set icone e le informazioni mostrati nella tendina Meteo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("weather")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold">Località</label>
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-300">
                    Attiva:{" "}
                    {weather
                      ? weather.city
                      : weatherPrefs.city || "Automatica (IP)"}
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateWeatherPrefs({ city: cityDraft.trim() });
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={cityDraft}
                    onChange={(e) => setCityDraft(e.target.value)}
                    placeholder="Inserisci città (es. Torino, Milano) o lascia vuoto per Auto"
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-amber-500 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-400 cursor-pointer"
                  >
                    Salva
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCityDraft("");
                      updateWeatherPrefs({ city: "" });
                      refreshWeather();
                    }}
                    className="shrink-0 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Auto (IP)
                  </button>
                </form>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">
                      Città preferite rapide (max 3)
                    </div>
                    <div className="text-[11px] opacity-60">
                      Mostrate come pillole cliccabili nel pannello Meteo Locale.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={
                      !cityDraft.trim() ||
                      (weatherPrefs.savedCities ?? []).length >= 3 ||
                      (weatherPrefs.savedCities ?? []).some(
                        (c) => c.toLowerCase() === cityDraft.trim().toLowerCase()
                      )
                    }
                    onClick={() => {
                      const clean = cityDraft.trim();
                      if (!clean) return;
                      updateWeatherPrefs({
                        savedCities: [...(weatherPrefs.savedCities ?? []), clean].slice(0, 3),
                      });
                    }}
                    className="shrink-0 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-500/25 disabled:opacity-40 dark:text-amber-300 cursor-pointer"
                  >
                    + Salva attuale
                  </button>
                </div>
                {(weatherPrefs.savedCities ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(weatherPrefs.savedCities ?? []).map((cityItem) => (
                      <div
                        key={cityItem}
                        className="flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs font-semibold"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setCityDraft(cityItem);
                            updateWeatherPrefs({ city: cityItem });
                          }}
                          className="cursor-pointer hover:underline"
                        >
                          {cityItem}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateWeatherPrefs({
                              savedCities: (weatherPrefs.savedCities ?? []).filter(
                                (c) => c !== cityItem
                              ),
                            })
                          }
                          className="ml-0.5 text-rose-500 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Unità di temperatura
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(["C", "F"] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => updateWeatherPrefs({ unit })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        weatherPrefs.unit === unit
                          ? "bg-amber-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {unit === "C" ? "Celsius (°C)" : "Fahrenheit (°F)"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="text-xs font-semibold">
                  Dettagli visibili nella tendina del plugin
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs">Temperatura Massima / Minima</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateWeatherPrefs({
                        showMinMax: !weatherPrefs.showMinMax,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={weatherPrefs.showMinMax} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs">Percentuale Umidità</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateWeatherPrefs({
                        showHumidity: !weatherPrefs.showHumidity,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={weatherPrefs.showHumidity} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs">Velocità Vento</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateWeatherPrefs({ showWind: !weatherPrefs.showWind })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={weatherPrefs.showWind} />
                  </button>
                </div>
              </div>

              {/* Selezione stile icone meteo: Attuali vs Meteocons */}
              <div className="space-y-2.5 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">
                      Set Icone Condizioni Meteo
                    </div>
                    <div className="text-[11px] opacity-60">
                      Scegli tra le icone lineari attuali e le icone meteo colorate con sfumature Meteocons.
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold opacity-75">
                    {(appearance.weatherIconStyle ?? "classic") === "meteocons"
                      ? "Meteocons"
                      : "Lineari Attuali"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: "classic" as WeatherIconStyle,
                        label: "Icone Lineari Attuali",
                        desc: "Tracciato minimale coerente con la barra",
                      },
                      {
                        id: "meteocons" as WeatherIconStyle,
                        label: "Meteocons",
                        desc: "Icone meteo colorate con sfumature giorno/notte",
                      },
                    ] as const
                  ).map((opt) => {
                    const selected =
                      (appearance.weatherIconStyle ?? "classic") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateAppearance({ weatherIconStyle: opt.id })
                        }
                        style={
                          selected
                            ? {
                                borderColor: "var(--wdi-accent)",
                                backgroundColor: "var(--wdi-accent-soft)",
                              }
                            : undefined
                        }
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                          selected
                            ? "ring-1 ring-current/30"
                            : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60"
                        }`}
                      >
                        <div className="mb-2 flex w-full items-center justify-around rounded-lg border border-zinc-200/80 bg-white/80 py-2 px-2 dark:border-zinc-800 dark:bg-zinc-900">
                          <WeatherConditionGraphic
                            condition="clear"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="partly-cloudy"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="rain"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="storm"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="clear"
                            isDay={false}
                            style={opt.id}
                            className="h-5 w-5"
                          />
                        </div>
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[10.5px] opacity-60">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

            </section>
          </div>
        )}

        {/* 13B. WIDGET: CONTATTI (GOOGLE CONTACTS + NOTIFICHE WHATSAPP) */}
        {activeSection === "whatsapp" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Contatti</h1>
                <p className="text-xs opacity-65">
                  Griglia preferiti da Google Contacts con ricerca e riordino tramite trascinamento a sinistra, e notifiche WhatsApp a destra.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("whatsapp")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            {/* Card Google Contacts (sezione sinistra) */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Rubrica Preferiti (Sezione Sinistra)
                  </h2>
                  <p className="text-[11px] opacity-60">
                    {!google.authenticated
                      ? "Accedi con il pulsante globale in alto a sinistra per sincronizzare la rubrica."
                      : googleContacts.items.length === 0
                      ? isRefreshingContacts
                        ? "Sincronizzazione rubrica in corso..."
                        : "Nessun contatto caricato nella rubrica."
                      : `${googleContacts.items.length} contatti in rubrica (${googleContacts.items.filter((c) => c.isStarred).length} preferiti).`}
                  </p>
                </div>
                {google.authenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      refreshContacts();
                    }}
                    disabled={isRefreshingContacts}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    {isRefreshingContacts ? "Aggiorno..." : "Aggiorna"}
                  </button>
                )}
              </div>

              {google.authenticated &&
                (googleContacts.contactsError ||
                  !googleContacts.hasContactsAccess) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                    <span className="min-w-0 flex-1 break-words">
                      {googleContacts.contactsError ||
                        "Permesso Contatti mancante: apri il pulsante account in alto a sinistra e premi Ricollega."}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOauth(false);
                        setShowGoogleModal(true);
                      }}
                      className="shrink-0 rounded-lg bg-amber-500/25 px-2 py-1 text-[10.5px] font-bold hover:bg-amber-500/40 cursor-pointer"
                    >
                      Apri account
                    </button>
                  </div>
                )}

              <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Colonne griglia preferiti
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([3, 4] as const).map((cols) => {
                      const active = contactsPrefs.gridColumns === cols;
                      return (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => updateContactsPrefs({ gridColumns: cols })}
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                            active
                              ? "text-white shadow-xs"
                              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                          }`}
                        >
                          {cols} colonne
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Azione al clic sul contatto
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "menu" as const, label: "Azioni" },
                      { id: "whatsapp" as const, label: "WhatsApp" },
                      { id: "email" as const, label: "Email" },
                    ].map((opt) => {
                      const active = contactsPrefs.defaultClickAction === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateContactsPrefs({ defaultClickAction: opt.id })
                          }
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
              </div>

              <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">
                      Formato nome contatti
                    </div>
                    <div className="text-[11px] opacity-60">
                      Scegli come elencare e ordinare i contatti Google nella rubrica e nei tile.
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: "lastFirst" as const, label: "Cognome Nome" },
                      { id: "firstLast" as const, label: "Nome Cognome" },
                    ].map((opt) => {
                      const active =
                        (contactsPrefs.nameFormat ?? "lastFirst") === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateContactsPrefs({ nameFormat: opt.id })
                          }
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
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
                {googleContacts.truncated && (
                  <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10.5px] font-medium text-sky-900 dark:text-sky-200">
                    Limite di sicurezza raggiunto: mostrati i primi{" "}
                    <span className="font-bold">
                      {googleContacts.items.length.toLocaleString("it-IT")}
                    </span>{" "}
                    contatti Google (fino a 10.000).
                  </div>
                )}
                {(contactsPrefs.nameFormat ?? "lastFirst") === "lastFirst" &&
                  googleContacts.items.length > 0 &&
                  googleContacts.items.every(
                    (c) => !c.displayNameLastFirst && !c.familyName
                  ) && (
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] font-medium text-amber-900 dark:text-amber-200">
                      La cache locale attuale precede questo aggiornamento: premi{" "}
                      <span className="font-bold">Aggiorna</span> per caricare i nomi nel formato Cognome Nome.
                    </div>
                  )}
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra foto profilo
                  </div>
                  <div className="text-[11px] opacity-60">
                    Disattiva per usare sempre avatar monogramma ad alto contrasto.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateContactsPrefs({ showPhotos: !contactsPrefs.showPhotos })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={contactsPrefs.showPhotos} />
                </button>
              </div>

              <div className="flex items-center justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() =>
                    updateContactsPrefs({
                      orderedFavoriteIds: [],
                      addedFavoriteIds: [],
                      removedStarredIds: [],
                    })
                  }
                  className="shrink-0 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                >
                  Ripristina ordine e preferiti
                </button>
              </div>
            </section>

            {/* Card Notifiche WhatsApp (sezione destra) */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Notifiche WhatsApp (Sezione Destra)
                </h2>
                <p className="text-[11px] opacity-60">
                  Intercetta le notifiche di WhatsApp Desktop e Web da Windows nella colonna destra del widget Contatti.
                </p>
              </div>
              <div>
                <div className="mb-2 text-xs font-semibold">
                  Numero di messaggi mostrati nella linguetta
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[3, 4, 5, 8, 10].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => updateWhatsAppPrefs({ maxItems: count })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        whatsappPrefs.maxItems === count
                          ? "bg-emerald-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra anteprima testo del messaggio
                  </div>
                  <div className="text-[11px] opacity-60">
                    Disattiva per mostrare solo il mittente e nascondere il contenuto del messaggio.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateWhatsAppPrefs({
                      showPreview: !whatsappPrefs.showPreview,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={whatsappPrefs.showPreview} />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="text-[11px] opacity-70">
                  {whatsapp.unreadCount > 0
                    ? `${whatsapp.unreadCount} messaggi non letti rilevati`
                    : "Nessun messaggio non letto"}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={refreshWhatsApp}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    Aggiorna
                  </button>
                  {whatsapp.unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllWhatsAppRead}
                      className="rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300 cursor-pointer"
                    >
                      Segna letti
                    </button>
                  )}
                  {whatsapp.items.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllWhatsApp}
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                    >
                      Svuota
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openWhatsApp(null)}
                    className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-400 cursor-pointer"
                  >
                    Apri WhatsApp
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 13C. WIDGET: RICERCA SPOTLIGHT */}
        {activeSection === "spotlight" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Ricerca Spotlight</h1>
                <p className="text-xs opacity-65">
                  Ricerca istantanea unificata in Appunti, Note, File Recenti, Google Drive, Calendar, WhatsApp e comandi PC.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("spotlight")}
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
                    Scorciatoia globale di apertura rapida
                  </div>
                  <div className="text-[11px] opacity-60">
                    Richiama Spotlight da qualsiasi finestra Windows (personalizzabile in Automazioni & Scorciatoie).
                  </div>
                </div>
                <kbd className="rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-bold dark:border-zinc-700 dark:bg-zinc-800">
                  {settings.hotkeyBindings?.spotlight ?? "Alt+Space"}
                </kbd>
              </div>
            </section>
          </div>
        )}

        {/* 13D. WIDGET: AZIONI RAPIDE & CONNETTIVITÀ */}
        {activeSection === "quickactions" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Azioni Rapide & Connettività</h1>
                <p className="text-xs opacity-65">
                  Controlla Bluetooth, Wi-Fi, Modalità Aereo, spegnimento display, blocco PC, sospensione, riavvio e svuotamento del Cestino.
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
        )}

    </>
  );
};
