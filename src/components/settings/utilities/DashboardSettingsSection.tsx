import React, { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  CustomLauncherItem,
  DashboardProfile,
  SuggestedLauncherApp,
} from "../../../types/plugins";
import {
  MAX_CUSTOM_LAUNCHER_ITEMS,
  inferLauncherLabelFromPath,
  normalizeDashboardPrefs,
  sanitizeCustomLauncherItems,
} from "../../../utils/dashboardCore";
import { useLauncherIcons } from "../../../hooks/useLauncherIcons";
import { GlassSelect } from "../../ui/GlassSelect";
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
    dashboardPrefs,
    updateDashboardPrefs,
  } = ctx;

  const [urlDraft, setUrlDraft] = useState("");
  const [launcherErr, setLauncherErr] = useState<string | null>(null);
  const [suggestedApps, setSuggestedApps] = useState<SuggestedLauncherApp[]>([]);
  const [loadingSuggested, setLoadingSuggested] = useState(false);

  const isVisible = activeSection === "dashboard" && Boolean(selectedPluginObj);

  useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;
    setLoadingSuggested(true);
    invoke<SuggestedLauncherApp[]>("list_suggested_launcher_apps")
      .then((list) => {
        if (!cancelled && Array.isArray(list)) {
          setSuggestedApps(list);
        }
      })
      .catch(() => {
        if (!cancelled) setSuggestedApps([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSuggested(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isVisible]);

  const safePrefs = normalizeDashboardPrefs(dashboardPrefs, {
    activeProfile: "work",
    workStartHour: 9,
    workEndHour: 18,
    personalStartHour: 8,
    personalEndHour: 23,
  });

  const customItems = useMemo(
    () => sanitizeCustomLauncherItems(safePrefs.customLauncherItems ?? []),
    [safePrefs.customLauncherItems]
  );

  const allIconPaths = useMemo(
    () => [
      ...customItems.map((i) => i.path),
      ...suggestedApps.map((a) => a.path),
    ],
    [customItems, suggestedApps]
  );
  const launcherIcons = useLauncherIcons(allIconPaths);

  if (!isVisible) return null;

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

  const addCustomTarget = async (kind: "app" | "file" | "folder") => {
    setLauncherErr(null);
    if (customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS) {
      setLauncherErr(`Massimo ${MAX_CUSTOM_LAUNCHER_ITEMS} collegamenti nel Launcher.`);
      return;
    }
    try {
      const picked = await invoke<{
        path: string;
        label: string;
        kind: "app" | "file" | "folder";
      } | null>("pick_launcher_target", { kind });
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

  const addSuggestedApp = (app: SuggestedLauncherApp) => {
    setLauncherErr(null);
    if (customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS) {
      setLauncherErr(`Massimo ${MAX_CUSTOM_LAUNCHER_ITEMS} collegamenti nel Launcher.`);
      return;
    }
    const next = sanitizeCustomLauncherItems([
      ...customItems,
      {
        id: `custom-${Date.now()}-${app.id}`,
        label: app.label,
        path: app.path,
        kind: app.kind,
      },
    ]);
    updateDashboardPrefs({ customLauncherItems: next });
  };

  const addCustomUrl = () => {
    setLauncherErr(null);
    const trimmed = urlDraft.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setLauncherErr("Inserisci un URL valido che inizi con http:// o https://");
      return;
    }
    if (customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS) {
      setLauncherErr(`Massimo ${MAX_CUSTOM_LAUNCHER_ITEMS} collegamenti nel Launcher.`);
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

  const moveCustomItem = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= customItems.length) return;
    const next = customItems.slice();
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    updateDashboardPrefs({ customLauncherItems: next });
  };

  const removeCustomItem = (id: string) => {
    updateDashboardPrefs({
      customLauncherItems: customItems.filter((item) => item.id !== id),
    });
  };

  const configuredPathsLower = new Set(
    customItems.map((i) => i.path.trim().toLowerCase())
  );

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-lg font-bold">Dashboard</h1>
        <p className="text-xs opacity-65">
          Panoramica bento con prossime riunioni, To-Do, meteo, Day Progress, messaggi, Launcher a ventaglio (fino a 16 app, file e cartelle) e colonna verticale di 4 toggle rapidi.
        </p>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Profilo Contesto Attivo
          </h2>
          <p className="text-[11px] opacity-60">
            Modifica la priorità dei To-Do e la fascia oraria di Day Progress mostrata nella Dashboard.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {
                id: "work" as DashboardProfile,
                label: "Lavoro",
                desc: "Priorità tag Urgente/Lavoro e fascia lavorativa",
              },
              {
                id: "personal" as DashboardProfile,
                label: "Personale",
                desc: "Priorità tag Personale e fascia personale",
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
                    ? "wdi-accent-border-strong wdi-accent-soft wdi-accent-ring"
                    : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                }`}
              >
                <div className="text-xs font-bold">{item.label}</div>
                <div className="mt-0.5 text-[11px] opacity-65">{item.desc}</div>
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

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Launcher Rapido · Icone Sovrapposte ({customItems.length}/{MAX_CUSTOM_LAUNCHER_ITEMS})
            </h2>
            <p className="text-[11px] opacity-60">
              Fino a 16 icone reali Windows su una sola riga a ventaglio (oltre 8 scorre come carosello con la rotella del mouse).
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS}
              onClick={() => void addCustomTarget("app")}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-zinc-100 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-800 cursor-pointer"
            >
              + App
            </button>
            <button
              type="button"
              disabled={customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS}
              onClick={() => void addCustomTarget("file")}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-zinc-100 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-800 cursor-pointer"
            >
              + File
            </button>
            <button
              type="button"
              disabled={customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS}
              onClick={() => void addCustomTarget("folder")}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-zinc-100 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-800 cursor-pointer"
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
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-800 dark:bg-zinc-950"
          />
          <button
            type="button"
            disabled={customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS}
            onClick={addCustomUrl}
            className="shrink-0 rounded-xl wdi-accent-solid px-3 py-1.5 text-xs font-semibold transition disabled:opacity-45 cursor-pointer"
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
            Nessun collegamento configurato. Aggiungine uno dai pulsanti qui sopra o dalle app rilevate sotto.
          </div>
        ) : (
          <div className="space-y-1.5">
            {customItems.map((item, idx) => {
              const iconUrl = launcherIcons[item.path];
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt=""
                      draggable={false}
                      className="h-6 w-6 shrink-0 object-contain"
                    />
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-200 text-[10px] font-bold uppercase dark:bg-zinc-800">
                      {item.label.slice(0, 2)}
                    </span>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none dark:bg-zinc-800">
                        {item.kind === "folder"
                          ? "DIR"
                          : item.kind === "file"
                          ? "FILE"
                          : item.kind === "url"
                          ? "URL"
                          : "APP"}
                      </span>
                      <span className="truncate text-xs font-semibold">
                        {item.label}
                      </span>
                    </div>
                    <div className="truncate text-[10px] opacity-55" title={item.path}>
                      {item.path}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveCustomItem(idx, -1)}
                      title="Sposta prima"
                      aria-label="Sposta collegamento prima"
                      className="rounded-lg px-1.5 py-1 text-xs font-bold opacity-60 transition hover:bg-black/8 hover:opacity-100 disabled:opacity-25 dark:hover:bg-white/10 cursor-pointer"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === customItems.length - 1}
                      onClick={() => moveCustomItem(idx, 1)}
                      title="Sposta dopo"
                      aria-label="Sposta collegamento dopo"
                      className="rounded-lg px-1.5 py-1 text-xs font-bold opacity-60 transition hover:bg-black/8 hover:opacity-100 disabled:opacity-25 dark:hover:bg-white/10 cursor-pointer"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCustomItem(item.id)}
                      title="Rimuovi collegamento"
                      aria-label="Rimuovi collegamento"
                      className="rounded-lg px-2 py-1 text-xs font-bold text-rose-500 transition hover:bg-rose-500/15 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* App installate rilevate automaticamente sul PC */}
        <div className="space-y-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold">
                App rilevate su questo PC
              </div>
              <div className="text-[11px] opacity-60">
                Aggiungi con un clic programmi presenti sul dispositivo (Esplora File, Browser, Office, ecc.).
              </div>
            </div>
            {loadingSuggested && (
              <span className="shrink-0 text-[10px] font-medium opacity-55">
                Scansione…
              </span>
            )}
          </div>

          {!loadingSuggested && suggestedApps.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 px-3 py-2.5 text-[11px] opacity-60 dark:border-zinc-700">
              Nessuna applicazione suggerita rilevata automaticamente. Usa "+ App" per sceglierla manualmente.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {suggestedApps.map((app) => {
                const alreadyAdded = configuredPathsLower.has(
                  app.path.trim().toLowerCase()
                );
                const full = customItems.length >= MAX_CUSTOM_LAUNCHER_ITEMS;
                const iconUrl = launcherIcons[app.path];
                return (
                  <button
                    key={app.id}
                    type="button"
                    disabled={alreadyAdded || full}
                    onClick={() => addSuggestedApp(app)}
                    title={app.path}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                      alreadyAdded
                        ? "border-emerald-500/30 bg-emerald-500/10 opacity-85 cursor-default"
                        : full
                        ? "border-zinc-200 bg-zinc-50/50 opacity-50 dark:border-zinc-800 dark:bg-zinc-950/40 cursor-not-allowed"
                        : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:bg-zinc-800/70 cursor-pointer"
                    }`}
                  >
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt=""
                        draggable={false}
                        className="h-6 w-6 shrink-0 object-contain"
                      />
                    ) : (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-200 text-[10px] font-bold uppercase dark:bg-zinc-800">
                        {app.label.slice(0, 2)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold leading-tight">
                        {app.label}
                      </div>
                      <div className="truncate text-[10px] opacity-60">
                        {alreadyAdded ? "Già aggiunta" : app.category}
                      </div>
                    </div>
                    {!alreadyAdded && !full && (
                      <span className="wdi-accent-text shrink-0 text-xs font-bold">
                        +
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
