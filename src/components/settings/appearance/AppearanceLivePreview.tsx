import React from "react";
import { motion } from "motion/react";
import type { AppearancePreferences } from "../../../types/plugins";
import { getContainerTransition } from "../../../utils/motionPresets";
import { WDI_NOISE_DATA_URI } from "../../../utils/noiseTexture";
import {
  NOTCH_BOTTOM_RADIUS,
  NOTCH_COLLAPSED_HEIGHT,
  NOTCH_FOOT_INSET,
  NOTCH_WING_WIDTH,
  buildNotchSCurveGeometry,
} from "../../../utils/notchGeometry";
import {
  BAR_SURFACE_THEMES,
  getAccentMeta,
  opacityToTransparencyPercent,
  resolveBarShadowFilter,
  resolveBarZoomPercent,
  resolveIconVisibility,
  resolveSurfaceVisuals,
} from "../../../utils/themeSkins";
import { WeatherConditionGraphic } from "../../WeatherConditionGraphic";

interface AppearanceLivePreviewProps {
  appearance: AppearancePreferences;
  effectiveTheme: "light" | "dark";
  previewExpanded: boolean;
  setPreviewExpanded: React.Dispatch<React.SetStateAction<boolean>>;
}

export const AppearanceLivePreview: React.FC<AppearanceLivePreviewProps> = ({
  appearance,
  effectiveTheme,
  previewExpanded,
  setPreviewExpanded,
}) => {
  const curTransPct = opacityToTransparencyPercent(appearance.barOpacity);
  const curBarZoomPct = resolveBarZoomPercent(appearance.barZoom);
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
  <section className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
    <div className="mb-2 flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold opacity-70">
        Anteprima live · {skinMeta.label} · {curTransPct}%{appearance.barZoomAuto ? " · Zoom Auto" : curBarZoomPct !== 100 ? ` · Zoom ${curBarZoomPct}%` : ""}
      </span>
      <button
        type="button"
        onClick={() => setPreviewExpanded((v) => !v)}
        className="rounded-lg wdi-accent-chip wdi-accent-chip-hover px-2.5 py-1 text-[10.5px] font-semibold transition cursor-pointer"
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
                  stopOpacity={prevVis.isDarkSurface ? "0.06" : "0.14"}
                />
                <stop
                  offset="48%"
                  stopColor={prevVis.liquidRimColors.mid}
                  stopOpacity={prevVis.isDarkSurface ? "0.42" : "0.56"}
                />
                <stop
                  offset="100%"
                  stopColor={prevVis.liquidRimColors.end}
                  stopOpacity={prevVis.isDarkSurface ? "0.86" : "0.96"}
                />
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
              <rect
                x="0"
                y="0"
                width={sW}
                height={pH}
                fill="url(#wdi-prev-sheen)"
                opacity={prevVis.fillOpacity}
              />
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
              strokeWidth="1.9"
              stroke="url(#wdi-prev-liquid-stroke)"
              strokeOpacity={prevVis.strokeOpacity * (prevVis.isDarkSurface ? 0.16 : 0.22)}
              strokeLinecap="round"
              className="transition-colors duration-200"
            />
          )}
          <path
            d={strokeD}
            fill="none"
            strokeWidth={prevVis.isLiquidGlass ? "1" : "0.95"}
            stroke={prevVis.isLiquidGlass ? "url(#wdi-prev-liquid-stroke)" : "url(#wdi-prev-stroke-fade)"}
            strokeOpacity={prevVis.isDarkSurface ? prevVis.strokeOpacity * 0.78 : prevVis.strokeOpacity}
            strokeLinecap="round"
            className="transition-colors duration-200"
          />
        </svg>

        <div
          style={prevIconVisStyle}
          className={`wdi-bar-icons flex h-9 w-full shrink-0 items-center justify-center gap-2 px-4 ${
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
                animated={false}
                className={`h-4 w-4 shrink-0 ${
                  appearance.weatherIconStyle &&
                  appearance.weatherIconStyle !== "classic"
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
  );
};
