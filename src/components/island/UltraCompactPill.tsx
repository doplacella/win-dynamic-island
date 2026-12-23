import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import type {
  AppearancePreferences,
  BarBehaviorPreferences,
  CompactIndicatorsPreferences,
  PluginId,
  PomodoroState,
  WeatherPreferences,
} from "../../types/plugins";
import {
  buildNotchSCurveGeometry,
  interpolateNotchFootInset,
  interpolateNotchWingWidth,
} from "../../utils/notchGeometry";
import {
  isNativeAcrylicOpacityActive,
  opacityToTransparencyPercent,
  resolveBarShadowFilter,
  resolveIconVisibility,
  resolveSurfaceVisuals,
} from "../../utils/themeSkins";
import { WDI_NOISE_DATA_URI } from "../../utils/noiseTexture";
import {
  ULTRA_SIDE_ORDER,
  UltraSidePillId,
  UltraSlotId,
  getDefaultUltraSideOrder,
  partitionUltraSidePills,
} from "../../utils/ultraLayout";
import type { TelemetryTab } from "../plugins/SystemTelemetryWidget";
import {
  BOTTOM_RADIUS,
  ULTRA_COMPACT_HEIGHT,
  ULTRA_EDGE_PAD_PX,
  ULTRA_EXIT_LEAD_MS,
  ULTRA_PILL_GAP_PX,
  ULTRA_WHEEL_THRESHOLD,
  UltraMorphGeometry,
  UltraSlotRefFn,
  normalizeWheelDeltaY,
} from "./constants";
import { SystemHudStrip, type SystemHudEvent } from "./SystemHudStrip";
import {
  UltraBatteryPill,
  UltraGooglePills,
  UltraMediaPill,
  UltraPomodoroPill,
  UltraPrivacyPill,
  UltraWeatherPill,
  UltraWhatsAppPill,
} from "./UltraCompactPills";

// Modalità "Ultra-compatta": mostra solo le pillole attive/in uso (se abilitate) e il pulsante per riaprire la barra
export const UltraCompactPill: React.FC<{
  effectiveTheme: "light" | "dark";
  appearancePrefs: AppearancePreferences;
  compactPrefs: CompactIndicatorsPreferences;
  barBehaviorPrefs: BarBehaviorPreferences;
  weatherPrefs: WeatherPreferences;
  pomodoro: PomodoroState;
  radioName: string | null;
  radioPlaying: boolean;
  systemHud?: SystemHudEvent | null;
  morphFromBar: UltraMorphGeometry | null;
  expandTargetWidth: number;
  externalExpandSeq: number;
  onReportPillWidth: (width: number) => void;
  onFinishExpandToNormal: (
    from: UltraMorphGeometry,
    pluginId?: PluginId,
    tab?: TelemetryTab
  ) => void;
  onNotifyWheelToggleAttempt: () => boolean;
}> = ({
  effectiveTheme,
  appearancePrefs,
  compactPrefs,
  barBehaviorPrefs,
  weatherPrefs,
  pomodoro,
  radioName,
  radioPlaying,
  systemHud = null,
  morphFromBar,
  expandTargetWidth,
  externalExpandSeq,
  onReportPillWidth,
  onFinishExpandToNormal,
  onNotifyWheelToggleAttempt,
}) => {
  const pillRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const ultraSpotRef = useRef<SVGCircleElement>(null);
  const ultraRimGradRef = useRef<SVGRadialGradientElement>(null);
  const ultraRimPathRef = useRef<SVGPathElement>(null);
  const ultraSvgRef = useRef<SVGSVGElement>(null);
  const ultraClipPathRef = useRef<SVGPathElement>(null);
  const ultraTopGuardRectRef = useRef<SVGRectElement>(null);
  const ultraGooRectRef = useRef<SVGRectElement>(null);
  const ultraFillPathRef = useRef<SVGPathElement>(null);
  const ultraSheenRectRef = useRef<SVGRectElement>(null);
  const ultraMeniscusRectRef = useRef<SVGRectElement>(null);
  const ultraBounceRectRef = useRef<SVGRectElement>(null);
  const ultraNoiseRectRef = useRef<SVGRectElement>(null);
  const ultraOuterStrokeRef = useRef<SVGPathElement>(null);
  const ultraStrokePathRef = useRef<SVGPathElement>(null);
  const lastUltraLiveRef = useRef<{
    svgW: number;
    pillW: number;
    pillH: number;
    ear: number;
    bot: number;
    fillD: string;
    strokeD: string;
  } | null>(null);
  const isPillAnimatingRef = useRef<boolean>(false);
  const syncPillFrameRef = useRef<((forceCommit?: boolean) => boolean) | null>(null);
  const startW = morphFromBar ? Math.max(74, Math.min(720, morphFromBar.width)) : 74;
  const [ultraLayout, setUltraLayout] = useState<{
    hasCenter: boolean;
    left: UltraSidePillId[];
    right: UltraSidePillId[];
    extraLeft: number;
    extraRight: number;
    measuredWidth: number;
  }>({
    hasCenter: false,
    left: [],
    right: [],
    extraLeft: 0,
    extraRight: 0,
    measuredWidth: startW,
  });
  const slotElsRef = useRef<Partial<Record<UltraSlotId, HTMLElement | null>>>({});
  const slotCallbacksRef = useRef<Partial<Record<UltraSlotId, UltraSlotRefFn>>>({});
  const slotResizeObserverRef = useRef<ResizeObserver | null>(null);
  const measureRafRef = useRef<number | null>(null);
  const [liveW, setLiveW] = useState<number>(startW);
  const [liveH, setLiveH] = useState<number>(ULTRA_COMPACT_HEIGHT);
  const [isExiting, setIsExiting] = useState<boolean>(false);
  const [isEnteringFromBar, setIsEnteringFromBar] = useState<boolean>(
    Boolean(morphFromBar)
  );
  const isExitingRef = useRef<boolean>(false);
  const enterMorphTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const wheelStretchActiveRef = useRef<boolean>(false);
  const wheelTransformResetTimerRef = useRef<number | null>(null);
  const lastExternalExpandSeqRef = useRef<number>(externalExpandSeq);
  const liveWRef = useRef<number>(startW);
  liveWRef.current = liveW;
  const liveHRef = useRef<number>(ULTRA_COMPACT_HEIGHT);
  liveHRef.current = liveH;
  const reportPillWidthRef = useRef(onReportPillWidth);
  reportPillWidthRef.current = onReportPillWidth;
  const finishExpandRef = useRef(onFinishExpandToNormal);
  finishExpandRef.current = onFinishExpandToNormal;
  const animationsEnabledRef = useRef(appearancePrefs.animationsEnabled);
  animationsEnabledRef.current = appearancePrefs.animationsEnabled;
  const lastBoundsRef = useRef<{ x: number; width: number; height: number }>({
    x: -1,
    width: -1,
    height: -1,
  });
  const lastUltraBackdropRef = useRef<{
    x: number;
    width: number;
    height: number;
    ear: number;
    bot: number;
    opacity: number;
    visible: boolean;
  }>({ x: -1, width: -1, height: -1, ear: -1, bot: -1, opacity: -1, visible: false });
  const ultraAcrylicVisible = Boolean(
    (appearancePrefs.nativeAcrylic ?? true) &&
      isNativeAcrylicOpacityActive(appearancePrefs.barOpacity)
  );
  const currentFillOpacity = Math.min(
    1,
    Math.max(
      0,
      Number.isFinite(appearancePrefs.barOpacity)
        ? Math.round(appearancePrefs.barOpacity) / 100
        : 1
    )
  );

  const resetWheelStretch = useCallback((animated: boolean) => {
    wheelAccumRef.current = 0;
    wheelStretchActiveRef.current = false;
    if (wheelResetTimerRef.current !== null) {
      window.clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = null;
    }
    if (wheelTransformResetTimerRef.current !== null) {
      window.clearTimeout(wheelTransformResetTimerRef.current);
      wheelTransformResetTimerRef.current = null;
    }
    const el = pillRef.current;
    if (el) {
      el.style.transition = animated
        ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "";
      el.style.transform = "";
      if (animated) {
        wheelTransformResetTimerRef.current = window.setTimeout(() => {
          wheelTransformResetTimerRef.current = null;
          if (pillRef.current && !wheelStretchActiveRef.current) {
            pillRef.current.style.transition = "";
          }
        }, 230);
      }
    }
  }, []);

  const beginSmoothExpandToNormal = useCallback(
    (pluginId?: PluginId, tab?: TelemetryTab) => {
      if (isExitingRef.current) return;
      isExitingRef.current = true;
      resetWheelStretch(false);

      const snapshot: UltraMorphGeometry = {
        width: liveWRef.current,
        height: liveHRef.current,
      };
      if (!animationsEnabledRef.current) {
        finishExpandRef.current(snapshot, pluginId, tab);
        return;
      }

      setIsExiting(true);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        finishExpandRef.current(
          {
            width: liveWRef.current,
            height: liveHRef.current,
          },
          pluginId,
          tab
        );
      }, ULTRA_EXIT_LEAD_MS);
    },
    [resetWheelStretch]
  );

  useEffect(() => {
    if (externalExpandSeq !== lastExternalExpandSeqRef.current) {
      lastExternalExpandSeqRef.current = externalExpandSeq;
      beginSmoothExpandToNormal();
    }
  }, [externalExpandSeq, beginSmoothExpandToNormal]);

  useEffect(() => {
    if (!morphFromBar) {
      setIsEnteringFromBar(false);
      return;
    }
    if (!appearancePrefs.animationsEnabled) {
      setIsEnteringFromBar(false);
      return;
    }
    setIsEnteringFromBar(true);
    enterMorphTimerRef.current = window.setTimeout(() => {
      enterMorphTimerRef.current = null;
      setIsEnteringFromBar(false);
    }, 300);
    return () => {
      if (enterMorphTimerRef.current !== null) {
        window.clearTimeout(enterMorphTimerRef.current);
        enterMorphTimerRef.current = null;
      }
    };
  }, [morphFromBar, appearancePrefs.animationsEnabled]);

  useEffect(() => {
    return () => {
      if (enterMorphTimerRef.current !== null) {
        window.clearTimeout(enterMorphTimerRef.current);
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      if (wheelTransformResetTimerRef.current !== null) {
        window.clearTimeout(wheelTransformResetTimerRef.current);
      }
    };
  }, []);

  const naturalPillW = Math.max(74, Math.min(720, ultraLayout.measuredWidth));
  const targetPillW = isExiting
    ? Math.max(
        naturalPillW,
        Math.min(expandTargetWidth, naturalPillW + Math.round((expandTargetWidth - naturalPillW) * 0.28))
      )
    : naturalPillW;
  const targetPillH = isExiting ? ULTRA_COMPACT_HEIGHT + 5 : ULTRA_COMPACT_HEIGHT;

  const pillW = Math.max(74, liveW);
  const pillH = Math.max(ULTRA_COMPACT_HEIGHT, liveH);
  const ear = interpolateNotchWingWidth(pillH);
  const footInset = interpolateNotchFootInset(pillH);
  const ultraGeom = buildNotchSCurveGeometry(
    pillW,
    pillH,
    ear,
    BOTTOM_RADIUS,
    footInset
  );
  const bot = Math.max(8, ultraGeom.activeBottomRadius);
  const svgW = ultraGeom.svgW;
  const fillD = ultraGeom.fillPath;
  const strokeD = ultraGeom.strokePath;

  const measureLayout = useCallback(() => {
    if (isExitingRef.current || wheelStretchActiveRef.current) return;
    const els = slotElsRef.current;
    const expandEl = els.expand;
    const expandW =
      expandEl && expandEl.offsetWidth > 0
        ? expandEl.offsetWidth + ULTRA_PILL_GAP_PX
        : 0;
    const privacyEl = els.privacy;
    const hasCenter = Boolean(privacyEl && privacyEl.offsetWidth > 0);
    const centerW = hasCenter ? privacyEl!.offsetWidth + ULTRA_PILL_GAP_PX : 0;

    const activeSideIds = ULTRA_SIDE_ORDER.filter((id) => {
      const el = els[id];
      return Boolean(el && el.offsetWidth > 0);
    });

    const { left, right } = hasCenter
      ? partitionUltraSidePills(activeSideIds, expandW > 0)
      : { left: activeSideIds, right: [] as UltraSidePillId[] };

    const leftTotalW = left.reduce((sum, id) => {
      const el = els[id];
      return sum + (el && el.offsetWidth > 0 ? el.offsetWidth + ULTRA_PILL_GAP_PX : 0);
    }, 0);

    const rightPillsW = right.reduce((sum, id) => {
      const el = els[id];
      return sum + (el && el.offsetWidth > 0 ? el.offsetWidth + ULTRA_PILL_GAP_PX : 0);
    }, 0);
    const rightTotalW = rightPillsW + expandW;

    let extraLeft = 0;
    let extraRight = 0;
    let totalW = ULTRA_EDGE_PAD_PX * 2 + leftTotalW + rightTotalW;

    if (hasCenter) {
      const sideMax = Math.max(leftTotalW, rightTotalW);
      extraLeft = sideMax - leftTotalW;
      extraRight = sideMax - rightTotalW;
      totalW = ULTRA_EDGE_PAD_PX * 2 + sideMax * 2 + centerW;
    }

    const roundedTotal = Math.ceil(totalW);
    if (roundedTotal > 0) {
      setUltraLayout((prev) => {
        const sameLeft =
          prev.left.length === left.length &&
          prev.left.every((v, i) => v === left[i]);
        const sameRight =
          prev.right.length === right.length &&
          prev.right.every((v, i) => v === right[i]);
        if (
          prev.hasCenter === hasCenter &&
          sameLeft &&
          sameRight &&
          Math.abs(prev.extraLeft - extraLeft) < 1 &&
          Math.abs(prev.extraRight - extraRight) < 1 &&
          Math.abs(prev.measuredWidth - roundedTotal) < 1
        ) {
          return prev;
        }
        return {
          hasCenter,
          left,
          right,
          extraLeft,
          extraRight,
          measuredWidth: roundedTotal,
        };
      });
      reportPillWidthRef.current(Math.max(74, Math.min(720, roundedTotal)));
    }
  }, []);

  const scheduleMeasure = useCallback(() => {
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      measureLayout();
    });
  }, [measureLayout]);

  const getSlotRef = useCallback(
    (id: UltraSlotId): UltraSlotRefFn => {
      let cb = slotCallbacksRef.current[id];
      if (!cb) {
        cb = (el: HTMLElement | null) => {
          const prev = slotElsRef.current[id] ?? null;
          if (prev === el) return;
          if (prev) {
            slotResizeObserverRef.current?.unobserve(prev);
          }
          slotElsRef.current[id] = el;
          if (el) {
            slotResizeObserverRef.current?.observe(el);
          }
          scheduleMeasure();
        };
        slotCallbacksRef.current[id] = cb;
      }
      return cb;
    },
    [scheduleMeasure]
  );

  const getSideSlotStyle = (id: UltraSidePillId): React.CSSProperties => {
    if (!ultraLayout.hasCenter) {
      return { order: 10 + ULTRA_SIDE_ORDER.indexOf(id) };
    }
    const leftIdx = ultraLayout.left.indexOf(id);
    if (leftIdx !== -1) {
      return { order: 10 + leftIdx };
    }
    const rightIdx = ultraLayout.right.indexOf(id);
    if (rightIdx !== -1) {
      return { order: 60 + rightIdx };
    }
    return { order: getDefaultUltraSideOrder(id) };
  };

  useEffect(() => {
    const ro = new ResizeObserver(() => {
      scheduleMeasure();
    });
    slotResizeObserverRef.current = ro;
    for (const el of Object.values(slotElsRef.current)) {
      if (el) ro.observe(el);
    }
    measureLayout();
    return () => {
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = null;
      }
      ro.disconnect();
      slotResizeObserverRef.current = null;
    };
  }, [measureLayout, scheduleMeasure]);

  const applyUltraDomGeom = useCallback(
    (g: {
      svgW: number;
      pillW: number;
      pillH: number;
      ear: number;
      bot: number;
      fillD: string;
      strokeD: string;
    }) => {
      const wStr = String(g.svgW);
      const hStr = String(g.pillH);
      if (ultraSvgRef.current) {
        ultraSvgRef.current.setAttribute("width", wStr);
        ultraSvgRef.current.setAttribute("height", hStr);
        ultraSvgRef.current.setAttribute("viewBox", `0 0 ${g.svgW} ${g.pillH}`);
      }
      if (ultraTopGuardRectRef.current) {
        ultraTopGuardRectRef.current.setAttribute("width", String(g.svgW + 64));
        ultraTopGuardRectRef.current.setAttribute("height", String(g.pillH + 40));
      }
      if (ultraGooRectRef.current) {
        ultraGooRectRef.current.setAttribute("x", String(g.ear + 1));
        ultraGooRectRef.current.setAttribute("width", String(Math.max(20, g.pillW - 2)));
        ultraGooRectRef.current.setAttribute("height", String(Math.max(24, g.pillH + 18)));
        ultraGooRectRef.current.setAttribute("rx", String(g.bot));
      }
      ultraClipPathRef.current?.setAttribute("d", g.fillD);
      ultraFillPathRef.current?.setAttribute("d", g.fillD);
      ultraOuterStrokeRef.current?.setAttribute("d", g.strokeD);
      ultraStrokePathRef.current?.setAttribute("d", g.strokeD);
      ultraRimPathRef.current?.setAttribute("d", g.strokeD);
      if (ultraSheenRectRef.current) {
        ultraSheenRectRef.current.setAttribute("width", wStr);
        ultraSheenRectRef.current.setAttribute("height", hStr);
      }
      if (ultraMeniscusRectRef.current) {
        ultraMeniscusRectRef.current.setAttribute("width", wStr);
        ultraMeniscusRectRef.current.setAttribute("height", hStr);
      }
      if (ultraBounceRectRef.current) {
        ultraBounceRectRef.current.setAttribute("width", wStr);
        ultraBounceRectRef.current.setAttribute("height", hStr);
      }
      if (ultraNoiseRectRef.current) {
        ultraNoiseRectRef.current.setAttribute("width", wStr);
        ultraNoiseRectRef.current.setAttribute("height", hStr);
      }
    },
    []
  );

  syncPillFrameRef.current = (forceCommit = false): boolean => {
    const el = pillRef.current;
    if (!el) return true;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    const roundedW = Math.round(rect.width * 2) / 2;
    const roundedH = Math.round(rect.height * 2) / 2;
    const safeLivePW = Math.max(74, roundedW);
    const safeLivePH = Math.max(ULTRA_COMPACT_HEIGHT, roundedH);
    const curEar = interpolateNotchWingWidth(safeLivePH);
    const curFoot = interpolateNotchFootInset(safeLivePH);
    const geomNow = buildNotchSCurveGeometry(
      safeLivePW,
      safeLivePH,
      curEar,
      BOTTOM_RADIUS,
      curFoot
    );
    const liveData = {
      svgW: geomNow.svgW,
      pillW: safeLivePW,
      pillH: safeLivePH,
      ear: curEar,
      bot: Math.max(8, geomNow.activeBottomRadius),
      fillD: geomNow.fillPath,
      strokeD: geomNow.strokePath,
    };
    lastUltraLiveRef.current = liveData;
    applyUltraDomGeom(liveData);

    const curBot = 0;
    const nextW = Math.round((roundedW + curEar * 2) * 2) / 2;
    const nextX = Math.round((rect.left + rect.width / 2 - nextW / 2) * 2) / 2;
    const prev = lastBoundsRef.current;
    if (
      Math.abs(prev.x - nextX) >= 0.5 ||
      Math.abs(prev.width - nextW) >= 0.5 ||
      Math.abs(prev.height - roundedH) >= 0.5
    ) {
      lastBoundsRef.current = { x: nextX, width: nextW, height: roundedH };
      invoke("update_interactive_bounds", {
        rect: {
          x: nextX,
          y: 0,
          width: nextW,
          height: roundedH,
        },
      }).catch(() => {});
    }

    const prevA = lastUltraBackdropRef.current;
    if (
      prevA.visible !== ultraAcrylicVisible ||
      (ultraAcrylicVisible &&
        (Math.abs(prevA.x - nextX) >= 0.5 ||
          Math.abs(prevA.width - nextW) >= 0.5 ||
          Math.abs(prevA.height - roundedH) >= 0.5 ||
          Math.abs(prevA.ear - curEar) >= 0.25 ||
          Math.abs(prevA.bot - curBot) >= 0.25 ||
          Math.abs(prevA.opacity - currentFillOpacity) >= 0.01))
    ) {
      lastUltraBackdropRef.current = {
        x: nextX,
        width: nextW,
        height: roundedH,
        ear: curEar,
        bot: curBot,
        opacity: currentFillOpacity,
        visible: ultraAcrylicVisible,
      };
      invoke("update_notch_backdrop_geometry", {
        geom: {
          x: nextX,
          y: 0,
          width: nextW,
          height: roundedH,
          earRadius: curEar,
          bottomRadius: curBot,
          opacity: currentFillOpacity,
          visible: ultraAcrylicVisible,
        },
      }).catch(() => {});
    }

    const settled =
      Math.abs(rect.width - targetPillW) < 0.5 &&
      Math.abs(rect.height - targetPillH) < 0.35;
    isPillAnimatingRef.current = !settled;

    if (settled || forceCommit) {
      setLiveW((prevW) => (Math.abs(prevW - roundedW) > 0.4 ? roundedW : prevW));
      setLiveH((prevH) => (Math.abs(prevH - roundedH) > 0.25 ? roundedH : prevH));
    }

    return settled;
  };

  useLayoutEffect(() => {
    if (!isPillAnimatingRef.current || !lastUltraLiveRef.current) return;
    applyUltraDomGeom(lastUltraLiveRef.current);
  });

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let framesAtTarget = 0;
    isPillAnimatingRef.current = true;

    const syncBounds = () => {
      if (cancelled) return;
<<<<<<< HEAD
      const settled = syncPillFrameRef.current?.(false) ?? false;
      if (settled) {
        framesAtTarget += 1;
      } else {
        framesAtTarget = 0;
=======
      if (pillRef.current) {
        const rect = pillRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const roundedW = Math.round(rect.width * 2) / 2;
          const roundedH = Math.round(rect.height * 2) / 2;
          setLiveW((prev) => (Math.abs(prev - roundedW) > 0.4 ? roundedW : prev));
          setLiveH((prev) => (Math.abs(prev - roundedH) > 0.25 ? roundedH : prev));

          const curEar = interpolateNotchWingWidth(roundedH);
          const curBot = 0;
          const nextX = Math.round((rect.left - curEar) * 2) / 2;
          const nextW = Math.round((roundedW + curEar * 2) * 2) / 2;
          const prev = lastBoundsRef.current;
          if (
            Math.abs(prev.x - nextX) >= 0.5 ||
            Math.abs(prev.width - nextW) >= 0.5 ||
            Math.abs(prev.height - roundedH) >= 0.5
          ) {
            lastBoundsRef.current = { x: nextX, width: nextW, height: roundedH };
            invoke("update_interactive_bounds", {
              rect: {
                x: nextX,
                y: 0,
                width: nextW,
                height: roundedH,
              },
            }).catch(() => {});
          }

          const prevA = lastUltraBackdropRef.current;
          if (
            prevA.visible !== ultraAcrylicVisible ||
            (ultraAcrylicVisible &&
              (Math.abs(prevA.x - nextX) >= 0.5 ||
                Math.abs(prevA.width - nextW) >= 0.5 ||
                Math.abs(prevA.height - roundedH) >= 0.5 ||
                Math.abs(prevA.ear - curEar) >= 0.25 ||
                Math.abs(prevA.bot - curBot) >= 0.25 ||
                Math.abs(prevA.opacity - currentFillOpacity) >= 0.01))
          ) {
            lastUltraBackdropRef.current = {
              x: nextX,
              width: nextW,
              height: roundedH,
              ear: curEar,
              bot: curBot,
              opacity: currentFillOpacity,
              visible: ultraAcrylicVisible,
            };
            invoke("update_notch_backdrop_geometry", {
              geom: {
                x: nextX,
                y: 0,
                width: nextW,
                height: roundedH,
                earRadius: curEar,
                bottomRadius: curBot,
                opacity: currentFillOpacity,
                visible: ultraAcrylicVisible,
              },
            }).catch(() => {});
          }

          if (
            Math.abs(rect.width - targetPillW) < 0.5 &&
            Math.abs(rect.height - targetPillH) < 0.35
          ) {
            framesAtTarget += 1;
          } else {
            framesAtTarget = 0;
          }
        }
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
      }

      if (framesAtTarget < 6) {
        rafId = window.requestAnimationFrame(syncBounds);
      } else {
        isPillAnimatingRef.current = false;
        syncPillFrameRef.current?.(true);
      }
    };

    const handleResize = () => {
      framesAtTarget = 0;
      isPillAnimatingRef.current = true;
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(syncBounds);
    };

    rafId = window.requestAnimationFrame(syncBounds);
    window.addEventListener("resize", handleResize);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
    };
  }, [targetPillW, targetPillH, ultraAcrylicVisible, currentFillOpacity, appearancePrefs.barZoom]);

  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    effectiveTheme,
    appearancePrefs.barOpacity
  );
  const ultraShadowFilter = resolveBarShadowFilter(
    appearancePrefs.barShadowIntensity,
    appearancePrefs.barShadowBlur,
    surfaceVisuals.fillOpacity,
    "ultra"
  );
  const barTransparencyPct = opacityToTransparencyPercent(
    appearancePrefs.barOpacity
  );
  const isMidTransparency = barTransparencyPct >= 20 && barTransparencyPct < 50;
  const isHighTransparency = barTransparencyPct >= 50;
  const ultraIconVis = useMemo(
    () =>
      resolveIconVisibility(
        appearancePrefs.barOpacity,
        surfaceVisuals.isDarkSurface,
        appearancePrefs.adaptiveIconVisibility ?? true
      ),
    [
      appearancePrefs.barOpacity,
      surfaceVisuals.isDarkSurface,
      appearancePrefs.adaptiveIconVisibility,
    ]
  );
  const ultraIconVisStyle = useMemo(
    () =>
      ({
        paddingLeft: `${ULTRA_EDGE_PAD_PX + ultraLayout.extraLeft}px`,
        paddingRight: `${ULTRA_EDGE_PAD_PX + ultraLayout.extraRight}px`,
        "--wdi-bar-icon-stroke": String(ultraIconVis.strokeWidth),
        "--wdi-bar-icon-stroke-bold": String(ultraIconVis.strokeWidthBold),
        "--wdi-bar-icon-stroke-heavy": String(ultraIconVis.strokeWidthHeavy),
        "--wdi-bar-icon-fill-opacity": String(ultraIconVis.duotoneFillOpacity ?? 0.18),
        "--wdi-bar-icon-filter": ultraIconVis.dropShadow ?? "none",
        "--wdi-bar-chip-bg": ultraIconVis.chipBg ?? "transparent",
        "--wdi-bar-chip-border": ultraIconVis.chipBorder ?? "transparent",
      }) as React.CSSProperties,
    [ultraIconVis, ultraLayout.extraLeft, ultraLayout.extraRight]
  );

  return (
    <div className="relative flex h-screen w-screen items-start justify-center pt-0 m-0">
      <motion.div
        ref={pillRef}
        initial={
          morphFromBar && appearancePrefs.animationsEnabled
            ? { width: startW, height: ULTRA_COMPACT_HEIGHT }
            : false
        }
        animate={{
          width: targetPillW,
          height: targetPillH,
        }}
        transition={
          !appearancePrefs.animationsEnabled
            ? { duration: 0 }
            : isExiting
            ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
            : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }
        }
        onUpdate={() => {
          syncPillFrameRef.current?.(false);
        }}
        onClick={() => beginSmoothExpandToNormal()}
        onPointerMove={(e) => {
          if (!(appearancePrefs.glassEffects ?? true)) return;
          const el = pillRef.current;
          const circle = ultraSpotRef.current;
          if (!el || !circle) return;
          const rect = el.getBoundingClientRect();
          const cx = (e.clientX - rect.left + ear).toFixed(1);
          const cy = (e.clientY - rect.top).toFixed(1);
          circle.setAttribute("cx", cx);
          circle.setAttribute("cy", cy);
          circle.setAttribute("opacity", "0.42");
          if (ultraRimGradRef.current && ultraRimPathRef.current) {
            ultraRimGradRef.current.setAttribute("cx", cx);
            ultraRimGradRef.current.setAttribute("cy", cy);
            ultraRimPathRef.current.setAttribute("opacity", "0.35");
          }
        }}
        onPointerLeave={() => {
          ultraSpotRef.current?.setAttribute("opacity", "0");
          ultraRimPathRef.current?.setAttribute("opacity", "0");
        }}
        onWheel={(e) => {
          if (!(barBehaviorPrefs.wheelToggleUltraCompact ?? true)) return;
          if (isExitingRef.current) return;
          const dy = normalizeWheelDeltaY(e);
          if (dy <= 0) {
            if (wheelAccumRef.current > 0) {
              resetWheelStretch(true);
            }
            return;
          }
          e.stopPropagation();
          wheelAccumRef.current = Math.max(0, wheelAccumRef.current + dy);
          const progress = Math.min(1, wheelAccumRef.current / ULTRA_WHEEL_THRESHOLD);

          if (progress >= 1) {
            if (onNotifyWheelToggleAttempt()) {
              beginSmoothExpandToNormal();
            } else {
              resetWheelStretch(true);
            }
            return;
          }

          if (appearancePrefs.animationsEnabled && pillRef.current) {
            wheelStretchActiveRef.current = true;
            const scaleX = 1 + progress * 0.06;
            const scaleY = 1 + progress * 0.14;
            const shiftY = progress * 1.2;
            pillRef.current.style.transition = "transform 70ms linear";
            pillRef.current.style.transform = `translateY(${shiftY.toFixed(2)}px) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
          }

          if (wheelResetTimerRef.current !== null) {
            window.clearTimeout(wheelResetTimerRef.current);
          }
          wheelResetTimerRef.current = window.setTimeout(() => {
            resetWheelStretch(true);
          }, 160);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          beginSmoothExpandToNormal();
        }}
        title="Modalità Ultra-compatta attiva · Clicca, tasto destro o scorri giù per riaprire la barra"
        style={
          {
            "--wdi-bar-fill-opacity": String(surfaceVisuals.fillOpacity),
            transformOrigin: "top center",
          } as React.CSSProperties
        }
        className={`group relative z-30 flex items-center justify-center overflow-visible cursor-pointer ${
          surfaceVisuals.isDarkSurface
            ? "dark wdi-surface-dark text-zinc-50"
            : "wdi-surface-light text-zinc-900"
        } ${isMidTransparency ? "wdi-surface-mid-transparency" : ""} ${
          isHighTransparency ? "wdi-surface-high-transparency" : ""
        } ${surfaceVisuals.isLiquidGlass ? "wdi-surface-liquid" : ""}`}
      >
        <svg
          ref={ultraSvgRef}
          width={svgW}
          height={pillH}
          viewBox={`0 0 ${svgW} ${pillH}`}
          style={{
            left: "50%",
            transform: "translateX(-50%)",
            top: 0,
            filter: ultraShadowFilter,
          }}
          className="pointer-events-none absolute -z-10 overflow-visible"
        >
          <defs>
            <clipPath id="wdi-ultra-clip">
              <path ref={ultraClipPathRef} d={fillD} />
            </clipPath>
            <linearGradient id="wdi-ultra-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="1" />
              <stop offset="100%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="wdi-ultra-stroke-fade" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={surfaceVisuals.strokeColor} stopOpacity="0.1" />
              <stop offset="48%" stopColor={surfaceVisuals.strokeColor} stopOpacity="0.58" />
              <stop offset="100%" stopColor={surfaceVisuals.strokeColor} stopOpacity="1" />
            </linearGradient>
            <radialGradient id="wdi-ultra-cursor-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="1" />
              <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            </radialGradient>
            <filter id="wdi-ultra-liquid-goo" x="-30%" y="-40%" width="160%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                result="goo"
              />
            </filter>
            <clipPath id="wdi-ultra-top-guard">
              <rect ref={ultraTopGuardRectRef} x="-32" y="0" width={svgW + 64} height={pillH + 40} />
            </clipPath>
            <pattern
              id="wdi-ultra-noise"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <image href={WDI_NOISE_DATA_URI} width="48" height="48" />
            </pattern>
            {surfaceVisuals.isLiquidGlass && surfaceVisuals.liquidRimColors && (
              <>
                <linearGradient
                  id="wdi-ultra-liquid-stroke"
                  x1="0%"
                  y1="0%"
                  x2="0%"
                  y2="100%"
                >
                  <stop
                    offset="0%"
                    stopColor={surfaceVisuals.liquidRimColors.start}
                    stopOpacity={surfaceVisuals.isDarkSurface ? "0.06" : "0.14"}
                  />
                  <stop
                    offset="48%"
                    stopColor={surfaceVisuals.liquidRimColors.mid}
                    stopOpacity={surfaceVisuals.isDarkSurface ? "0.42" : "0.56"}
                  />
                  <stop
                    offset="100%"
                    stopColor={surfaceVisuals.liquidRimColors.end}
                    stopOpacity={surfaceVisuals.isDarkSurface ? "0.86" : "0.96"}
                  />
                </linearGradient>
                <radialGradient
                  ref={ultraRimGradRef}
                  id="wdi-ultra-liquid-edge-spot"
                  gradientUnits="userSpaceOnUse"
                  cx={svgW / 2}
                  cy={pillH / 2}
                  r="76"
                >
                  <stop offset="0%" stopColor={surfaceVisuals.liquidRimColors.highlight} stopOpacity="1" />
                  <stop offset="52%" stopColor={surfaceVisuals.liquidRimColors.mid} stopOpacity="0.45" />
                  <stop offset="100%" stopColor={surfaceVisuals.liquidRimColors.end} stopOpacity="0" />
                </radialGradient>
                <linearGradient id="wdi-ultra-liquid-meniscus" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0.65" />
                  <stop offset="22%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0.28" />
                  <stop offset="56%" stopColor={surfaceVisuals.liquidMeniscusColor ?? surfaceVisuals.topSheenColor} stopOpacity="0" />
                </linearGradient>
                <linearGradient id="wdi-ultra-liquid-bounce" x1="0%" y1="100%" x2="0%" y2="0%">
                  <stop offset="0%" stopColor={surfaceVisuals.liquidInnerGlowColor ?? surfaceVisuals.spotlightColor} stopOpacity="0.9" />
                  <stop offset="52%" stopColor={surfaceVisuals.liquidInnerGlowColor ?? surfaceVisuals.spotlightColor} stopOpacity="0" />
                </linearGradient>
              </>
            )}
          </defs>
          {(appearancePrefs.liquidMorph ?? true) &&
            appearancePrefs.animationsEnabled &&
            (isExiting || isEnteringFromBar) &&
            surfaceVisuals.fillOpacity > 0.08 && (
              <g clipPath="url(#wdi-ultra-top-guard)">
                <g filter="url(#wdi-ultra-liquid-goo)">
                  <rect
                    ref={ultraGooRectRef}
                    x={ear + 1}
                    y={-22}
                    width={Math.max(20, pillW - 2)}
                    height={Math.max(24, pillH + 18)}
                    rx={bot}
                    fill={surfaceVisuals.fillColor}
                    fillOpacity={surfaceVisuals.fillOpacity}
                  />
                  <motion.ellipse
                    cx={svgW / 2}
                    initial={
                      isExiting
                        ? { cy: pillH - 4, rx: 14, ry: 4, opacity: 0.9 }
                        : { cy: pillH + 5, rx: 18, ry: 5, opacity: 0.7 }
                    }
                    animate={
                      isExiting
                        ? { cy: pillH + 9, rx: 22, ry: 7, opacity: 0 }
                        : { cy: pillH - 4, rx: 10, ry: 3, opacity: 0 }
                    }
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    fill={surfaceVisuals.fillColor}
                    fillOpacity={surfaceVisuals.fillOpacity}
                  />
                </g>
              </g>
            )}
          <path
            ref={ultraFillPathRef}
            d={fillD}
            fill={surfaceVisuals.fillColor}
            fillOpacity={surfaceVisuals.fillOpacity}
          />
          {(appearancePrefs.glassEffects ?? true) && surfaceVisuals.fillOpacity > 0.04 && (
            <g clipPath="url(#wdi-ultra-clip)">
              <rect
<<<<<<< HEAD
                ref={ultraSheenRectRef}
=======
>>>>>>> 312b722519911670505d99fa3a36ab593f438811
                x="0"
                y="0"
                width={svgW}
                height={pillH}
                fill="url(#wdi-ultra-sheen)"
                opacity={surfaceVisuals.fillOpacity}
              />
              {surfaceVisuals.isLiquidGlass && (
                <>
                  <rect
                    ref={ultraMeniscusRectRef}
                    x="0"
                    y="0"
                    width={svgW}
                    height={pillH}
                    fill="url(#wdi-ultra-liquid-meniscus)"
                    opacity={surfaceVisuals.fillOpacity}
                  />
                  <rect
                    ref={ultraBounceRectRef}
                    x="0"
                    y="0"
                    width={svgW}
                    height={pillH}
                    fill="url(#wdi-ultra-liquid-bounce)"
                    opacity={surfaceVisuals.fillOpacity}
                  />
                </>
              )}
              <rect
                ref={ultraNoiseRectRef}
                x="0"
                y="0"
                width={svgW}
                height={pillH}
                fill="url(#wdi-ultra-noise)"
                opacity={surfaceVisuals.noiseOpacity}
              />
              <circle
                ref={ultraSpotRef}
                cx={svgW / 2}
                cy={pillH / 2}
                r={surfaceVisuals.isLiquidGlass ? "84" : "72"}
                fill="url(#wdi-ultra-cursor-glow)"
                opacity="0"
                style={{ transition: "opacity 200ms ease" }}
              />
            </g>
          )}
          {surfaceVisuals.isLiquidGlass && surfaceVisuals.liquidOuterRimColor && (
            <path
              ref={ultraOuterStrokeRef}
              d={strokeD}
              fill="none"
              strokeWidth="1.5"
              stroke="url(#wdi-ultra-liquid-stroke)"
              strokeOpacity={surfaceVisuals.strokeOpacity * (surfaceVisuals.isDarkSurface ? 0.14 : 0.2)}
              strokeLinecap="round"
            />
          )}
          <path
            ref={ultraStrokePathRef}
            d={strokeD}
            fill="none"
            strokeWidth={surfaceVisuals.isLiquidGlass ? "1" : "0.95"}
            stroke={
              surfaceVisuals.isLiquidGlass
                ? "url(#wdi-ultra-liquid-stroke)"
                : "url(#wdi-ultra-stroke-fade)"
            }
            strokeOpacity={surfaceVisuals.isDarkSurface ? surfaceVisuals.strokeOpacity * 0.78 : surfaceVisuals.strokeOpacity}
            strokeLinecap="round"
          />
          {surfaceVisuals.isLiquidGlass && (appearancePrefs.glassEffects ?? true) && (
            <path
              ref={ultraRimPathRef}
              d={strokeD}
              fill="none"
              strokeWidth="1"
              stroke="url(#wdi-ultra-liquid-edge-spot)"
              strokeLinecap="round"
              opacity="0"
              style={{ transition: "opacity 200ms ease" }}
            />
          )}
        </svg>

        <div className="flex h-full w-full items-center justify-center overflow-hidden">
          <motion.div
            ref={contentRef}
            initial={
              morphFromBar && appearancePrefs.animationsEnabled
                ? { opacity: 0, scale: 0.9, y: -2, filter: "blur(1.5px)" }
                : false
            }
            animate={
              isExiting
                ? { opacity: 0, scale: 0.9, y: 2, filter: "blur(1.5px)" }
                : {
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    filter: "blur(0px)",
                    transitionEnd: { filter: "none", transform: "none" },
                  }
            }
            transition={
              !appearancePrefs.animationsEnabled
                ? { duration: 0 }
                : isExiting
                ? { duration: 0.13, ease: [0.4, 0, 1, 1] }
                : { duration: 0.22, delay: morphFromBar ? 0.04 : 0, ease: [0.22, 1, 0.36, 1] }
            }
            style={ultraIconVisStyle}
            className={`wdi-bar-icons flex h-full shrink-0 items-center justify-center gap-0 whitespace-nowrap ${
              ultraIconVis.duotoneFillOpacity !== undefined ? "wdi-duotone-boosted" : ""
            }`}
          >
            {compactPrefs.enabled && compactPrefs.showPrivacyLeds && (
              <UltraPrivacyPill
                slotRef={getSlotRef("privacy")}
                slotStyle={{ order: 50 }}
                onWakeToMeetings={() => beginSmoothExpandToNormal("meetings")}
              />
            )}
            {compactPrefs.enabled && compactPrefs.showMedia && (
              <UltraMediaPill
                radioName={radioName}
                radioPlaying={radioPlaying}
                slotRef={getSlotRef("media")}
                slotStyle={getSideSlotStyle("media")}
                onWakeToMedia={() => beginSmoothExpandToNormal("media")}
              />
            )}
            {compactPrefs.enabled && compactPrefs.showPomodoro && (
              <UltraPomodoroPill
                pomodoro={pomodoro}
                slotRef={getSlotRef("pomodoro")}
                slotStyle={getSideSlotStyle("pomodoro")}
                onWakeToPomodoro={() => beginSmoothExpandToNormal("notes")}
              />
            )}
            {compactPrefs.enabled && compactPrefs.showWeather && (
              <UltraWeatherPill
                weatherPrefs={weatherPrefs}
                weatherIconStyle={appearancePrefs.weatherIconStyle}
                slotRef={getSlotRef("weather")}
                slotStyle={getSideSlotStyle("weather")}
                onWakeToWeather={() => beginSmoothExpandToNormal("weather")}
              />
            )}
            {compactPrefs.enabled &&
              ((compactPrefs.showUnreadMail ?? true) ||
                Boolean(compactPrefs.showCalendarEvent)) && (
                <UltraGooglePills
                  showUnreadMail={compactPrefs.showUnreadMail ?? true}
                  showCalendarEvent={Boolean(compactPrefs.showCalendarEvent)}
                  mailSlotRef={getSlotRef("mail")}
                  mailSlotStyle={getSideSlotStyle("mail")}
                  calendarSlotRef={getSlotRef("calendar")}
                  calendarSlotStyle={getSideSlotStyle("calendar")}
                  onWakeToCalendar={() => beginSmoothExpandToNormal("calendar")}
                />
              )}
            {compactPrefs.enabled && Boolean(compactPrefs.showWhatsApp) && (
              <UltraWhatsAppPill
                slotRef={getSlotRef("whatsapp")}
                slotStyle={getSideSlotStyle("whatsapp")}
                onWakeToWhatsApp={() => beginSmoothExpandToNormal("whatsapp")}
              />
            )}
            {compactPrefs.enabled && Boolean(compactPrefs.showBattery) && (
              <UltraBatteryPill
                slotRef={getSlotRef("battery")}
                slotStyle={getSideSlotStyle("battery")}
                onWakeToBattery={() => beginSmoothExpandToNormal("sysmon", "battery")}
              />
            )}

            <div
              ref={getSlotRef("expand")}
              style={{ order: 99 }}
              className="wdi-icon-chip mx-[3px] flex h-4.5 shrink-0 items-center gap-1.5 rounded-full px-1.5"
            >
              <span className="wdi-icon-glyph flex items-center gap-1.5">
                <span className="wdi-group-hover-accent-bg h-1.5 w-1.5 rounded-full bg-zinc-500 transition-colors dark:bg-zinc-300" />
                <svg
                  className="wdi-group-hover-accent h-3.5 w-3.5 text-zinc-800 transition-transform duration-200 group-hover:scale-110 dark:text-zinc-100"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
                  />
                </svg>
              </span>
            </div>
          </motion.div>
        </div>
        {systemHud && !isExiting && (
          <SystemHudStrip
            hud={systemHud}
            variant="overlay"
            animationsEnabled={appearancePrefs.animationsEnabled}
          />
        )}
      </motion.div>
    </div>
  );
};
