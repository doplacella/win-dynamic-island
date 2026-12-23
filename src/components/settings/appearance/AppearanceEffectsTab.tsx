import React from "react";
import type { AppearancePreferences } from "../../../types/plugins";
import {
  isNativeAcrylicOpacityActive,
  opacityToTransparencyPercent,
  transparencyPercentToOpacity,
} from "../../../utils/themeSkins";
import { ToggleSwitch } from "../shared";
import type { NotchAcrylicStatus } from "./constants";

interface AppearanceEffectsTabProps {
  appearance: AppearancePreferences;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
  acrylicStatus: NotchAcrylicStatus | null;
}

export const AppearanceEffectsTab: React.FC<AppearanceEffectsTabProps> = ({
  appearance,
  updateAppearance,
  acrylicStatus,
}) => {
  const nativeAcrylicOn = appearance.nativeAcrylic ?? true;
  const curTransPct = opacityToTransparencyPercent(appearance.barOpacity);
  const acrylicOpacityActive = isNativeAcrylicOpacityActive(appearance.barOpacity);

  return (
  <div role="tabpanel" className="space-y-4">
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
          Vetro & Acrylic Nativo
        </h2>
        <p className="text-[11px] opacity-60">
          Riflessi ottici sulla barra curva e sfocatura desktop in tempo reale.
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div>
          <div className="text-xs font-semibold">
            Effetti vetro, grana materica e riflesso cursore
          </div>
          <div className="text-[11px] opacity-60">
            Applica texture noise sottile, sfumatura superiore e luce speculare dinamica che segue il cursore sulla barra e sui pannelli.
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            updateAppearance({
              glassEffects: !(appearance.glassEffects ?? true),
            })
          }
          className="shrink-0 cursor-pointer"
        >
          <ToggleSwitch checked={appearance.glassEffects ?? true} />
        </button>
      </div>

      <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold">
                Sfocatura Acrylic reale dietro la barra (DirectComposition)
              </span>
              {acrylicStatus && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                    !nativeAcrylicOn
                      ? "bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                      : acrylicStatus.supported
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {!nativeAcrylicOn
                    ? "Disattivato"
                    : acrylicStatus.supported
                    ? acrylicStatus.active
                      ? `${
                          acrylicStatus.backend === "directcomposition-blur"
                            ? "Acrylic Blur"
                            : acrylicStatus.backend === "directcomposition"
                            ? "DirectComp"
                            : acrylicStatus.backend === "dwm-blur"
                            ? "Blur DWM"
                            : "Acrylic DWM"
                        } · Attivo`
                      : `${
                          acrylicStatus.backend === "directcomposition-blur"
                            ? "Acrylic Blur"
                            : acrylicStatus.backend === "directcomposition"
                            ? "DirectComp"
                            : acrylicStatus.backend === "dwm-blur"
                            ? "Blur DWM"
                            : "Acrylic DWM"
                        } · Pronto`
                    : "Fallback SVG"}
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[11px] opacity-60">
              Sfoca realmente il desktop e le finestre dietro la silhouette curva della notch tramite DirectComposition (HostBackdropBrush + GaussianBlur GPU + clip geometrica antialiasata).
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateAppearance({
                nativeAcrylic: !nativeAcrylicOn,
              })
            }
            className="shrink-0 cursor-pointer"
          >
            <ToggleSwitch checked={nativeAcrylicOn} />
          </button>
        </div>

        {nativeAcrylicOn && acrylicStatus && !acrylicStatus.supported && (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 px-2.5 py-1.5 text-[10.5px] opacity-90">
            Modalità fallback attiva: {acrylicStatus.reason}.
          </div>
        )}

        {nativeAcrylicOn && !acrylicOpacityActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border wdi-accent-card px-2.5 py-1.5 text-[10.5px]">
            <span className="min-w-0 flex-1 opacity-85">
              {curTransPct < 2
                ? "Con trasparenza 0%–1% (quasi opaca) il riempimento copre la sfocatura reale: imposta 2%–95% (consigliato 25%–75%) per vederla."
                : "Con trasparenza superiore al 95% la sfocatura viene nascosta per lasciare il vetro completamente trasparente."}
            </span>
            <button
              type="button"
              onClick={() =>
                updateAppearance({
                  surfaceTheme: "frosted-glass",
                  barOpacity: transparencyPercentToOpacity(45),
                })
              }
              className="wdi-accent-solid shrink-0 rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition cursor-pointer"
            >
              Vetro 45%
            </button>
          </div>
        )}
      </div>
    </section>

    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
          Effetti GPU & Liquid Morph
        </h2>
        <p className="text-[11px] opacity-60">
          Rendering accelerato su WebGL2/Canvas 2D, sfondo ambientale dinamico e morphing liquido SVG (senza impatto sui testi).
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div>
          <div className="text-xs font-semibold">
            Sfondi meteo WebGL2 e spettro audio GPU
          </div>
          <div className="text-[11px] opacity-60">
            Cielo atmosferico procedurale con particelle parallax nel Meteo e visualizzatore Hi-Fi con peak-hold e riflesso nel Volume (0% CPU in silenzio).
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            updateAppearance({
              dynamicCanvasEffects: !(
                appearance.dynamicCanvasEffects ?? true
              ),
            })
          }
          className="shrink-0 cursor-pointer"
        >
          <ToggleSwitch
            checked={appearance.dynamicCanvasEffects ?? true}
          />
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-zinc-200/70 pt-3 dark:border-zinc-800/70">
        <div>
          <div className="text-xs font-semibold">
            Sfondo copertina dinamico nel Player Media
          </div>
          <div className="text-[11px] opacity-60">
            Espande la copertina sfocata a tutta card con crossfade morbido tra i brani, leggero respiro durante il play ed eco ambientale nel palco Karaoke.
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            updateAppearance({
              dynamicMediaBackground: !(
                appearance.dynamicMediaBackground ?? true
              ),
            })
          }
          className="shrink-0 cursor-pointer"
        >
          <ToggleSwitch
            checked={appearance.dynamicMediaBackground ?? true}
          />
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-zinc-200/70 pt-3 dark:border-zinc-800/70">
        <div>
          <div className="text-xs font-semibold">
            Morphing liquido SVG (goccia & onde luce)
          </div>
          <div className="text-[11px] opacity-60">
            Aggiunge filtro organico feGaussianBlur/feColorMatrix durante la chiusura/apertura Ultra-compatta e un lieve bagliore liquido al cambio pannello.
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            updateAppearance({
              liquidMorph: !(appearance.liquidMorph ?? true),
            })
          }
          className="shrink-0 cursor-pointer"
        >
          <ToggleSwitch checked={appearance.liquidMorph ?? true} />
        </button>
      </div>
    </section>
  </div>
  );
};
