import type React from "react";
import type { MediaPreferences, PluginId } from "../../types/plugins";

export const COLLAPSED_HEIGHT = 36;
export const ULTRA_COMPACT_HEIGHT = 26;
export const EAR_RADIUS = 16;
export const ULTRA_EAR_RADIUS = 12;
export const BOTTOM_RADIUS = 20;
export const ULTRA_BOTTOM_RADIUS = 13;

export const ULTRA_WHEEL_THRESHOLD = 48;
export const ULTRA_WHEEL_COOLDOWN_MS = 620;
export const ULTRA_COLLAPSE_COMMIT_MS = 380;
export const ULTRA_EXIT_LEAD_MS = 140;
export const ULTRA_PILL_GAP_PX = 6;
export const ULTRA_EDGE_PAD_PX = 9; // + 3px di margine esterno della prima/ultima pillola = 12px visivi

export type UltraSlotRefFn = (el: HTMLElement | null) => void;

export interface UltraMorphGeometry {
  width: number;
  height: number;
}

export function normalizeWheelDeltaY(e: React.WheelEvent): number {
  if (e.deltaMode === 1) return e.deltaY * 33;
  if (e.deltaMode === 2) return e.deltaY * 360;
  return e.deltaY;
}

export function getPluginTabWidth(
  pluginId: PluginId,
  mediaPrefs: Pick<MediaPreferences, "showLyrics" | "showRadio">
): number {
  switch (pluginId) {
    case "drive":
      return 496;
    case "clipboard":
      return 520;
    case "notes":
      return 520;
    case "filetools":
      return 504;
    case "meetings":
      return 436;
    case "calendar":
      return 496;
    case "weather":
      return 480;
    case "screenshot":
      return 496;
    case "media": {
      const showR = mediaPrefs.showRadio ?? true;
      const showL = mediaPrefs.showLyrics;
      if (showL && showR) return 708;
      if (showL || showR) return 496;
      return 340;
    }
    case "whatsapp":
      return 520;
    case "spotlight":
      return 476;
    case "sysmon":
      return 432;
    default:
      return 360;
  }
}
