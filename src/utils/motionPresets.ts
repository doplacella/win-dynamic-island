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
  {
    id: "crisp",
    label: "Netta",
    badge: "Crisp",
    description: "Precisa e controllata senza alcun rimbalzo",
  },
  {
    id: "silk",
    label: "Setosa",
    badge: "Silk",
    description: "Apertura ampia e fluida con lunga decelerazione",
  },
  {
    id: "pop",
    label: "Vivace",
    badge: "Pop",
    description: "Scatto rapido con leggero guizzo elastico finale",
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
    case "crisp":
      return {
        type: "spring",
        stiffness: 520,
        damping: 46,
        mass: 0.7,
      };
    case "silk":
      return {
        duration: 0.44,
        ease: [0.16, 1, 0.3, 1],
      };
    case "pop":
      return {
        type: "spring",
        stiffness: 560,
        damping: 20,
        mass: 0.72,
      };
  }
}

export function getContentMotionProps(enabled: boolean, preset: MotionPreset) {
  if (!enabled) {
    return {
      initial: { opacity: 1, y: 0 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0 },
      transition: { duration: 0 } as Transition,
    };
  }

  const syncedTransition = getContainerTransition(enabled, preset);

  return {
    initial: { opacity: 0, y: -10 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: -6,
      transition: { duration: 0.12, ease: "easeIn" } as Transition,
    },
    transition: syncedTransition,
  };
}

/**
 * Transizione leggera e senza rimbalzo dedicata al cambio tra pannelli aperti
 * (evita il salto verticale del testo quando la cornice sta ancora cambiando altezza).
 */
export function getPanelSwitchMotionProps(enabled: boolean) {
  if (!enabled) {
    return {
      initial: { opacity: 1, y: 0, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0 } as Transition,
    };
  }

  return {
    initial: { opacity: 0, y: -4, scale: 1 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: {
      opacity: 0,
      y: -3,
      transition: { duration: 0.1, ease: "easeIn" } as Transition,
    },
    transition: {
      duration: 0.18,
      ease: [0.22, 1, 0.36, 1],
    } as Transition,
  };
}

export function getUltraMorphTransition(
  enabled: boolean,
  direction: "collapse" | "expand"
): Transition {
  if (!enabled) {
    return { duration: 0 };
  }
  if (direction === "collapse") {
    return {
      duration: 0.38,
      ease: [0.32, 0.72, 0, 1],
    };
  }
  return {
    duration: 0.4,
    ease: [0.22, 1, 0.36, 1],
  };
}
