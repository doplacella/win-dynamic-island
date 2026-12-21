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

// Larghezze omogenee per evitare micro-spostamenti orizzontali nel passaggio tra pannelli
export const UNIFIED_PANEL_WIDTH = 620;
export const MEDIA_TRIPLE_PANEL_WIDTH = 860;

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
  let baseWidth = UNIFIED_PANEL_WIDTH;
  if (pluginId === "media") {
    const showR = mediaPrefs.showRadio ?? true;
    const showL = mediaPrefs.showLyrics;
    baseWidth = showL && showR ? MEDIA_TRIPLE_PANEL_WIDTH : UNIFIED_PANEL_WIDTH;
  }

  if (maxInnerWidth !== undefined && Number.isFinite(maxInnerWidth) && maxInnerWidth > 0) {
    return Math.min(baseWidth, Math.max(260, Math.floor(maxInnerWidth)));
  }
  return baseWidth;
}
