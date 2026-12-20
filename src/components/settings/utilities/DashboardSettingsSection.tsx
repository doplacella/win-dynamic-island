import React from "react";
import type { DashboardProfile } from "../../../types/plugins";
import { normalizeDashboardPrefs } from "../../../utils/dashboardCore";
import { GlassSelect } from "../../ui/GlassSelect";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({
  value: String(h),
  label: `${h < 10 ? "0" : ""}${h}:00`,
}));

export const DashboardSettingsSection: React.FC<{
  ctx: SettingsSectionsContext;
}> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    dashboardPrefs,
    updateDashboardPrefs,
  } = ctx;

  if (activeSection !== "dashboard" || !selectedPluginObj) return null;

  const safePrefs = normalizeDashboardPrefs(dashboardPrefs, {
    activeProfile: "work",
    workStartHour: 9,
    workEndHour: 18,
    personalStartHour: 8,
    personalEndHour: 23,
  });

  const applyHourPatch = (
    profile: DashboardProfile,
    kind: "start" | "end",
    raw: string
  ) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    if (profile === "work") {
      const next = normalizeDashboardPrefs(
        {
          ...safePrefs,
          workStartHour: kind === "start" ? val : safePrefs.workStartHour,
          workEndHour: kind === "end" ? val : safePrefs.workEndHour,
        },
        safePrefs
      );
      updateDashboardPrefs({
        workStartHour: next.workStartHour,
        workEndHour: next.workEndHour,
      });
    } else {
      const next = normalizeDashboardPrefs(
        {
          ...safePrefs,
          personalStartHour:
            kind === "start" ? val : safePrefs.personalStartHour,
          personalEndHour: kind === "end" ? val : safePrefs.personalEndHour,
        },
        safePrefs
      );
      updateDashboardPrefs({
        personalStartHour: next.personalStartHour,
        personalEndHour: next.personalEndHour,
      });
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">Dashboard</h1>
          <p className="text-xs opacity-65">
            Panoramica bento 3×2 con prossime riunioni, To-Do, meteo, Day Progress, messaggi, Launcher contestuale, toggle rapidi e mini Pomodoro.
          </p>
        </div>
        <button
          type="button"
          onClick={() => togglePlugin("dashboard")}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
        >
          <span>Mostra icona</span>
          <ToggleSwitch checked={selectedPluginObj.enabled} />
        </button>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Profilo Contesto Attivo
          </h2>
          <p className="text-[11px] opacity-60">
            Cambia le scorciatoie del Launcher, la priorità dei To-Do e la fascia oraria di Day Progress.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {
                id: "work" as DashboardProfile,
                label: "Lavoro",
                desc: "Calendar, Drive, Focus, File, Sistema",
              },
              {
                id: "personal" as DashboardProfile,
                label: "Personale",
                desc: "Media, Meteo, Contatti, Screenshot, Appunti",
              },
            ] as const
          ).map((item) => {
            const active = safePrefs.activeProfile === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => updateDashboardPrefs({ activeProfile: item.id })}
                className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  active
                    ? "border-sky-500 bg-sky-500/[0.08] ring-1 ring-sky-500"
                    : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                }`}
              >
                <div className="text-xs font-bold">{item.label}</div>
                <div className="mt-0.5 text-[10.5px] opacity-65">{item.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Fasce Orarie Day Progress
          </h2>
          <p className="text-[11px] opacity-60">
            Intervallo giornaliero mostrato nella barra di avanzamento della Dashboard per ciascun profilo.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-bold">Profilo Lavoro</div>
            <div className="flex items-center gap-2">
              <GlassSelect
                value={String(safePrefs.workStartHour)}
                options={HOUR_OPTIONS.slice(0, 23)}
                onChange={(val) => applyHourPatch("work", "start", val)}
                size="sm"
                ariaLabel="Ora inizio profilo Lavoro"
                className="flex-1"
              />
              <span className="text-[11px] opacity-55">–</span>
              <GlassSelect
                value={String(safePrefs.workEndHour)}
                options={HOUR_OPTIONS.slice(1)}
                onChange={(val) => applyHourPatch("work", "end", val)}
                size="sm"
                ariaLabel="Ora fine profilo Lavoro"
                className="flex-1"
              />
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-bold">Profilo Personale</div>
            <div className="flex items-center gap-2">
              <GlassSelect
                value={String(safePrefs.personalStartHour)}
                options={HOUR_OPTIONS.slice(0, 23)}
                onChange={(val) => applyHourPatch("personal", "start", val)}
                size="sm"
                ariaLabel="Ora inizio profilo Personale"
                className="flex-1"
              />
              <span className="text-[11px] opacity-55">–</span>
              <GlassSelect
                value={String(safePrefs.personalEndHour)}
                options={HOUR_OPTIONS.slice(1)}
                onChange={(val) => applyHourPatch("personal", "end", val)}
                size="sm"
                ariaLabel="Ora fine profilo Personale"
                className="flex-1"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
