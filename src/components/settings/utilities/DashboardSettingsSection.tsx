import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CustomLauncherItem, DashboardProfile } from "../../../types/plugins";
import {
  MAX_CUSTOM_LAUNCHER_ITEMS,
  inferLauncherLabelFromPath,
  normalizeDashboardPrefs,
  sanitizeCustomLauncherItems,
} from "../../../utils/dashboardCore";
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

  const [urlDraft, setUrlDraft] = useState("");
  const [launcherErr, setLauncherErr] = useState<string | null>(null);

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

  const customItems = sanitizeCustomLauncherItems(
    safePrefs.customLauncherItems ?? []
  );

  const addCustomTarget = async (kind: "app" | "folder") => {
    setLauncherErr(null);
    if (customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS) {
      setLauncherErr(`Massimo ${MAX_CUSTOM_LAUNCHER_ITEMS} scorciatoie personalizzate.`);
      return;
    }
    try {
      const picked = await invoke<{ path: string; label: string; kind: "app" | "folder" } | null>(
        "pick_launcher_target",
        { kind }
      );
      if (!picked) return;
      const next = sanitizeCustomLauncherItems([
        ...customItems,
        {
          id: `custom-${Date.now()}`,
          label: picked.label,
          path: picked.path,
          kind: picked.kind,
        },
      ]);
      updateDashboardPrefs({ customLauncherItems: next });
    } catch (err) {
      setLauncherErr(String(err));
    }
  };

  const addCustomUrl = () => {
    setLauncherErr(null);
    const trimmed = urlDraft.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setLauncherErr("Inserisci un URL valido che inizi con http:// o https://");
      return;
    }
    if (customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS) {
      setLauncherErr(`Massimo ${MAX_CUSTOM_LAUNCHER_ITEMS} scorciatoie personalizzate.`);
      return;
    }
    const nextItem: CustomLauncherItem = {
      id: `custom-${Date.now()}`,
      label: inferLauncherLabelFromPath(trimmed),
      path: trimmed,
      kind: "url",
    };
    updateDashboardPrefs({
      customLauncherItems: sanitizeCustomLauncherItems([...customItems, nextItem]),
    });
    setUrlDraft("");
  };

  const removeCustomItem = (id: string) => {
    updateDashboardPrefs({
      customLauncherItems: customItems.filter((item) => item.id !== id),
    });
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
                    ? "border-sky-500 bg-sky-500/8 ring-1 ring-sky-500"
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

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Scorciatoie App & Cartelle Personalizzate ({customItems.length}/{MAX_CUSTOM_LAUNCHER_ITEMS})
            </h2>
            <p className="text-[11px] opacity-60">
              Visibili nella scheda App del Launcher dentro la Dashboard.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS}
              onClick={() => void addCustomTarget("app")}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[10.5px] font-semibold transition hover:bg-zinc-100 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-800 cursor-pointer"
            >
              + App
            </button>
            <button
              type="button"
              disabled={customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS}
              onClick={() => void addCustomTarget("folder")}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[10.5px] font-semibold transition hover:bg-zinc-100 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-800 cursor-pointer"
            >
              + Cartella
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="Oppure aggiungi URL https://..."
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none focus:border-sky-500 dark:border-zinc-800 dark:bg-zinc-950"
          />
          <button
            type="button"
            disabled={customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS}
            onClick={addCustomUrl}
            className="shrink-0 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-600 disabled:opacity-45 cursor-pointer"
          >
            Aggiungi URL
          </button>
        </div>

        {launcherErr && (
          <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
            {launcherErr}
          </div>
        )}

        {customItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 px-3 py-3 text-center text-[11px] opacity-60 dark:border-zinc-700">
            Nessuna scorciatoia personalizzata aggiunta.
          </div>
        ) : (
          <div className="space-y-1.5">
            {customItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-zinc-200 px-1 py-0.2 text-[8.5px] font-bold uppercase dark:bg-zinc-800">
                      {item.kind === "folder" ? "DIR" : item.kind === "url" ? "URL" : "APP"}
                    </span>
                    <span className="truncate text-xs font-semibold">{item.label}</span>
                  </div>
                  <div className="truncate text-[10px] opacity-55" title={item.path}>
                    {item.path}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeCustomItem(item.id)}
                  title="Rimuovi scorciatoia"
                  className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-rose-500 transition hover:bg-rose-500/15 cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
