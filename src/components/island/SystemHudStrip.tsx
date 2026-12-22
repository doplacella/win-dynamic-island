import React from "react";
import { motion } from "motion/react";

export type SystemHudKind =
  | "volume"
  | "mute"
  | "brightness"
  | "capslock"
  | "audioDevice"
  | "power"
  | "btBattery"
  | "ocr"
  | "lanShare";

export interface SystemHudEvent {
  id: number;
  kind: SystemHudKind;
  label: string;
  valuePercent?: number;
  active?: boolean;
}

const HudGlyph: React.FC<{ hud: SystemHudEvent }> = ({ hud }) => {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (hud.kind) {
    case "mute":
      return (
        <svg className={`${cls} text-rose-500`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5 6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
        </svg>
      );
    case "volume":
      return (
        <svg className={`${cls} wdi-accent-icon`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5 6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
        </svg>
      );
    case "brightness":
      return (
        <svg className={`${cls} text-amber-500 dark:text-amber-400`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="4" />
          <path strokeLinecap="round" d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      );
    case "capslock":
      return (
        <svg
          className={`${cls} ${hud.active ? "wdi-accent-icon" : "opacity-65"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4 4 12h5v4h6v-4h5L12 4zM7 20h10" />
        </svg>
      );
    case "audioDevice":
      return (
        <svg className={`${cls} wdi-accent-icon`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 18v-6a9 9 0 0 1 18 0v6" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
        </svg>
      );
    case "lanShare":
      return (
        <svg className={`${cls} text-emerald-500`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <rect x="6" y="2" width="12" height="20" rx="2.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M9.5 8.5a3.5 3.5 0 0 1 5 0M11 11a1.5 1.5 0 0 1 2 0" />
        </svg>
      );
    case "ocr":
      return (
        <svg className={`${cls} ${hud.active ? "text-emerald-500" : "opacity-65"}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M7 9h10M7 12h10M7 15h6" />
        </svg>
      );
    case "btBattery":
      return (
        <svg className={`${cls} ${(hud.valuePercent ?? 100) <= 20 ? "text-rose-500" : "text-sky-500 dark:text-sky-400"}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="m6.5 6.5 11 11L12 22V2l5.5 4.5-11 11" />
        </svg>
      );
    case "power":
      return (
        <svg
          className={`${cls} ${hud.active ? "text-emerald-500" : "text-amber-500"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
        </svg>
      );
  }
};

export const SystemHudStrip: React.FC<{
  hud: SystemHudEvent;
  variant?: "notch" | "overlay";
  animationsEnabled: boolean;
  setExpandedInnerEl?: (el: HTMLDivElement | null) => void;
}> = ({ hud, variant = "overlay", animationsEnabled, setExpandedInnerEl }) => {
  const hasBar =
    typeof hud.valuePercent === "number" && Number.isFinite(hud.valuePercent);
  const clampedPct = hasBar
    ? Math.max(0, Math.min(100, Math.round(hud.valuePercent!)))
    : 0;

  const badgeText =
    hud.kind === "capslock"
      ? hud.active
        ? "ON"
        : "OFF"
      : hud.kind === "mute"
      ? "MUTO"
      : hasBar
      ? `${clampedPct}%`
      : null;

  const badgeClass =
    hud.kind === "mute"
      ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
      : hud.kind === "btBattery"
      ? (hud.valuePercent ?? 100) <= 20
        ? "bg-rose-500/20 text-rose-700 dark:text-rose-300 tabular-nums"
        : "bg-sky-500/20 text-sky-700 dark:text-sky-300 tabular-nums"
      : hud.kind === "power"
      ? hud.active
        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
        : "bg-amber-500/20 text-amber-800 dark:text-amber-300"
      : hud.kind === "capslock"
      ? hud.active
        ? "wdi-accent-chip"
        : "bg-black/8 opacity-75 dark:bg-white/10"
      : "tabular-nums opacity-85";

  const barFillClass =
    hud.kind === "brightness"
      ? "bg-amber-400"
      : hud.kind === "mute" || (hud.kind === "btBattery" && clampedPct <= 20)
      ? "bg-rose-500"
      : "wdi-accent-bg";

  if (variant === "overlay") {
    return (
      <motion.div
        key={hud.id}
        role="status"
        aria-live="polite"
        style={{ top: "calc(100% + 10px)" }}
        initial={animationsEnabled ? { opacity: 0, y: -4, scale: 0.96 } : false}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={
          animationsEnabled
            ? { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
            : { duration: 0 }
        }
        className="pointer-events-none absolute left-1/2 z-40 flex w-max max-w-72 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-black/10 bg-white/92 px-3 py-1 text-[10.5px] font-semibold text-zinc-900 shadow-lg backdrop-blur-md dark:border-white/15 dark:bg-zinc-900/92 dark:text-zinc-100"
      >
        <HudGlyph hud={hud} />
        <span className="min-w-0 truncate">{hud.label}</span>
        {hasBar && (
          <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-black/12 dark:bg-white/15">
            <div
              style={{ width: `${clampedPct}%` }}
              className={`h-full rounded-full transition-[width] duration-120 ${barFillClass}`}
            />
          </div>
        )}
        {badgeText && (
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.2 text-[9px] font-extrabold ${badgeClass}`}
          >
            {badgeText}
          </span>
        )}
      </motion.div>
    );
  }

  return (
    <motion.div
      ref={setExpandedInnerEl}
      key="wdi-system-hud"
      role="status"
      aria-live="polite"
      initial={animationsEnabled ? { opacity: 0, y: -4 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={
        animationsEnabled
          ? { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
          : { duration: 0 }
      }
      className="w-full px-4 pb-2.5 pt-0.5"
    >
      <div className="mb-2 h-px w-full bg-black/10 dark:bg-white/10" />
      <div className="mx-auto flex max-w-md items-center gap-2.5 text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
        <HudGlyph hud={hud} />
        <span className="max-w-44 shrink-0 truncate">{hud.label}</span>
        {hasBar ? (
          <div className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-black/12 dark:bg-white/15">
            <div
              style={{ width: `${clampedPct}%` }}
              className={`h-full rounded-full transition-[width] duration-120 ${barFillClass}`}
            />
          </div>
        ) : (
          <div className="flex-1" />
        )}
        {badgeText && (
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none ${badgeClass}`}
          >
            {badgeText}
          </span>
        )}
      </div>
    </motion.div>
  );
};
