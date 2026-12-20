import type React from "react";
import type { MediaPreferences, PluginId } from "../../types/plugins";
import {
  NOTCH_BOTTOM_RADIUS,
  NOTCH_COLLAPSED_HEIGHT,
  NOTCH_ULTRA_HEIGHT,
  NOTCH_ULTRA_WING_WIDTH,
  NOTCH_WING_WIDTH,
} from "../../utils/notchGeometry";

export const COLLAPSED_HEIGHT = NOTCH_COLLAPSED_HEIGHT;
export const ULTRA_COMPACT_HEIGHT = NOTCH_ULTRA_HEIGHT;
export const EAR_RADIUS = NOTCH_WING_WIDTH;
export const ULTRA_EAR_RADIUS = NOTCH_ULTRA_WING_WIDTH;
export const BOTTOM_RADIUS = NOTCH_BOTTOM_RADIUS;
export const ULTRA_BOTTOM_RADIUS = 0;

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
  mediaPrefs: Pick<MediaPreferences, "showLyrics" | "showRadio">,
  maxInnerWidth?: number
): number {
  let baseWidth: number;
  switch (pluginId) {
    case "dashboard":
      baseWidth = 680;
      break;
    case "drive":
      baseWidth = 496;
      break;
    case "clipboard":
      baseWidth = 520;
      break;
    case "notes":
      baseWidth = 520;
      break;
    case "filetools":
      baseWidth = 504;
      break;
    case "meetings":
      baseWidth = 436;
      break;
    case "calendar":
      baseWidth = 560;
      break;
    case "weather":
      baseWidth = 560;
      break;
    case "screenshot":
      baseWidth = 496;
      break;
    case "media": {
      const showR = mediaPrefs.showRadio ?? true;
      const showL = mediaPrefs.showLyrics;
      baseWidth = showL && showR ? 840 : showL || showR ? 556 : 340;
      break;
    }
    case "whatsapp":
      baseWidth = 520;
      break;
    case "spotlight":
      baseWidth = 476;
      break;
    case "sysmon":
      baseWidth = 520;
      break;
    default:
      baseWidth = 360;
      break;
  }

  if (maxInnerWidth !== undefined && Number.isFinite(maxInnerWidth) && maxInnerWidth > 0) {
    return Math.min(baseWidth, Math.max(260, Math.floor(maxInnerWidth)));
  }
  return baseWidth;
}
