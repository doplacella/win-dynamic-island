import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { SettingsSectionsContext } from "./context";
import {
  APPEARANCE_SUBTABS,
  type AppearanceSubtab,
  type NotchAcrylicStatus,
} from "./appearance/constants";
import { AppearanceLivePreview } from "./appearance/AppearanceLivePreview";
import { AppearanceThemeTab } from "./appearance/AppearanceThemeTab";
import { AppearanceSurfaceTab } from "./appearance/AppearanceSurfaceTab";
import { AppearanceEffectsTab } from "./appearance/AppearanceEffectsTab";
import { AppearanceMotionTab } from "./appearance/AppearanceMotionTab";

export const AppearanceSettingsSection: React.FC<{
  ctx: SettingsSectionsContext;
}> = ({ ctx }) => {
  const {
    activeSection,
    appearance,
    updateAppearance,
    effectiveTheme,
    osTheme,
    previewExpanded,
    setPreviewExpanded,
  } = ctx;

  const [activeSubtab, setActiveSubtab] = useState<AppearanceSubtab>("theme");
  const [acrylicStatus, setAcrylicStatus] =
    useState<NotchAcrylicStatus | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    invoke<NotchAcrylicStatus>("get_notch_acrylic_status")
      .then(setAcrylicStatus)
      .catch(() => {});
    listen<NotchAcrylicStatus>("system:acrylic-status", (event) => {
      setAcrylicStatus(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  if (activeSection !== "appearance") return null;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-lg font-bold">Aspetto & Motion</h1>
        <p className="text-xs opacity-65">
          Personalizza stile della barra, trasparenza, effetti GPU e fisica dell'animazione.
        </p>
      </div>

      {/* Sotto-linguette navigazione */}
      <div
        role="tablist"
        aria-label="Categorie Aspetto e Motion"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-zinc-200 bg-zinc-100/90 p-1 md:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900"
      >
        {APPEARANCE_SUBTABS.map((tab) => {
          const isActive = activeSubtab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              title={tab.title}
              onClick={() => setActiveSubtab(tab.id)}
              className={`flex items-center justify-center rounded-xl px-1.5 py-2 text-center text-[11px] font-semibold leading-tight transition cursor-pointer ${
                isActive
                  ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Anteprima live compatta sempre visibile su tutte le linguette */}
      <AppearanceLivePreview
        appearance={appearance}
        effectiveTheme={effectiveTheme}
        previewExpanded={previewExpanded}
        setPreviewExpanded={setPreviewExpanded}
      />

      {activeSubtab === "theme" && (
        <AppearanceThemeTab
          appearance={appearance}
          updateAppearance={updateAppearance}
          effectiveTheme={effectiveTheme}
          osTheme={osTheme}
        />
      )}

      {activeSubtab === "surface" && (
        <AppearanceSurfaceTab
          appearance={appearance}
          updateAppearance={updateAppearance}
        />
      )}

      {activeSubtab === "effects" && (
        <AppearanceEffectsTab
          appearance={appearance}
          updateAppearance={updateAppearance}
          acrylicStatus={acrylicStatus}
        />
      )}

      {activeSubtab === "motion" && (
        <AppearanceMotionTab
          appearance={appearance}
          updateAppearance={updateAppearance}
          setPreviewExpanded={setPreviewExpanded}
        />
      )}
    </div>
  );
};
