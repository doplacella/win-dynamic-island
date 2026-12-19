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
  );
};
