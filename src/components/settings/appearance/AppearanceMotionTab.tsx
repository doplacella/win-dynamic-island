import React, { useEffect, useRef } from "react";
import type { AppearancePreferences, MotionPreset } from "../../../types/plugins";
import { MOTION_PRESETS } from "../../../utils/motionPresets";
import { ToggleSwitch } from "../shared";

interface AppearanceMotionTabProps {
  appearance: AppearancePreferences;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
  setPreviewExpanded: React.Dispatch<React.SetStateAction<boolean>>;
}

export const AppearanceMotionTab: React.FC<AppearanceMotionTabProps> = ({
  appearance,
  updateAppearance,
  setPreviewExpanded,
}) => {
  const previewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
      }
    };
  }, []);

  return (
  <div role="tabpanel" className="space-y-4">
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Animazione Espansione (Motion)
          </h2>
          <p className="text-[11px] opacity-60">
            Attiva o disattiva l'animazione verticale e scegli la fisica del movimento.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            updateAppearance({
              animationsEnabled: !appearance.animationsEnabled,
            })
          }
          aria-label="Attiva o disattiva animazioni motion"
          className="shrink-0 cursor-pointer"
        >
          <ToggleSwitch checked={appearance.animationsEnabled} />
        </button>
      </div>

      <div
        className={`space-y-2 border-t border-zinc-200 pt-3 transition-opacity dark:border-zinc-800 ${
          appearance.animationsEnabled
            ? "opacity-100"
            : "opacity-45 pointer-events-none"
        }`}
      >
        <div className="text-xs font-semibold">Tipologia di Motion</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {MOTION_PRESETS.map((preset) => {
            const isSelected = appearance.motionPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  updateAppearance({
                    motionPreset: preset.id as MotionPreset,
                  });
                  setPreviewExpanded(true);
                  if (previewTimerRef.current !== null) {
                    window.clearTimeout(previewTimerRef.current);
                  }
                  previewTimerRef.current = window.setTimeout(() => {
                    previewTimerRef.current = null;
                    setPreviewExpanded(false);
                  }, 900);
                }}
                className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  isSelected
                    ? "wdi-accent-border-strong wdi-accent-soft wdi-accent-ring"
                    : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:bg-zinc-800/70"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    {preset.label}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-bold ${
                      isSelected
                        ? "wdi-accent-solid"
                        : "bg-black/5 opacity-70 dark:bg-white/10"
                    }`}
                  >
                    {preset.badge}
                  </span>
                </div>
                <div className="mt-1 text-[10.5px] opacity-65">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  </div>
  );
};
