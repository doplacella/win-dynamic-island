import React, { useCallback, useEffect, useRef, useState } from "react";

const SVG_HEIGHT = 20;
const CENTER_Y = SVG_HEIGHT / 2;
const TRACK_PAD_X = 3;
const STROKE_WIDTH = 3;
const THUMB_GAP_HALF = 5;
const THUMB_WIDTH_IDLE = 3.5;
const THUMB_WIDTH_ACTIVE = 4.5;
const THUMB_HEIGHT_IDLE = 14;
const THUMB_HEIGHT_ACTIVE = 17;
const END_DOT_RADIUS = 1.75;
const SAMPLE_STEP_PX = 2;
const WAVE_AMPLITUDE_DET = 2.6;
const WAVE_AMPLITUDE_LIVE = 2.4;
const WAVELENGTH_DET_PX = 26;
const WAVELENGTH_LIVE_PX = 30;
const PHASE_SPEED_DET = 3.2;
const PHASE_SPEED_LIVE = 2.6;
const AMP_EASE_RATE = 10;
const MAX_FRAME_DT_SEC = 0.05;
const AMP_EPSILON = 0.03;

function clampUnitRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function buildSineWavePath(
  startX: number,
  endX: number,
  centerY: number,
  amplitude: number,
  wavelengthPx: number,
  phaseRad: number
): string {
  const span = endX - startX;
  if (span <= 0.4) return "";
  if (amplitude <= AMP_EPSILON) {
    return `M${startX.toFixed(1)} ${centerY.toFixed(1)}L${endX.toFixed(1)} ${centerY.toFixed(1)}`;
  }
  const cmds: string[] = [];
  let x = startX;
  let first = true;
  while (x < endX) {
    const y = centerY + amplitude * Math.sin((x / wavelengthPx) * Math.PI * 2 - phaseRad);
    cmds.push(`${first ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
    first = false;
    x += SAMPLE_STEP_PX;
  }
  const endY =
    centerY + amplitude * Math.sin((endX / wavelengthPx) * Math.PI * 2 - phaseRad);
  cmds.push(`L${endX.toFixed(1)} ${endY.toFixed(1)}`);
  return cmds.join("");
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    onChange();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

export interface WavyProgressBarProps {
  progressPct: number;
  isPlaying: boolean;
  isBuffering?: boolean;
  isIndeterminate?: boolean;
  interactive?: boolean;
  accentColor: string;
  animationsEnabled?: boolean;
  ariaLabel?: string;
  ariaValueMin?: number;
  ariaValueMax?: number;
  ariaValueNow?: number;
  title?: string;
  onSeekRatio?: (ratio: number) => void;
  onScrubRatioChange?: (ratio: number | null) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
}

export const WavyProgressBar: React.FC<WavyProgressBarProps> = ({
  progressPct,
  isPlaying,
  isBuffering = false,
  isIndeterminate = false,
  interactive = false,
  accentColor,
  animationsEnabled = true,
  ariaLabel,
  ariaValueMin,
  ariaValueMax,
  ariaValueNow,
  title,
  onSeekRatio,
  onScrubRatioChange,
  onKeyDown,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);
  const phaseRef = useRef<number>(0);
  const ampRef = useRef<number>(0);

  const [width, setWidth] = useState<number>(0);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const dragRatioRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const canInteract = Boolean(interactive && !isIndeterminate && onSeekRatio);
  const clampedProgressRatio = clampUnitRatio(progressPct / 100);
  const effectiveRatio = dragRatio !== null && canInteract ? dragRatio : clampedProgressRatio;
  const motionAllowed = animationsEnabled && !prefersReducedMotion;
  const wantWave = isPlaying && motionAllowed;

  useEffect(() => {
    if (!canInteract && dragRatioRef.current !== null) {
      dragRatioRef.current = null;
      activePointerIdRef.current = null;
      setDragRatio(null);
      onScrubRatioChange?.(null);
    }
  }, [canInteract, onScrubRatioChange]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(0, Math.round(el.getBoundingClientRect().width));
      setWidth((prev) => (prev === next ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const usableW = Math.max(1, width - TRACK_PAD_X * 2);
  const thumbX = TRACK_PAD_X + effectiveRatio * usableW;
  const activeStartX = isIndeterminate ? 2 : TRACK_PAD_X;
  const activeEndX = isIndeterminate
    ? Math.max(2, width - 2)
    : canInteract
    ? Math.max(TRACK_PAD_X, thumbX - THUMB_GAP_HALF)
    : thumbX;
  const inactiveStartX = canInteract ? thumbX + THUMB_GAP_HALF : thumbX;
  const inactiveEndX = Math.max(TRACK_PAD_X, width - TRACK_PAD_X);

  const waveGeometryRef = useRef({
    width,
    activeStartX,
    activeEndX,
    isIndeterminate,
    wantWave,
    motionAllowed,
  });
  waveGeometryRef.current = {
    width,
    activeStartX,
    activeEndX,
    isIndeterminate,
    wantWave,
    motionAllowed,
  };

  const paintPath = useCallback((amp: number, phase: number) => {
    const pathEl = pathRef.current;
    const geom = waveGeometryRef.current;
    if (!pathEl || geom.width <= 0) return;
    const d = buildSineWavePath(
      geom.activeStartX,
      geom.activeEndX,
      CENTER_Y,
      amp,
      geom.isIndeterminate ? WAVELENGTH_LIVE_PX : WAVELENGTH_DET_PX,
      phase
    );
    pathEl.setAttribute("d", d);
  }, []);

  // Sincronizza immediatamente il tracciato quando cambiano progresso, larghezza o drag
  useEffect(() => {
    if (!motionAllowed && ampRef.current !== 0) {
      ampRef.current = 0;
    }
    paintPath(ampRef.current, phaseRef.current);
  }, [width, activeStartX, activeEndX, isIndeterminate, motionAllowed, paintPath]);

  // Loop rAF senza re-render React: si ferma completamente quando in pausa e appiattito
  useEffect(() => {
    if (width <= 0) return;
    const targetAmp = wantWave
      ? isIndeterminate
        ? WAVE_AMPLITUDE_LIVE
        : WAVE_AMPLITUDE_DET
      : 0;

    if (!motionAllowed) {
      ampRef.current = 0;
      paintPath(0, phaseRef.current);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    if (targetAmp === 0 && ampRef.current <= AMP_EPSILON) {
      ampRef.current = 0;
      paintPath(0, phaseRef.current);
      return;
    }

    lastTsRef.current = 0;
    const speed = isIndeterminate ? PHASE_SPEED_LIVE : PHASE_SPEED_DET;

    const tick = (nowTs: number) => {
      const prevTs = lastTsRef.current || nowTs;
      lastTsRef.current = nowTs;
      const dt = Math.min(MAX_FRAME_DT_SEC, Math.max(0, (nowTs - prevTs) / 1000));

      const nextAmp =
        ampRef.current + (targetAmp - ampRef.current) * Math.min(1, dt * AMP_EASE_RATE);
      ampRef.current = Math.abs(targetAmp - nextAmp) < AMP_EPSILON ? targetAmp : nextAmp;

      if (ampRef.current > AMP_EPSILON) {
        phaseRef.current = (phaseRef.current + dt * speed) % (Math.PI * 2);
      }

      paintPath(ampRef.current, phaseRef.current);

      if (targetAmp === 0 && ampRef.current === 0) {
        rafRef.current = null;
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [width, wantWave, isIndeterminate, motionAllowed, paintPath]);

  const computeRatioFromClientX = useCallback((clientX: number): number => {
    const el = containerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const innerW = Math.max(1, rect.width - TRACK_PAD_X * 2);
    return clampUnitRatio((clientX - rect.left - TRACK_PAD_X) / innerW);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Alcuni contesti sintetici non espongono capture pointer
    }
    activePointerIdRef.current = e.pointerId;
    const ratio = computeRatioFromClientX(e.clientX);
    dragRatioRef.current = ratio;
    setDragRatio(ratio);
    onScrubRatioChange?.(ratio);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !canInteract) return;
    const ratio = computeRatioFromClientX(e.clientX);
    dragRatioRef.current = ratio;
    setDragRatio(ratio);
    onScrubRatioChange?.(ratio);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignora release non valido
    }
    const finalRatio = dragRatioRef.current;
    dragRatioRef.current = null;
    setDragRatio(null);
    onScrubRatioChange?.(null);
    if (commit && finalRatio !== null && onSeekRatio) {
      onSeekRatio(finalRatio);
    }
  };

  const isDragging = dragRatio !== null;
  const thumbW = isDragging || isHovered ? THUMB_WIDTH_ACTIVE : THUMB_WIDTH_IDLE;
  const thumbH = isDragging || isHovered ? THUMB_HEIGHT_ACTIVE : THUMB_HEIGHT_IDLE;
  const showInactiveTrack = !isIndeterminate && inactiveEndX - inactiveStartX > 1;
  const showEndDot = !isIndeterminate && canInteract && inactiveEndX - inactiveStartX > 4;
  const activeOpacity = isIndeterminate
    ? isPlaying
      ? 0.95
      : isBuffering
      ? 0.85
      : 0.45
    : activeEndX - activeStartX > 0.5
    ? 1
    : 0;

  return (
    <div
      ref={containerRef}
      role={canInteract ? "slider" : undefined}
      tabIndex={canInteract ? 0 : undefined}
      aria-label={canInteract ? ariaLabel : undefined}
      aria-valuemin={canInteract ? ariaValueMin : undefined}
      aria-valuemax={canInteract ? ariaValueMax : undefined}
      aria-valuenow={canInteract ? ariaValueNow : undefined}
      title={title}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e, true)}
      onPointerCancel={(e) => finishDrag(e, false)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onKeyDown={onKeyDown}
      className={`relative flex h-5 w-full select-none items-center outline-none touch-none ${
        canInteract ? "cursor-pointer" : ""
      } ${isBuffering && isIndeterminate ? "animate-pulse" : ""}`}
    >
      {width > 0 && (
        <svg
          aria-hidden="true"
          width={width}
          height={SVG_HEIGHT}
          viewBox={`0 0 ${width} ${SVG_HEIGHT}`}
          className="h-5 w-full overflow-visible"
        >
          {/* Traccia inattiva lineare (destra) */}
          {showInactiveTrack && (
            <line
              x1={inactiveStartX}
              y1={CENTER_Y}
              x2={inactiveEndX}
              y2={CENTER_Y}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              className="stroke-black/14 dark:stroke-white/18"
            />
          )}

          {/* Indicatore di fine traccia (firma Material 3 Expressive) */}
          {showEndDot && (
            <circle
              cx={inactiveEndX}
              cy={CENTER_Y}
              r={END_DOT_RADIUS}
              style={{ fill: accentColor, opacity: 0.78 }}
            />
          )}

          {/* Segmento attivo sinusoidale (appiattito morbidamente in pausa) */}
          <path
            ref={pathRef}
            fill="none"
            strokeWidth={STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              stroke: accentColor,
              opacity: activeOpacity,
              transition: "stroke 200ms ease, opacity 180ms ease",
            }}
          />

          {/* Thumb verticale a pillola (Material 3 Expressive) */}
          {canInteract && (
            <rect
              x={thumbX - thumbW / 2}
              y={CENTER_Y - thumbH / 2}
              width={thumbW}
              height={thumbH}
              rx={thumbW / 2}
              style={{
                fill: accentColor,
                transition: isDragging
                  ? "fill 200ms ease"
                  : "width 140ms ease, height 140ms ease, y 140ms ease, fill 200ms ease",
              }}
              strokeWidth={0.75}
              className="stroke-white/85 dark:stroke-zinc-950/80"
            />
          )}
        </svg>
      )}
    </div>
  );
};
