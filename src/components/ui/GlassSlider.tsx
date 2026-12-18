import React, { useCallback, useRef, useState } from "react";

export interface GlassSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  accentColor?: string;
  size?: "xs" | "sm" | "md";
  formatValue?: (value: number) => string;
  showValueTooltip?: boolean;
  ariaLabel?: string;
  title?: string;
  className?: string;
}

function clampAndStep(raw: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const clamped = Math.min(max, Math.max(min, raw));
  const stepped = Math.round((clamped - min) / safeStep) * safeStep + min;
  const fixed = Math.min(max, Math.max(min, stepped));
  // Elimina errori floating point (es. 0.30000000000000004)
  return Number(fixed.toFixed(4));
}

export const GlassSlider: React.FC<GlassSliderProps> = ({
  min,
  max,
  step = 1,
  value,
  onChange,
  disabled = false,
  accentColor = "var(--wdi-accent)",
  size = "sm",
  formatValue,
  showValueTooltip = true,
  ariaLabel,
  title,
  className = "",
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);

  const safeSpan = Math.max(0.0001, max - min);
  const clampedValue = Math.min(max, Math.max(min, value));
  const percent = ((clampedValue - min) / safeSpan) * 100;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el || disabled) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const next = clampAndStep(min + ratio * (max - min), min, max, step);
      onChange(next);
    },
    [disabled, min, max, step, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Fallback senza pointer capture
    }
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromClientX(e.clientX);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignora se già rilasciato
    }
    setDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step;
    else if (e.key === "PageUp") delta = step * 5;
    else if (e.key === "PageDown") delta = -step * 5;
    else if (e.key === "Home") {
      e.preventDefault();
      onChange(min);
      return;
    } else if (e.key === "End") {
      e.preventDefault();
      onChange(max);
      return;
    }
    if (delta !== 0) {
      e.preventDefault();
      e.stopPropagation();
      onChange(clampAndStep(clampedValue + delta, min, max, step));
    }
  };

  const trackHeightClass =
    size === "xs" ? "h-[4px]" : size === "md" ? "h-[7px]" : "h-[5.5px]";
  const thumbSizeClass =
    size === "xs"
      ? "h-2.5 w-2.5"
      : size === "md"
      ? "h-4 w-4"
      : "h-3.5 w-3.5";
  const hitPaddingClass = size === "xs" ? "py-1.5" : "py-2";

  const showBubble = showValueTooltip && !disabled && (dragging || hovered);
  const bubbleText = formatValue ? formatValue(clampedValue) : String(clampedValue);

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={clampedValue}
      aria-disabled={disabled}
      title={title}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onKeyDown={handleKeyDown}
      className={`group/slider relative flex w-full touch-none select-none items-center outline-none focus-visible:ring-2 focus-visible:ring-sky-500/45 focus-visible:rounded-full ${hitPaddingClass} ${
        disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
      } ${className}`}
    >
      {/* Track di sfondo con leggero incavo interno */}
      <div
        className={`relative w-full overflow-hidden rounded-full bg-black/[0.12] shadow-[inset_0_1px_1px_rgba(0,0,0,0.12)] dark:bg-white/[0.14] ${trackHeightClass}`}
      >
        {/* Barra riempimento */}
        <div
          style={{
            width: `${percent}%`,
            backgroundColor: accentColor,
            boxShadow:
              dragging || hovered ? `0 0 10px ${accentColor}` : undefined,
          }}
          className="absolute inset-y-0 left-0 rounded-full transition-[box-shadow] duration-150"
        />
      </div>

      {/* Cursore circolare stile vetro satinato */}
      <div
        style={{
          left: `${percent}%`,
          borderColor: accentColor,
          boxShadow: dragging
            ? `0 0 0 4px color-mix(in srgb, ${accentColor} 28%, transparent), 0 2px 6px rgba(0,0,0,0.28)`
            : hovered
            ? `0 0 0 3px color-mix(in srgb, ${accentColor} 18%, transparent), 0 1px 4px rgba(0,0,0,0.24)`
            : "0 1px 3px rgba(0,0,0,0.26)",
        }}
        className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] bg-white transition-transform duration-150 ${thumbSizeClass} ${
          dragging ? "scale-125" : hovered ? "scale-110" : "scale-100"
        }`}
      />

      {/* Tooltip flottante valore live */}
      {showBubble && (
        <div
          style={{ left: `${Math.min(94, Math.max(6, percent))}%` }}
          className="pointer-events-none absolute -top-5 -translate-x-1/2 rounded-md bg-zinc-900/92 px-1.5 py-0.5 text-[8.5px] font-bold tabular-nums text-white shadow-md ring-1 ring-white/15 dark:bg-zinc-100/95 dark:text-zinc-950 whitespace-nowrap"
        >
          {bubbleText}
        </div>
      )}
    </div>
  );
};
