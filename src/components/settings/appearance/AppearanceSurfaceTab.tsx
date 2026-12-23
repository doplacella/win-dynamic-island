import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { AppearancePreferences } from "../../../types/plugins";
import {
  BAR_SHADOW_PRESETS,
  BAR_TRANSPARENCY_PRESETS,
  BAR_ZOOM_MAX,
  BAR_ZOOM_MIN,
  BAR_ZOOM_PRESETS,
  clampBarZoom,
  opacityToTransparencyPercent,
  resolveBarZoomPercent,
  transparencyPercentToOpacity,
} from "../../../utils/themeSkins";
import { GlassSlider } from "../../ui/GlassSlider";
import { ToggleSwitch } from "../shared";

interface SystemZoomInfoPayload {
  activeMonitorId?: string;
  monitors?: { id: string; label: string; width: number; height: number }[];
  effectiveBarZoom?: number;
}

interface AppearanceSurfaceTabProps {
  appearance: AppearancePreferences;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
}

export const AppearanceSurfaceTab: React.FC<AppearanceSurfaceTabProps> = ({
  appearance,
  updateAppearance,
}) => {
  const [liveZoomInfo, setLiveZoomInfo] = useState<{
    effectiveZoom: number | null;
    monitorRes: string | null;
  }>({ effectiveZoom: null, monitorRes: null });

  useEffect(() => {
    let cancelled = false;
    const applyPayload = (payload: SystemZoomInfoPayload | null | undefined) => {
      if (cancelled || !payload) return;
      const activeMon =
        payload.monitors?.find((m) => m.id === payload.activeMonitorId) ??
        payload.monitors?.[0] ??
        null;
      setLiveZoomInfo({
        effectiveZoom:
          typeof payload.effectiveBarZoom === "number" &&
          Number.isFinite(payload.effectiveBarZoom)
            ? payload.effectiveBarZoom
            : null,
        monitorRes: activeMon ? `${activeMon.width}×${activeMon.height}` : null,
      });
    };

    invoke<SystemZoomInfoPayload>("get_system_settings")
      .then(applyPayload)
      .catch(() => {});

    let unlisten: (() => void) | undefined;
    listen<SystemZoomInfoPayload>("system:settings", (event) => {
      applyPayload(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  const curTransPct = opacityToTransparencyPercent(appearance.barOpacity);
  const isBarZoomAuto = Boolean(appearance.barZoomAuto);
  const curBarZoom = clampBarZoom(appearance.barZoom);
  const curBarZoomPct = resolveBarZoomPercent(appearance.barZoom);
  const displayBarZoomPct = isBarZoomAuto
    ? liveZoomInfo.effectiveZoom !== null
      ? Math.round(liveZoomInfo.effectiveZoom * 100)
      : curBarZoomPct
    : curBarZoomPct;
  const shadowIntensity =
    appearance.barShadowIntensity !== undefined &&
    Number.isFinite(appearance.barShadowIntensity)
      ? Math.min(100, Math.max(0, Math.round(appearance.barShadowIntensity)))
      : 35;
  const shadowBlur =
    appearance.barShadowBlur !== undefined &&
    Number.isFinite(appearance.barShadowBlur)
      ? Math.min(36, Math.max(2, Math.round(appearance.barShadowBlur)))
      : 12;

  return (
  <div role="tabpanel" className="space-y-4">
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Trasparenza Barra
            </h2>
            <p className="text-[11px] opacity-60">
              Regola esattamente la trasparenza dello sfondo della barra su tutti i temi di superficie.
            </p>
          </div>
          <span
            style={{
              backgroundColor: "var(--wdi-accent-soft)",
              color: "var(--wdi-accent)",
            }}
            className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
          >
            Trasparenza {curTransPct}%
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
            Opaca (0%)
          </span>
          <GlassSlider
            min={0}
            max={100}
            step={1}
            value={curTransPct}
            onChange={(val) =>
              updateAppearance({
                barOpacity: transparencyPercentToOpacity(val),
              })
            }
            size="md"
            formatValue={(v) => `${v}%`}
            ariaLabel="Trasparenza della barra"
            className="flex-1"
          />
          <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
            Trasparente (100%)
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 md:grid-cols-5">
          {BAR_TRANSPARENCY_PRESETS.map((preset) => {
            const active = curTransPct === preset.transparency;
            return (
              <button
                key={preset.transparency}
                type="button"
                onClick={() =>
                  updateAppearance({
                    barOpacity: transparencyPercentToOpacity(
                      preset.transparency
                    ),
                  })
                }
                aria-label={preset.label}
                className={`flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-center leading-tight transition last:col-span-2 md:last:col-span-1 cursor-pointer ${
                  active
                    ? "wdi-accent-solid shadow-sm"
                    : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                }`}
              >
                <span className="text-[10.5px] font-semibold">
                  {preset.name}
                </span>
                <span className="mt-0.5 text-[9.5px] font-bold tabular-nums opacity-80">
                  ({preset.transparency}%)
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
        <div>
          <div className="text-xs font-semibold">
            Rinforzo automatico visibilità icone
          </div>
          <div className="text-[11px] opacity-60">
            Oltre il 20% di trasparenza aumenta progressivamente spessore dei tratti SVG, alone di contrasto e micro-capsule sulle icone della barra e della pillola Ultra-compatta.
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            updateAppearance({
              adaptiveIconVisibility: !(
                appearance.adaptiveIconVisibility ?? true
              ),
            })
          }
          className="shrink-0 cursor-pointer"
        >
          <ToggleSwitch
            checked={appearance.adaptiveIconVisibility ?? true}
          />
        </button>
      </div>
    </section>

    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Ombra Barra
          </h2>
          <p className="text-[11px] opacity-60">
            Controlla intensità e morbidezza dell'ombra proiettata sul display e sulle finestre sottostanti.
          </p>
        </div>
        <span
          style={{
            backgroundColor: "var(--wdi-accent-soft)",
            color: "var(--wdi-accent)",
          }}
          className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
        >
          {shadowIntensity === 0
            ? "Disattivata"
            : `${shadowIntensity}% · ${shadowBlur}px`}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
          Nessuna (0%)
        </span>
        <GlassSlider
          min={0}
          max={100}
          step={1}
          value={shadowIntensity}
          onChange={(val) =>
            updateAppearance({ barShadowIntensity: val })
          }
          size="md"
          formatValue={(v) => `${v}%`}
          ariaLabel="Intensità ombra della barra"
          className="flex-1"
        />
        <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
          Forte (100%)
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 md:grid-cols-4">
        {BAR_SHADOW_PRESETS.map((preset) => {
          const active =
            shadowIntensity === preset.intensity &&
            (preset.intensity === 0 || shadowBlur === preset.blur);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                updateAppearance({
                  barShadowIntensity: preset.intensity,
                  barShadowBlur: preset.blur,
                })
              }
              className={`flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-center leading-tight transition cursor-pointer ${
                active
                  ? "wdi-accent-solid shadow-sm"
                  : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
              }`}
            >
              <span className="text-[10.5px] font-semibold">
                {preset.name}
              </span>
              <span className="mt-0.5 text-[9.5px] font-bold tabular-nums opacity-80">
                {preset.intensity === 0
                  ? "Off"
                  : `${preset.intensity}% · ${preset.blur}px`}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className={`flex items-center gap-3 transition-opacity ${
          shadowIntensity === 0
            ? "opacity-45 pointer-events-none"
            : "opacity-100"
        }`}
      >
        <span className="w-24 shrink-0 text-[10.5px] font-semibold opacity-75">
          Morbidezza
        </span>
        <GlassSlider
          min={2}
          max={36}
          step={1}
          disabled={shadowIntensity === 0}
          value={shadowBlur}
          onChange={(val) => updateAppearance({ barShadowBlur: val })}
          size="sm"
          formatValue={(v) => `${v}px`}
          ariaLabel="Morbidezza sfocatura ombra"
          className="flex-1"
        />
        <span className="w-10 shrink-0 text-right text-[10.5px] font-bold tabular-nums opacity-75">
          {shadowBlur}px
        </span>
      </div>

      {shadowIntensity > 0 && curTransPct >= 96 && (
        <div className="rounded-xl border wdi-accent-card px-2.5 py-1.5 text-[10.5px] opacity-85">
          Con trasparenza superiore al 95% l'ombra viene attenuata automaticamente per evitare aloni dietro il vetro trasparente.
        </div>
      )}
    </section>

    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Zoom Barra
          </h2>
          <p className="text-[11px] opacity-60">
            Ridimensiona la sola barra tramite zoom vettoriale nativo WebView2 (finestra Impostazioni sempre al 100%). Finestra e sfocatura Acrylic si adattano automaticamente.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {!isBarZoomAuto && curBarZoomPct !== 100 && (
            <button
              type="button"
              onClick={() => updateAppearance({ barZoomAuto: false, barZoom: 1.0 })}
              className="rounded-lg border border-zinc-200 px-2 py-0.5 text-[10.5px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Reset
            </button>
          )}
          <span
            style={{
              backgroundColor: "var(--wdi-accent-soft)",
              color: "var(--wdi-accent)",
            }}
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
          >
            {isBarZoomAuto ? `Auto · ${displayBarZoomPct}%` : `${curBarZoomPct}%`}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
          {Math.round(BAR_ZOOM_MIN * 100)}%
        </span>
        <GlassSlider
          min={Math.round(BAR_ZOOM_MIN * 100)}
          max={Math.round(BAR_ZOOM_MAX * 100)}
          step={5}
          value={displayBarZoomPct}
          onChange={(val) =>
            updateAppearance({
              barZoomAuto: false,
              barZoom: clampBarZoom(val / 100),
            })
          }
          size="md"
          formatValue={(v) => `${v}%`}
          ariaLabel="Zoom nativo della barra"
          className="flex-1"
        />
        <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
          {Math.round(BAR_ZOOM_MAX * 100)}%
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 md:grid-cols-7">
        <button
          type="button"
          onClick={() => updateAppearance({ barZoomAuto: true })}
          className={`rounded-xl px-1.5 py-1.5 text-center text-[10.5px] font-semibold transition cursor-pointer ${
            isBarZoomAuto
              ? "wdi-accent-solid shadow-sm"
              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
          }`}
        >
          Auto
        </button>
        {BAR_ZOOM_PRESETS.map((preset) => {
          const active =
            !isBarZoomAuto && Math.abs(curBarZoom - preset.value) < 0.005;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                updateAppearance({ barZoomAuto: false, barZoom: preset.value })
              }
              className={`rounded-xl px-1.5 py-1.5 text-center text-[10.5px] font-semibold tabular-nums transition cursor-pointer ${
                active
                  ? "wdi-accent-solid shadow-sm"
                  : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {isBarZoomAuto && (
        <div className="rounded-xl border wdi-accent-card px-2.5 py-1.5 text-[10.5px] opacity-85">
          Modalità Auto attiva{liveZoomInfo.monitorRes ? ` (${liveZoomInfo.monitorRes})` : ""}: scala all'85%–95% sui portatili/schermi HiDPI (≥125%), resta almeno al 100% sui display standard per mantenere nitidi i font da 10px e sale fino al 135% su 4K. Sposta lo slider o scegli una percentuale per passare al manuale.
        </div>
      )}

      {displayBarZoomPct > 110 && (
        <div className="rounded-xl border wdi-accent-card px-2.5 py-1.5 text-[10.5px] opacity-85">
          Su schermi piccoli o con scaling Windows elevato (150%–175%) i pannelli larghi a 3 colonne come Media Player vengono limitati automaticamente alla larghezza del monitor per evitare tagli ai lati.
        </div>
      )}
    </section>
  </div>
  );
};
