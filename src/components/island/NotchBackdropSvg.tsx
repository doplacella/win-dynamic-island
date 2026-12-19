import React from "react";
import { motion } from "motion/react";
import type { AppearancePreferences, PluginId } from "../../types/plugins";
import type { ResolvedSurfaceVisuals } from "../../utils/themeSkins";
import { WDI_NOISE_DATA_URI } from "../../utils/noiseTexture";
import { ULTRA_COMPACT_HEIGHT } from "./constants";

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
  notchSpotlightRef: React.RefObject<SVGCircleElement | null>;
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
  notchSpotlightRef,
}) => {
  return (
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ left: -activeEarR, top: 0, filter: notchShadowFilter }}
          className="pointer-events-none absolute -z-10 overflow-visible"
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
            <linearGradient id="wdi-liquid-caustic-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
              <stop offset="50%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.85" />
              <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            </linearGradient>
            <radialGradient id="wdi-notch-cursor-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="1" />
              <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            </radialGradient>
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
              <rect x="-40" y="0" width={svgW + 80} height={svgH + 64} />
            </clipPath>
            <pattern
              id="wdi-notch-noise"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <image href={WDI_NOISE_DATA_URI} width="48" height="48" />
            </pattern>
          </defs>
          {(appearancePrefs.liquidMorph ?? true) &&
            appearancePrefs.animationsEnabled &&
            (isCollapsingToUltra || isEnteringFromUltra) &&
            surfaceVisuals.fillOpacity > 0.08 && (
              <g clipPath="url(#wdi-liquid-top-guard)">
                <g filter="url(#wdi-liquid-goo)">
                  <rect
                    x={activeEarR + 2}
                    y={-28}
                    width={Math.max(24, safeW - 4)}
                    height={Math.max(32, svgH + 24)}
                    rx={activeBotR}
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
            d={notchFillPath}
            fill={surfaceVisuals.fillColor}
            fillOpacity={surfaceVisuals.fillOpacity}
            className="transition-colors duration-200"
          />
          {(appearancePrefs.glassEffects ?? true) && surfaceVisuals.fillOpacity > 0.04 && (
            <g clipPath="url(#wdi-notch-clip)">
              <rect x="0" y="0" width={svgW} height={svgH} fill="url(#wdi-notch-sheen)" />
              <rect
                x="0"
                y="0"
                width={svgW}
                height={svgH}
                fill="url(#wdi-notch-noise)"
                opacity={surfaceVisuals.noiseOpacity}
              />
              {(appearancePrefs.liquidMorph ?? true) &&
                appearancePrefs.animationsEnabled &&
                (activePlugin || isOverflowDrawerVisible || isEnteringFromUltra) && (
                  <rect
                    key={activePlugin ?? (isOverflowDrawerVisible ? "overflow" : "wake")}
                    x="0"
                    y="0"
                    width={Math.max(120, svgW * 0.45)}
                    height={svgH}
                    fill="url(#wdi-liquid-caustic-grad)"
                    className="wdi-liquid-caustic"
                  />
                )}
              <circle
                ref={notchSpotlightRef}
                cx={svgW / 2}
                cy={16}
                r="138"
                fill="url(#wdi-notch-cursor-glow)"
                opacity="0"
                style={{ transition: "opacity 220ms ease" }}
              />
            </g>
          )}
          <g clipPath="url(#wdi-notch-clip)">
            <path
              d={innerNotchRimPath}
              fill="none"
              strokeWidth="0.9"
              stroke="url(#wdi-notch-rim-grad)"
              strokeOpacity={surfaceVisuals.fillOpacity}
            />
          </g>
          <path
            d={notchStrokePath}
            fill="none"
            strokeWidth="1.25"
            stroke={surfaceVisuals.strokeColor}
            strokeOpacity={surfaceVisuals.strokeOpacity}
            className="transition-colors duration-200"
          />
        </svg>
  );
};
