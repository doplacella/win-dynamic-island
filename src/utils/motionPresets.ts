import type { Transition } from "motion/react";
import { MotionPreset } from "../types/plugins";

export interface MotionPresetMeta {
  id: MotionPreset;
  label: string;
  badge: string;
  description: string;
}

export const MOTION_PRESETS: MotionPresetMeta[] = [
  {
    id: "elastic",
    label: "Elastica",
    badge: "Spring",
    description: "Rimbalzo elastico naturale e bilanciato",
  },
  {
    id: "bouncy",
    label: "Molla vivace",
    badge: "Bouncy",
    description: "Effetto molla pronunciato ed espressivo",
  },
  {
    id: "smooth",
    label: "Fluida",
    badge: "Smooth",
    description: "Espansione morbida e smorzata senza rimbalzo",
  },
  {
    id: "snappy",
    label: "Rapida",
    badge: "Snappy",
    description: "Apertura scattante ad alta reattività",
  },
  {
    id: "gentle",
    label: "Morbida",
    badge: "Ease",
    description: "Transizione graduale con decelerazione dolce",
  },
];

export function getContainerTransition(
  enabled: boolean,
  preset: MotionPreset
): Transition {
  if (!enabled) {
    return { duration: 0 };
  }

  switch (preset) {
    case "elastic":
      return {
        type: "spring",
        stiffness: 420,
        damping: 25,
        mass: 0.85,
      };
    case "bouncy":
      return {
        type: "spring",
        stiffness: 380,
        damping: 17,
        mass: 0.9,
      };
    case "smooth":
      return {
        type: "spring",
        stiffness: 350,
        damping: 36,
        mass: 0.9,
      };
    case "snappy":
      return {
        type: "spring",
        stiffness: 640,
        damping: 44,
        mass: 0.6,
      };
    case "gentle":
      return {
        duration: 0.28,
        ease: [0.22, 1, 0.36, 1],
      };
  }
}

export function getContentMotionProps(enabled: boolean, preset: MotionPreset) {
  if (!enabled) {
    return {
      initial: { opacity: 1, y: 0, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0 } as Transition,
    };
  }

  if (preset === "bouncy" || preset === "elastic") {
    return {
      initial: { opacity: 0, y: -7, scale: 0.97 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: -4, scale: 0.98 },
      transition: {
        type: "spring",
        stiffness: preset === "bouncy" ? 430 : 460,
        damping: preset === "bouncy" ? 21 : 28,
      } as Transition,
    };
  }

  if (preset === "snappy") {
    return {
      initial: { opacity: 0, y: -4 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: -3 },
      transition: { duration: 0.11, ease: "easeOut" } as Transition,
    };
  }

  return {
    initial: { opacity: 0, y: -6 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -4 },
    transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } as Transition,
  };
}
