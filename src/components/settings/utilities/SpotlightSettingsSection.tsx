import React from "react";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

{/* 13C. WIDGET: RICERCA SPOTLIGHT */}
export const SpotlightSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    settings,
  } = ctx;

  if (activeSection !== "spotlight" || !selectedPluginObj) return null;

  return (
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
  );
};
