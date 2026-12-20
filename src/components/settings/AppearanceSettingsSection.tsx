import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { motion } from "motion/react";
import { MotionPreset, ThemeMode } from "../../types/plugins";
import { WDI_NOISE_DATA_URI } from "../../utils/noiseTexture";
import { GlassSlider } from "../ui/GlassSlider";
import { MOTION_PRESETS, getContainerTransition } from "../../utils/motionPresets";
import {
  NOTCH_BOTTOM_RADIUS,
  NOTCH_COLLAPSED_HEIGHT,
  NOTCH_FOOT_INSET,
  NOTCH_WING_WIDTH,
  buildNotchSCurveGeometry,
} from "../../utils/notchGeometry";
import { WeatherConditionGraphic } from "../WeatherConditionGraphic";
import {
  ACCENT_COLOR_PRESETS,
  BAR_SHADOW_PRESETS,
  BAR_SURFACE_THEMES,
  BAR_TRANSPARENCY_PRESETS,
  BAR_ZOOM_MAX,
  BAR_ZOOM_MIN,
  BAR_ZOOM_PRESETS,
  clampBarZoom,
  getAccentMeta,
  isNativeAcrylicOpacityActive,
  opacityToTransparencyPercent,
  resolveBarShadowFilter,
  resolveBarZoomPercent,
  resolveIconVisibility,
  resolveSurfaceVisuals,
  transparencyPercentToOpacity,
} from "../../utils/themeSkins";
import { ToggleSwitch } from "./shared";
import type { SettingsSectionsContext } from "./context";

type AppearanceSubtab = "theme" | "surface" | "effects" | "motion";

const APPEARANCE_SUBTABS: { id: AppearanceSubtab; label: string; title: string }[] = [
  { id: "theme", label: "Tema & Stile", title: "Tema, Stile superficie e Colore d'accento" },
  { id: "surface", label: "Trasparenza & Ombra", title: "Trasparenza barra, visibilità icone e Ombra" },
  { id: "effects", label: "Effetti GPU", title: "Vetro, Acrylic nativo ed effetti GPU" },
  { id: "motion", label: "Animazione", title: "Animazione di espansione e fisica Motion" },
];

export const AppearanceSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    appearance,
    updateAppearance,
    effectiveTheme,
    osTheme,
    previewExpanded,
    setPreviewExpanded
  } = ctx;

  const [activeSubtab, setActiveSubtab] = useState<AppearanceSubtab>("theme");
  const [acrylicStatus, setAcrylicStatus] = useState<{
    supported: boolean;
    active: boolean;
    backend: string;
    reason: string;
  } | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    invoke<{
      supported: boolean;
      active: boolean;
      backend: string;
      reason: string;
    }>("get_notch_acrylic_status")
      .then(setAcrylicStatus)
      .catch(() => {});
    listen<{
      supported: boolean;
      active: boolean;
      backend: string;
      reason: string;
    }>("system:acrylic-status", (event) => {
      setAcrylicStatus(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  if (activeSection !== "appearance") return null;

  const nativeAcrylicOn = appearance.nativeAcrylic ?? true;
  const curTransPct = opacityToTransparencyPercent(appearance.barOpacity);
  const curBarZoom = clampBarZoom(appearance.barZoom);
  const curBarZoomPct = resolveBarZoomPercent(appearance.barZoom);
  const acrylicOpacityActive = isNativeAcrylicOpacityActive(appearance.barOpacity);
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

  const prevVis = resolveSurfaceVisuals(
    appearance.surfaceTheme,
    effectiveTheme,
    appearance.barOpacity
  );
  const prevAcc = getAccentMeta(appearance.accentColor);
  const prevIconVis = resolveIconVisibility(
    appearance.barOpacity,
    prevVis.isDarkSurface,
    appearance.adaptiveIconVisibility ?? true
  );
  const prevIconVisStyle = {
    "--wdi-bar-icon-stroke": String(prevIconVis.strokeWidth),
    "--wdi-bar-icon-stroke-bold": String(prevIconVis.strokeWidthBold),
    "--wdi-bar-icon-stroke-heavy": String(prevIconVis.strokeWidthHeavy),
    "--wdi-bar-icon-fill-opacity": String(
      prevIconVis.duotoneFillOpacity ?? 0.18
    ),
    "--wdi-bar-icon-filter": prevIconVis.dropShadow ?? "none",
    "--wdi-bar-chip-bg": prevIconVis.chipBg ?? "transparent",
    "--wdi-bar-chip-border": prevIconVis.chipBorder ?? "transparent",
  } as React.CSSProperties;
  const skinMeta =
    BAR_SURFACE_THEMES.find(
      (s) => s.id === (appearance.surfaceTheme ?? "adaptive")
    ) ?? BAR_SURFACE_THEMES[0];

  const pW = 236;
  const pH = previewExpanded ? 88 : NOTCH_COLLAPSED_HEIGHT;
  const ear = NOTCH_WING_WIDTH;
  const prevGeom = buildNotchSCurveGeometry(
    pW,
    pH,
    ear,
    NOTCH_BOTTOM_RADIUS,
    NOTCH_FOOT_INSET
  );
  const sW = prevGeom.svgW;
  const fillD = prevGeom.fillPath;
  const strokeD = prevGeom.strokePath;
  const prevShadowFilter = resolveBarShadowFilter(
    appearance.barShadowIntensity,
    appearance.barShadowBlur,
    prevVis.fillOpacity,
    "preview"
  );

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
      <section className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold opacity-70">
            Anteprima live · {skinMeta.label} · {curTransPct}%{curBarZoomPct !== 100 ? ` · Zoom ${curBarZoomPct}%` : ""}
          </span>
          <button
            type="button"
            onClick={() => setPreviewExpanded((v) => !v)}
            className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
          >
            {previewExpanded ? "Comprimi" : "Testa apertura"}
          </button>
        </div>

        <div
          style={{
            backgroundImage:
              "radial-gradient(circle at 22% 35%, rgba(14,165,233,0.28), transparent 48%), radial-gradient(circle at 78% 65%, rgba(16,185,129,0.24), transparent 50%), repeating-linear-gradient(45deg, rgba(120,120,128,0.09) 0px, rgba(120,120,128,0.09) 8px, transparent 8px, transparent 16px)",
          }}
          className="flex h-28 items-start justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200/70 pt-0 dark:border-zinc-800 dark:bg-zinc-900/90"
        >
          <motion.div
            initial={false}
            style={{ width: pW }}
            animate={{
              height: pH,
            }}
            transition={getContainerTransition(
              appearance.animationsEnabled,
              appearance.motionPreset
            )}
            onClick={() => setPreviewExpanded((v) => !v)}
            className={`relative z-10 flex flex-col items-center overflow-visible cursor-pointer ${
              prevVis.isDarkSurface
                ? "dark wdi-surface-dark text-zinc-50"
                : "wdi-surface-light text-zinc-900"
            } ${
              curTransPct >= 50 ? "wdi-surface-high-transparency" : ""
            } ${prevVis.isLiquidGlass ? "wdi-surface-liquid" : ""}`}
          >
            <svg
              width={sW}
              height={pH}
              viewBox={`0 0 ${sW} ${pH}`}
              style={{ left: -ear, top: 0, filter: prevShadowFilter }}
              className="pointer-events-none absolute -z-10 overflow-visible"
            >
              <path
                d={fillD}
                fill={prevVis.fillColor}
                fillOpacity={prevVis.fillOpacity}
                className="transition-colors duration-200"
              />
              <defs>
                <linearGradient id="wdi-prev-stroke-fade" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor={prevVis.strokeColor} stopOpacity="0.1" />
                  <stop offset="48%" stopColor={prevVis.strokeColor} stopOpacity="0.58" />
                  <stop offset="100%" stopColor={prevVis.strokeColor} stopOpacity="1" />
                </linearGradient>
                {prevVis.isLiquidGlass && prevVis.liquidRimColors && (
                  <linearGradient id="wdi-prev-liquid-stroke" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop
                      offset="0%"
                      stopColor={prevVis.liquidRimColors.start}
                      stopOpacity={prevVis.isDarkSurface ? "0.08" : "0.14"}
                    />
                    <stop
                      offset="48%"
                      stopColor={prevVis.liquidRimColors.mid}
                      stopOpacity={prevVis.isDarkSurface ? "0.55" : "0.58"}
                    />
                    <stop offset="100%" stopColor={prevVis.liquidRimColors.end} stopOpacity="1" />
                  </linearGradient>
                )}
                {(appearance.glassEffects ?? true) && prevVis.fillOpacity > 0.04 && (
                  <>
                    <clipPath id="wdi-prev-clip">
                      <path d={fillD} />
                    </clipPath>
                    <pattern
                      id="wdi-prev-noise"
                      width="48"
                      height="48"
                      patternUnits="userSpaceOnUse"
                    >
                      <image href={WDI_NOISE_DATA_URI} width="48" height="48" />
                    </pattern>
                    <linearGradient id="wdi-prev-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor={prevVis.topSheenColor} stopOpacity="1" />
                      <stop offset="65%" stopColor={prevVis.topSheenColor} stopOpacity="0" />
                    </linearGradient>
                    {prevVis.isLiquidGlass && prevVis.liquidRimColors && (
                      <>
                        <linearGradient id="wdi-prev-liquid-meniscus" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor={prevVis.liquidMeniscusColor ?? prevVis.topSheenColor} stopOpacity="0.65" />
                          <stop offset="35%" stopColor={prevVis.liquidMeniscusColor ?? prevVis.topSheenColor} stopOpacity="0.3" />
                          <stop offset="100%" stopColor={prevVis.liquidMeniscusColor ?? prevVis.topSheenColor} stopOpacity="0" />
                        </linearGradient>
                        <linearGradient id="wdi-prev-liquid-bounce" x1="0%" y1="100%" x2="0%" y2="0%">
                          <stop offset="0%" stopColor={prevVis.liquidInnerGlowColor ?? prevVis.spotlightColor} stopOpacity="0.85" />
                          <stop offset="46%" stopColor={prevVis.liquidInnerGlowColor ?? prevVis.spotlightColor} stopOpacity="0" />
                        </linearGradient>
                      </>
                    )}
                  </>
                )}
              </defs>
              {(appearance.glassEffects ?? true) && prevVis.fillOpacity > 0.04 && (
                <g clipPath="url(#wdi-prev-clip)">
                  <rect x="0" y="0" width={sW} height={pH} fill="url(#wdi-prev-sheen)" />
                  {prevVis.isLiquidGlass && (
                    <>
                      <rect
                        x="0"
                        y="0"
                        width={sW}
                        height={Math.max(10, Math.min(28, pH * 0.48))}
                        fill="url(#wdi-prev-liquid-meniscus)"
                        opacity={prevVis.fillOpacity}
                      />
                      <rect
                        x="0"
                        y="0"
                        width={sW}
                        height={pH}
                        fill="url(#wdi-prev-liquid-bounce)"
                        opacity={prevVis.fillOpacity}
                      />
                    </>
                  )}
                  <rect
                    x="0"
                    y="0"
                    width={sW}
                    height={pH}
                    fill="url(#wdi-prev-noise)"
                    opacity={prevVis.noiseOpacity}
                  />
                </g>
              )}
              {prevVis.isLiquidGlass && prevVis.liquidOuterRimColor && (
                <path
                  d={strokeD}
                  fill="none"
                  strokeWidth="2"
                  stroke="url(#wdi-prev-liquid-stroke)"
                  strokeOpacity={prevVis.strokeOpacity * 0.24}
                  strokeLinecap="round"
                  className="transition-colors duration-200"
                />
              )}
              <path
                d={strokeD}
                fill="none"
                strokeWidth={prevVis.isLiquidGlass ? "1.1" : "1.05"}
                stroke={prevVis.isLiquidGlass ? "url(#wdi-prev-liquid-stroke)" : "url(#wdi-prev-stroke-fade)"}
                strokeOpacity={prevVis.strokeOpacity}
                strokeLinecap="round"
                className="transition-colors duration-200"
              />
            </svg>

            <div
              style={prevIconVisStyle}
              className={`wdi-bar-icons flex h-[36px] w-full shrink-0 items-center justify-center gap-2 px-4 ${
                prevIconVis.duotoneFillOpacity !== undefined
                  ? "wdi-duotone-boosted"
                  : ""
              }`}
            >
              <div className="wdi-icon-chip flex items-center gap-1.5 rounded-full px-2 py-0.5">
                <span className="wdi-icon-glyph flex items-center gap-1.5">
                  <WeatherConditionGraphic
                    condition="partly-cloudy"
                    isDay
                    style={appearance.weatherIconStyle ?? "classic"}
                    className={`h-4 w-4 shrink-0 ${
                      appearance.weatherIconStyle === "meteocons"
                        ? "wdi-no-stroke-scale"
                        : ""
                    }`}
                  />
                  <span className="truncate text-[11px] font-semibold">
                    {skinMeta.label} · {curTransPct}%
                  </span>
                </span>
              </div>
            </div>
            {previewExpanded && (
              <div className="w-full px-3 pb-2.5">
                <div
                  style={{ backgroundColor: prevAcc.softHex }}
                  className="rounded-xl px-2.5 py-2 text-center text-[10.5px] font-medium opacity-90"
                >
                  Larghezza costante · Espansione verticale
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* LINGUETTA 1: TEMA + STILE + COLORE ACCENTO */}
      {activeSubtab === "theme" && (
        <div role="tabpanel" className="space-y-4">
          {/* Card Tema Interfaccia */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Tema Interfaccia
                </h2>
                <p className="text-[11px] opacity-60">
                  Applicato solo alla barra superiore. La finestra Impostazioni mantiene sempre i colori del dispositivo ({osTheme === "dark" ? "Scuro" : "Chiaro"}).
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-black/5 px-2.5 py-0.5 text-[10.5px] font-semibold dark:bg-white/10">
                Barra: {effectiveTheme === "dark" ? "Scuro" : "Chiaro"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
              {(
                [
                  {
                    id: "light" as ThemeMode,
                    label: "Chiaro",
                    desc: "Superficie luminosa",
                    previewClass:
                      "bg-zinc-200/80 border-zinc-300 text-zinc-900",
                  },
                  {
                    id: "dark" as ThemeMode,
                    label: "Scuro",
                    desc: "Contrasto cornice OLED",
                    previewClass:
                      "bg-zinc-900 border-zinc-700 text-zinc-100",
                  },
                  {
                    id: "system" as ThemeMode,
                    label: "Segui dispositivo",
                    desc: `Windows (${osTheme === "dark" ? "Scuro" : "Chiaro"})`,
                    previewClass:
                      "bg-gradient-to-r from-zinc-200 via-zinc-200 to-zinc-900 border-zinc-400 text-zinc-800",
                  },
                ] as const
              ).map((item) => {
                const selected = appearance.themeMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateAppearance({ themeMode: item.id })}
                    className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition last:col-span-2 md:last:col-span-1 cursor-pointer ${
                      selected
                        ? "border-sky-500 bg-sky-500/[0.06] ring-1 ring-sky-500"
                        : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                    }`}
                  >
                    <div
                      className={`mb-2 flex h-10 w-full items-start justify-center rounded-lg border pt-0 ${item.previewClass}`}
                    >
                      <div className="h-3 w-14 rounded-b-lg border-x border-b border-current/25 bg-current/20" />
                    </div>
                    <div className="text-xs font-bold">{item.label}</div>
                    <div className="text-[10.5px] opacity-60">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Card Stile Superficie Barra (Temi Visivi) */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Stile Superficie Barra
                </h2>
                <p className="text-[11px] opacity-60">
                  Scegli la finitura visiva della linguetta superiore.
                </p>
              </div>
              <span
                style={{
                  backgroundColor: "var(--wdi-accent-soft)",
                  color: "var(--wdi-accent)",
                }}
                className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
              >
                {skinMeta.label}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
              {BAR_SURFACE_THEMES.filter((s) => !s.featured).map((skin) => {
                const selected =
                  (appearance.surfaceTheme ?? "adaptive") === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => updateAppearance({ surfaceTheme: skin.id })}
                    style={
                      selected
                        ? {
                            borderColor: "var(--wdi-accent)",
                            backgroundColor: "var(--wdi-accent-soft)",
                          }
                        : undefined
                    }
                    className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      selected
                        ? "ring-1 ring-current/30"
                        : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                    }`}
                  >
                    <div
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(45deg, rgba(120,120,128,0.12) 0px, rgba(120,120,128,0.12) 6px, transparent 6px, transparent 12px)",
                      }}
                      className="mb-2 flex h-10 w-full items-start justify-center rounded-lg border border-zinc-300/60 bg-zinc-200/60 pt-0 dark:border-zinc-700/70 dark:bg-zinc-900"
                    >
                      <div
                        style={{
                          background: skin.swatchBackground,
                          borderColor: skin.swatchBorder,
                          color: skin.swatchText,
                        }}
                        className="flex h-3.5 w-16 items-center justify-center gap-1 rounded-b-lg border-x border-b shadow-2xs"
                      >
                        <span className="h-1 w-1 rounded-full bg-current opacity-80" />
                        <span className="h-1 w-1 rounded-full bg-current opacity-60" />
                        <span className="h-1 w-1 rounded-full bg-current opacity-80" />
                      </div>
                    </div>
                    <div className="text-xs font-bold">{skin.label}</div>
                    <div className="text-[10px] opacity-60">
                      {skin.description}
                    </div>
                  </button>
                );
              })}
            </div>

            {BAR_SURFACE_THEMES.filter((s) => s.featured).map((skin) => {
              const selected =
                (appearance.surfaceTheme ?? "adaptive") === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => updateAppearance({ surfaceTheme: skin.id })}
                  style={
                    selected
                      ? {
                          borderColor: "var(--wdi-accent)",
                          backgroundColor: "var(--wdi-accent-soft)",
                        }
                      : undefined
                  }
                  className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    selected
                      ? "ring-1 ring-current/30"
                      : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                  }`}
                >
                  <div
                    style={{
                      backgroundImage:
                        "radial-gradient(circle at 20% 35%, rgba(56,189,248,0.34), transparent 52%), radial-gradient(circle at 80% 70%, rgba(129,140,248,0.30), transparent 52%), repeating-linear-gradient(45deg, rgba(120,120,128,0.11) 0px, rgba(120,120,128,0.11) 6px, transparent 6px, transparent 12px)",
                    }}
                    className="flex h-11 w-20 shrink-0 items-start justify-center rounded-lg border border-zinc-300/60 bg-zinc-200/60 pt-0 md:w-28 dark:border-zinc-700/70 dark:bg-zinc-900"
                  >
                    <div
                      style={{
                        background: skin.swatchBackground,
                        borderColor: skin.swatchBorder,
                        color: skin.swatchText,
                        boxShadow:
                          "inset 0 1px 0 rgba(255,255,255,0.9), 0 3px 10px rgba(14,165,233,0.22)",
                      }}
                      className="flex h-4.5 w-20 items-center justify-center gap-1 rounded-b-lg border-x border-b backdrop-blur-sm"
                    >
                      <span className="h-1 w-1 rounded-full bg-current opacity-85" />
                      <span className="h-1 w-1 rounded-full bg-current opacity-65" />
                      <span className="h-1 w-1 rounded-full bg-current opacity-85" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold">{skin.label}</span>
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[9.5px] font-bold text-sky-700 dark:text-sky-300">
                        Adattivo · Ottico
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] opacity-65">
                      {skin.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Card Colore d'Accento & Tipografia */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Colore d'Accento
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Personalizza il colore d'accento della barra superiore e dell'anteprima (le Impostazioni restano sui colori neutri di sistema).
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold opacity-75">
                  {prevAcc.label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
                {ACCENT_COLOR_PRESETS.map((acc) => {
                  const active = (appearance.accentColor ?? "sky") === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => updateAppearance({ accentColor: acc.id })}
                      style={
                        active
                          ? {
                              borderColor: acc.hex,
                              backgroundColor: acc.softHex,
                            }
                          : undefined
                      }
                      className={`flex flex-col items-center gap-1.5 rounded-xl border py-2 px-1.5 text-[10.5px] font-semibold transition cursor-pointer ${
                        active
                          ? "font-bold shadow-2xs"
                          : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60"
                      }`}
                    >
                      <span
                        style={{ backgroundColor: acc.hex }}
                        className={`h-4 w-4 rounded-full shadow-xs ${
                          active
                            ? "ring-2 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900"
                            : ""
                        }`}
                      />
                      <span className="truncate">{acc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
              <div>
                <div className="text-xs font-semibold">
                  Tipografia compatta ad alta leggibilità
                </div>
                <div className="text-[11px] opacity-60">
                  Ottimizza spaziatura dei caratteri e numeri tabellari su barra, tendine e widget.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateAppearance({
                    compactTypography: !appearance.compactTypography,
                  })
                }
                className="shrink-0 cursor-pointer"
              >
                <ToggleSwitch checked={appearance.compactTypography ?? true} />
              </button>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/90 px-3 py-2.5 text-[11px] leading-relaxed dark:border-zinc-800 dark:bg-zinc-950/60">
              <span className="font-semibold">Finestra Impostazioni:</span>{" "}
              <span className="opacity-75">
                mantiene sempre sfondo solido opaco e tema nativo di Windows ({osTheme === "dark" ? "Scuro" : "Chiaro"}), indipendentemente da tema, skin o accento scelti per la barra, così da evitare artefatti grafici all'apertura.
              </span>
            </div>
          </section>
        </div>
      )}

      {/* LINGUETTA 2: TRASPARENZA + OMBRA */}
      {activeSubtab === "surface" && (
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
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.08] px-2.5 py-1.5 text-[10.5px] opacity-85">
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
                {curBarZoomPct !== 100 && (
                  <button
                    type="button"
                    onClick={() => updateAppearance({ barZoom: 1.0 })}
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
                  {curBarZoomPct}%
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
                value={curBarZoomPct}
                onChange={(val) =>
                  updateAppearance({ barZoom: clampBarZoom(val / 100) })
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

            <div className="grid grid-cols-3 gap-1.5 md:grid-cols-6">
              {BAR_ZOOM_PRESETS.map((preset) => {
                const active = Math.abs(curBarZoom - preset.value) < 0.005;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateAppearance({ barZoom: preset.value })}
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

            {curBarZoomPct > 110 && (
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.08] px-2.5 py-1.5 text-[10.5px] opacity-85">
                Su schermi piccoli o con scaling Windows elevato (150%–175%) i pannelli larghi a 3 colonne come Media vengono limitati automaticamente alla larghezza del monitor per evitare tagli ai lati.
              </div>
            )}
          </section>
        </div>
      )}

      {/* LINGUETTA 3: EFFETTI GPU & MATERIALI OTTICI */}
      {activeSubtab === "effects" && (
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
                      Sfocatura Acrylic reale dietro la barra (DWM Win32)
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
                            ? `${acrylicStatus.backend === "dwm-blur" ? "Blur DWM" : "Acrylic DWM"} · Attivo`
                            : `${acrylicStatus.backend === "dwm-blur" ? "Blur DWM" : "Acrylic DWM"} · Pronto`
                          : "Fallback SVG"}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-60">
                    Sfoca realmente il desktop e le finestre dietro la silhouette curva della notch tramite Acrylic/Blur DWM e maschera di regione Win32.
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
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-2.5 py-1.5 text-[10.5px] opacity-90">
                  Modalità fallback attiva: {acrylicStatus.reason}.
                </div>
              )}

              {nativeAcrylicOn && !acrylicOpacityActive && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[0.08] px-2.5 py-1.5 text-[10.5px]">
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
      )}

      {/* LINGUETTA 4: ANIMAZIONE */}
      {activeSubtab === "motion" && (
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
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                        window.setTimeout(
                          () => setPreviewExpanded(false),
                          900
                        );
                      }}
                      className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        isSelected
                          ? "border-sky-500 bg-sky-500/[0.07] ring-1 ring-sky-500"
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
      )}
    </div>
  );
};
