import React, { useImperativeHandle, useRef } from "react";
import { motion } from "motion/react";
import type { AppearancePreferences, PluginId } from "../../types/plugins";
import type { ResolvedSurfaceVisuals } from "../../utils/themeSkins";
import { WDI_NOISE_DATA_URI } from "../../utils/noiseTexture";
import { ULTRA_COMPACT_HEIGHT } from "./constants";

export interface NotchBackdropDomGeom {
  svgW: number;
  svgH: number;
  safeW: number;
  activeEarR: number;
  activeBotR: number;
  fillPath: string;
  strokePath: string;
  innerRimPath: string;
}

export interface NotchBackdropDomHandle {
  applyGeometry: (geom: NotchBackdropDomGeom) => void;
}

interface NotchBackdropSvgProps {
  svgW: number;
  svgH: number;
  safeW: number;
  activeEarR: number;
  activeBotR: number;
  notchShadowFilter: string | undefined;
  notchFillPath: string;
  notchStrokePath: string;
  innerNotchRimPath: string;
  surfaceVisuals: ResolvedSurfaceVisuals;
  appearancePrefs: AppearancePreferences;
  isCollapsingToUltra: boolean;
  isEnteringFromUltra: boolean;
  activePlugin: PluginId | null;
  isOverflowDrawerVisible: boolean;
  suppressCaustic?: boolean;
<<<<<<< HEAD
  domHandleRef?: React.RefObject<NotchBackdropDomHandle | null>;
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
  notchSpotlightRef: React.RefObject<SVGCircleElement | null>;
  notchRimGradRef?: React.RefObject<SVGRadialGradientElement | null>;
  notchRimPathRef?: React.RefObject<SVGPathElement | null>;
}

export const NotchBackdropSvg: React.FC<NotchBackdropSvgProps> = ({
  svgW,
  svgH,
  safeW,
  activeEarR,
  activeBotR,
  notchShadowFilter,
  notchFillPath,
  notchStrokePath,
  innerNotchRimPath,
  surfaceVisuals,
  appearancePrefs,
  isCollapsingToUltra,
  isEnteringFromUltra,
  activePlugin,
  isOverflowDrawerVisible,
  suppressCaustic = false,
<<<<<<< HEAD
  domHandleRef,
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
  notchSpotlightRef,
  notchRimGradRef,
  notchRimPathRef,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const shellSvgRef = useRef<SVGSVGElement>(null);
  const fxSvgRef = useRef<SVGSVGElement>(null);
  const topGuardRectRef = useRef<SVGRectElement>(null);
  const gooRectRef = useRef<SVGRectElement>(null);
  const baseFillPathRef = useRef<SVGPathElement>(null);
  const shellClipPathRef = useRef<SVGPathElement>(null);
  const fxClipPathRef = useRef<SVGPathElement>(null);
  const sheenRectRef = useRef<SVGRectElement>(null);
  const meniscusRectRef = useRef<SVGRectElement>(null);
  const bounceRectRef = useRef<SVGRectElement>(null);
  const noiseRectRef = useRef<SVGRectElement>(null);
  const causticRectRef = useRef<SVGRectElement>(null);
  const innerRimPathRef = useRef<SVGPathElement>(null);
  const outerStrokePathRef = useRef<SVGPathElement>(null);
  const strokePathRef = useRef<SVGPathElement>(null);

  const fallbackHandleRef = useRef<NotchBackdropDomHandle | null>(null);
  useImperativeHandle(
    domHandleRef ?? fallbackHandleRef,
    () => ({
      applyGeometry: (g: NotchBackdropDomGeom) => {
        const wStr = String(g.svgW);
        const hStr = String(g.svgH);
        const vb = `0 0 ${g.svgW} ${g.svgH}`;

        if (wrapRef.current) {
          wrapRef.current.style.width = `${g.svgW}px`;
          wrapRef.current.style.height = `${g.svgH}px`;
        }
        if (shellSvgRef.current) {
          shellSvgRef.current.setAttribute("width", wStr);
          shellSvgRef.current.setAttribute("height", hStr);
          shellSvgRef.current.setAttribute("viewBox", vb);
        }
        if (fxSvgRef.current) {
          fxSvgRef.current.setAttribute("width", wStr);
          fxSvgRef.current.setAttribute("height", hStr);
          fxSvgRef.current.setAttribute("viewBox", vb);
        }
        if (topGuardRectRef.current) {
          topGuardRectRef.current.setAttribute("width", String(g.svgW + 80));
          topGuardRectRef.current.setAttribute("height", String(g.svgH + 64));
        }
        if (gooRectRef.current) {
          gooRectRef.current.setAttribute("x", String(g.activeEarR + 2));
          gooRectRef.current.setAttribute("width", String(Math.max(24, g.safeW - 4)));
          gooRectRef.current.setAttribute("height", String(Math.max(32, g.svgH + 24)));
          gooRectRef.current.setAttribute("rx", String(Math.max(8, g.activeBotR)));
        }
        baseFillPathRef.current?.setAttribute("d", g.fillPath);
        shellClipPathRef.current?.setAttribute("d", g.fillPath);
        fxClipPathRef.current?.setAttribute("d", g.fillPath);
        innerRimPathRef.current?.setAttribute("d", g.innerRimPath);
        outerStrokePathRef.current?.setAttribute("d", g.strokePath);
        strokePathRef.current?.setAttribute("d", g.strokePath);
        notchRimPathRef?.current?.setAttribute("d", g.strokePath);

        if (sheenRectRef.current) {
          sheenRectRef.current.setAttribute("width", wStr);
          sheenRectRef.current.setAttribute("height", hStr);
        }
        if (meniscusRectRef.current) {
          meniscusRectRef.current.setAttribute("width", wStr);
          meniscusRectRef.current.setAttribute(
            "height",
            String(Math.max(12, Math.min(34, g.svgH * 0.46)))
          );
        }
        if (bounceRectRef.current) {
          bounceRectRef.current.setAttribute("width", wStr);
          bounceRectRef.current.setAttribute("height", hStr);
        }
        if (noiseRectRef.current) {
          noiseRectRef.current.setAttribute("width", wStr);
          noiseRectRef.current.setAttribute("height", hStr);
        }
        if (causticRectRef.current) {
          causticRectRef.current.setAttribute(
            "width",
            String(Math.max(120, g.svgW * 0.45))
          );
          causticRectRef.current.setAttribute("height", hStr);
        }
      },
    }),
    [domHandleRef, notchRimPathRef]
  );

  const isLiquid = Boolean(surfaceVisuals.isLiquidGlass && surfaceVisuals.liquidRimColors);
  const rimColors = surfaceVisuals.liquidRimColors;
  const glassOn = appearancePrefs.glassEffects ?? true;
  const useCausticDisp =
    isLiquid &&
    glassOn &&
    !suppressCaustic &&
    (appearancePrefs.liquidMorph ?? true) &&
    appearancePrefs.animationsEnabled;
  const causticKey = isEnteringFromUltra
    ? "wake"
    : isOverflowDrawerVisible
    ? "overflow"
    : activePlugin
    ? "panel-open"
    : "idle";

  return (
    <div
<<<<<<< HEAD
      ref={wrapRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
      aria-hidden="true"
      style={{
        left: "50%",
        transform: "translateX(-50%)",
        top: 0,
        width: svgW,
        height: svgH,
      }}
      className="pointer-events-none absolute -z-10 overflow-visible"
    >
<<<<<<< HEAD
      {/* Guscio statico unificato (sfondo + luci + grana + bordi + drop-shadow nello stesso pass vettoriale) */}
      <svg
        ref={shellSvgRef}
=======
      {/* Livello base isolato con drop-shadow: i movimenti del mouse sull'overlay non invalidano l'ombra */}
      <svg
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        style={{ filter: notchShadowFilter }}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        <defs>
          <filter id="wdi-liquid-goo" x="-25%" y="-35%" width="150%" height="190%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
              result="goo"
            />
          </filter>
          <clipPath id="wdi-liquid-top-guard">
<<<<<<< HEAD
            <rect ref={topGuardRectRef} x="-40" y="0" width={svgW + 80} height={svgH + 64} />
          </clipPath>
          <clipPath id="wdi-notch-clip">
            <path ref={shellClipPathRef} d={notchFillPath} />
          </clipPath>
          <linearGradient
            id="wdi-notch-rim-grad"
            x1="0%"
            y1="0%"
            x2="0%"
            y2="100%"
          >
            <stop offset="0%" stopColor={surfaceVisuals.innerRimTopColor} stopOpacity="0" />
            <stop offset="18%" stopColor={surfaceVisuals.innerRimTopColor} stopOpacity="1" />
            <stop offset="100%" stopColor={surfaceVisuals.innerRimBottomColor} />
          </linearGradient>
          <linearGradient id="wdi-notch-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="1" />
            <stop offset="55%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wdi-notch-stroke-fade" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={surfaceVisuals.strokeColor} stopOpacity="0.1" />
            <stop offset="48%" stopColor={surfaceVisuals.strokeColor} stopOpacity="0.58" />
            <stop offset="100%" stopColor={surfaceVisuals.strokeColor} stopOpacity="1" />
          </linearGradient>
          <pattern
            id="wdi-notch-noise"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <image href={WDI_NOISE_DATA_URI} width="48" height="48" />
          </pattern>
          {isLiquid && rimColors && (
            <>
              <linearGradient
                id="wdi-liquid-prismatic-stroke"
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop
                  offset="0%"
                  stopColor={rimColors.start}
                  stopOpacity={surfaceVisuals.isDarkSurface ? "0.06" : "0.14"}
                />
                <stop
                  offset="48%"
                  stopColor={rimColors.mid}
                  stopOpacity={surfaceVisuals.isDarkSurface ? "0.42" : "0.56"}
                />
                <stop
                  offset="100%"
                  stopColor={rimColors.end}
                  stopOpacity={surfaceVisuals.isDarkSurface ? "0.86" : "0.96"}
                />
              </linearGradient>
              <linearGradient id="wdi-liquid-meniscus" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0.65" />
                <stop offset="35%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0.3" />
                <stop offset="100%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0" />
              </linearGradient>
              <linearGradient id="wdi-liquid-bottom-bounce" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor={surfaceVisuals.liquidInnerGlowColor ?? surfaceVisuals.spotlightColor} stopOpacity="0.85" />
                <stop offset="46%" stopColor={surfaceVisuals.liquidInnerGlowColor ?? surfaceVisuals.spotlightColor} stopOpacity="0" />
              </linearGradient>
            </>
          )}
=======
            <rect x="-40" y="0" width={svgW + 80} height={svgH + 64} />
          </clipPath>
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
        </defs>
        {(appearancePrefs.liquidMorph ?? true) &&
          appearancePrefs.animationsEnabled &&
          (isCollapsingToUltra || isEnteringFromUltra) &&
          surfaceVisuals.fillOpacity > 0.08 && (
            <g clipPath="url(#wdi-liquid-top-guard)">
              <g filter="url(#wdi-liquid-goo)">
                <rect
<<<<<<< HEAD
                  ref={gooRectRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
                  x={activeEarR + 2}
                  y={-28}
                  width={Math.max(24, safeW - 4)}
                  height={Math.max(32, svgH + 24)}
                  rx={Math.max(8, activeBotR)}
                  fill={surfaceVisuals.fillColor}
                  fillOpacity={surfaceVisuals.fillOpacity}
                />
                <motion.ellipse
                  cx={svgW / 2}
                  initial={
                    isCollapsingToUltra
                      ? { cy: svgH - 6, rx: Math.min(48, safeW * 0.24), ry: 7, opacity: 0.9 }
                      : { cy: svgH + 10, rx: 22, ry: 8, opacity: 0.85 }
                  }
                  animate={
                    isCollapsingToUltra
                      ? { cy: ULTRA_COMPACT_HEIGHT + 4, rx: 14, ry: 5, opacity: 0 }
                      : { cy: svgH - 6, rx: Math.min(54, safeW * 0.28), ry: 6, opacity: 0 }
                  }
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                  fill={surfaceVisuals.fillColor}
                  fillOpacity={surfaceVisuals.fillOpacity}
                />
              </g>
            </g>
          )}
        <path
<<<<<<< HEAD
          ref={baseFillPathRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
          d={notchFillPath}
          fill={surfaceVisuals.fillColor}
          fillOpacity={surfaceVisuals.fillOpacity}
        />
<<<<<<< HEAD
        {glassOn && surfaceVisuals.fillOpacity > 0.04 && (
          <g clipPath="url(#wdi-notch-clip)">
            <rect
              ref={sheenRectRef}
=======
      </svg>

      {/* Livello overlay senza filter CSS: luci, grana, alone attenuato e bordi esterni netti */}
      <svg
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        <defs>
          <clipPath id="wdi-notch-clip">
            <path d={notchFillPath} />
          </clipPath>
          <linearGradient
            id="wdi-notch-rim-grad"
            x1="0%"
            y1="0%"
            x2="0%"
            y2="100%"
          >
            <stop offset="0%" stopColor={surfaceVisuals.innerRimTopColor} stopOpacity="0" />
            <stop offset="18%" stopColor={surfaceVisuals.innerRimTopColor} stopOpacity="1" />
            <stop
              offset="100%"
              stopColor={surfaceVisuals.innerRimBottomColor}
            />
          </linearGradient>
          <linearGradient id="wdi-notch-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="1" />
            <stop offset="55%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wdi-notch-stroke-fade" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={surfaceVisuals.strokeColor} stopOpacity="0.1" />
            <stop offset="48%" stopColor={surfaceVisuals.strokeColor} stopOpacity="0.58" />
            <stop offset="100%" stopColor={surfaceVisuals.strokeColor} stopOpacity="1" />
          </linearGradient>
          <linearGradient id="wdi-liquid-caustic-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            <stop offset="50%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.72" />
            <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
          </linearGradient>
          <radialGradient id="wdi-notch-cursor-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.9" />
            <stop offset="62%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
          </radialGradient>
          <pattern
            id="wdi-notch-noise"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <image href={WDI_NOISE_DATA_URI} width="48" height="48" />
          </pattern>
          {isLiquid && rimColors && (
            <>
              <linearGradient
                id="wdi-liquid-prismatic-stroke"
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop
                  offset="0%"
                  stopColor={rimColors.start}
                  stopOpacity={surfaceVisuals.isDarkSurface ? "0.06" : "0.14"}
                />
                <stop
                  offset="48%"
                  stopColor={rimColors.mid}
                  stopOpacity={surfaceVisuals.isDarkSurface ? "0.42" : "0.56"}
                />
                <stop
                  offset="100%"
                  stopColor={rimColors.end}
                  stopOpacity={surfaceVisuals.isDarkSurface ? "0.86" : "0.96"}
                />
              </linearGradient>
              <radialGradient
                ref={notchRimGradRef}
                id="wdi-liquid-edge-spot"
                gradientUnits="userSpaceOnUse"
                cx={svgW / 2}
                cy={svgH / 2}
                r="84"
              >
                <stop offset="0%" stopColor={rimColors.highlight} stopOpacity="0.72" />
                <stop offset="52%" stopColor={rimColors.mid} stopOpacity="0.28" />
                <stop offset="100%" stopColor={rimColors.end} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="wdi-liquid-meniscus" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0.65" />
                <stop offset="35%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0.3" />
                <stop offset="100%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0" />
              </linearGradient>
              <linearGradient id="wdi-liquid-bottom-bounce" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor={surfaceVisuals.liquidInnerGlowColor ?? surfaceVisuals.spotlightColor} stopOpacity="0.85" />
                <stop offset="46%" stopColor={surfaceVisuals.liquidInnerGlowColor ?? surfaceVisuals.spotlightColor} stopOpacity="0" />
              </linearGradient>
              {useCausticDisp && (
                <filter id="wdi-liquid-caustic-disp" x="-12%" y="-12%" width="124%" height="124%">
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.014 0.035"
                    numOctaves="1"
                    seed="7"
                    result="warp"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="warp"
                    scale="7"
                    xChannelSelector="R"
                    yChannelSelector="G"
                  />
                </filter>
              )}
            </>
          )}
        </defs>
        {glassOn && surfaceVisuals.fillOpacity > 0.04 && (
          <g clipPath="url(#wdi-notch-clip)">
            <rect
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
              x="0"
              y="0"
              width={svgW}
              height={svgH}
              fill="url(#wdi-notch-sheen)"
              opacity={surfaceVisuals.fillOpacity}
            />
            {isLiquid && (
              <>
                <rect
<<<<<<< HEAD
                  ref={meniscusRectRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
                  x="0"
                  y="0"
                  width={svgW}
                  height={Math.max(12, Math.min(34, svgH * 0.46))}
                  fill="url(#wdi-liquid-meniscus)"
                  opacity={surfaceVisuals.fillOpacity}
                />
                <rect
<<<<<<< HEAD
                  ref={bounceRectRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
                  x="0"
                  y="0"
                  width={svgW}
                  height={svgH}
                  fill="url(#wdi-liquid-bottom-bounce)"
                  opacity={surfaceVisuals.fillOpacity}
                />
              </>
            )}
            <rect
<<<<<<< HEAD
              ref={noiseRectRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
              x="0"
              y="0"
              width={svgW}
              height={svgH}
              fill="url(#wdi-notch-noise)"
              opacity={surfaceVisuals.noiseOpacity}
            />
<<<<<<< HEAD
=======
            {(appearancePrefs.liquidMorph ?? true) &&
              appearancePrefs.animationsEnabled &&
              !suppressCaustic &&
              (activePlugin || isOverflowDrawerVisible || isEnteringFromUltra) && (
                <g filter={useCausticDisp ? "url(#wdi-liquid-caustic-disp)" : undefined}>
                  <rect
                    key={causticKey}
                    x="0"
                    y="0"
                    width={Math.max(120, svgW * 0.45)}
                    height={svgH}
                    fill="url(#wdi-liquid-caustic-grad)"
                    className="wdi-liquid-caustic"
                  />
                </g>
              )}
            <circle
              ref={notchSpotlightRef}
              cx={svgW / 2}
              cy={16}
              r={isLiquid ? "112" : "98"}
              fill="url(#wdi-notch-cursor-glow)"
              opacity="0"
              style={{ transition: "opacity 200ms ease" }}
            />
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
          </g>
        )}
        <g clipPath="url(#wdi-notch-clip)">
          <path
<<<<<<< HEAD
            ref={innerRimPathRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
            d={innerNotchRimPath}
            fill="none"
            strokeWidth={isLiquid ? "1.1" : "0.9"}
            stroke="url(#wdi-notch-rim-grad)"
<<<<<<< HEAD
            strokeOpacity={
              isLiquid
                ? surfaceVisuals.fillOpacity * 0.78
                : surfaceVisuals.fillOpacity * 0.85
            }
=======
            strokeOpacity={isLiquid ? surfaceVisuals.fillOpacity * 0.78 : surfaceVisuals.fillOpacity * 0.85}
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
          />
        </g>
        {isLiquid && surfaceVisuals.liquidOuterRimColor && (
          <path
<<<<<<< HEAD
            ref={outerStrokePathRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
            d={notchStrokePath}
            fill="none"
            strokeWidth="1.5"
            stroke="url(#wdi-liquid-prismatic-stroke)"
<<<<<<< HEAD
            strokeOpacity={
              surfaceVisuals.strokeOpacity * (surfaceVisuals.isDarkSurface ? 0.14 : 0.2)
            }
=======
            strokeOpacity={surfaceVisuals.strokeOpacity * (surfaceVisuals.isDarkSurface ? 0.14 : 0.2)}
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
            strokeLinecap="round"
          />
        )}
        <path
          ref={strokePathRef}
          d={notchStrokePath}
          fill="none"
          strokeWidth={isLiquid ? "1" : "0.95"}
          stroke={isLiquid ? "url(#wdi-liquid-prismatic-stroke)" : "url(#wdi-notch-stroke-fade)"}
<<<<<<< HEAD
          strokeOpacity={
            surfaceVisuals.isDarkSurface
              ? surfaceVisuals.strokeOpacity * 0.78
              : surfaceVisuals.strokeOpacity
          }
          strokeLinecap="round"
        />
      </svg>

      {/* Livello interattivo separato senza filter CSS: i movimenti del mouse non invalidano mai l'ombra */}
      <svg
        ref={fxSvgRef}
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        <defs>
          <clipPath id="wdi-notch-fx-clip">
            <path ref={fxClipPathRef} d={notchFillPath} />
          </clipPath>
          <linearGradient id="wdi-liquid-caustic-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            <stop offset="50%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.72" />
            <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
          </linearGradient>
          <radialGradient id="wdi-notch-cursor-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.9" />
            <stop offset="62%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
          </radialGradient>
          {isLiquid && rimColors && (
            <>
              <radialGradient
                ref={notchRimGradRef}
                id="wdi-liquid-edge-spot"
                gradientUnits="userSpaceOnUse"
                cx={svgW / 2}
                cy={svgH / 2}
                r="84"
              >
                <stop offset="0%" stopColor={rimColors.highlight} stopOpacity="0.72" />
                <stop offset="52%" stopColor={rimColors.mid} stopOpacity="0.28" />
                <stop offset="100%" stopColor={rimColors.end} stopOpacity="0" />
              </radialGradient>
              {useCausticDisp && (
                <filter id="wdi-liquid-caustic-disp" x="-12%" y="-12%" width="124%" height="124%">
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.014 0.035"
                    numOctaves="1"
                    seed="7"
                    result="warp"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="warp"
                    scale="7"
                    xChannelSelector="R"
                    yChannelSelector="G"
                  />
                </filter>
              )}
            </>
          )}
        </defs>
        {glassOn && surfaceVisuals.fillOpacity > 0.04 && (
          <g clipPath="url(#wdi-notch-fx-clip)">
            {(appearancePrefs.liquidMorph ?? true) &&
              appearancePrefs.animationsEnabled &&
              !suppressCaustic &&
              (activePlugin || isOverflowDrawerVisible || isEnteringFromUltra) && (
                <g filter={useCausticDisp ? "url(#wdi-liquid-caustic-disp)" : undefined}>
                  <rect
                    ref={causticRectRef}
                    key={causticKey}
                    x="0"
                    y="0"
                    width={Math.max(120, svgW * 0.45)}
                    height={svgH}
                    fill="url(#wdi-liquid-caustic-grad)"
                    className="wdi-liquid-caustic"
                  />
                </g>
              )}
            <circle
              ref={notchSpotlightRef}
              cx={svgW / 2}
              cy={16}
              r={isLiquid ? "112" : "98"}
              fill="url(#wdi-notch-cursor-glow)"
              opacity="0"
              style={{ transition: "opacity 200ms ease" }}
            />
          </g>
        )}
=======
          strokeOpacity={surfaceVisuals.isDarkSurface ? surfaceVisuals.strokeOpacity * 0.78 : surfaceVisuals.strokeOpacity}
          strokeLinecap="round"
        />
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
        {isLiquid && glassOn && (
          <path
            ref={notchRimPathRef}
            d={notchStrokePath}
            fill="none"
            strokeWidth="1"
            stroke="url(#wdi-liquid-edge-spot)"
            strokeLinecap="round"
            opacity="0"
            style={{ transition: "opacity 200ms ease" }}
          />
        )}
      </svg>
    </div>
  );
};
