import React from "react";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

{/* 7. WIDGET: SCREENSHOT */}
export const ScreenshotSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    screenshots,
    screenshotPrefs,
    updateScreenshotPrefs,
    folderError,
    folderDraft,
    setFolderDraft,
    setCustomFolder,
    captureNow,
    openScreenshotsFolder,
  } = ctx;

  if (activeSection !== "screenshot" || !selectedPluginObj) return null;

  return (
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

    </div>
  );
};
