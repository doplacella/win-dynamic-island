export const NOTCH_COLLAPSED_HEIGHT = 36;
export const NOTCH_ULTRA_HEIGHT = 26;
export const NOTCH_WING_WIDTH = 26;
export const NOTCH_ULTRA_WING_WIDTH = 20;
export const NOTCH_BOTTOM_RADIUS = 28;
export const NOTCH_FOOT_INSET = 3;
export const NOTCH_ULTRA_FOOT_INSET = 2;
export const NOTCH_PANEL_EXPAND_SPAN = 18;
export const NOTCH_PANEL_FLARE_HEIGHT = 28;

export interface NotchSCurveGeometry {
  svgW: number;
  fillPath: string;
  strokePath: string;
  innerRimPath: string;
  wingHeight: number;
  activeBottomRadius: number;
  panelBlend: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

/**
 * Interpola la larghezza dell'ala S-Curve tra barra extra-compatta (26px → 20px)
 * e barra normale / pannelli espansi (≥36px → 26px).
 */
export function interpolateNotchWingWidth(height: number): number {
  const safeH = Number.isFinite(height) ? height : NOTCH_COLLAPSED_HEIGHT;
  const t = clamp(
    (safeH - NOTCH_ULTRA_HEIGHT) / (NOTCH_COLLAPSED_HEIGHT - NOTCH_ULTRA_HEIGHT),
    0,
    1
  );
  return NOTCH_ULTRA_WING_WIDTH + (NOTCH_WING_WIDTH - NOTCH_ULTRA_WING_WIDTH) * t;
}

/**
 * Interpola il lieve rientro inferiore della S-Curve pura tra extra-compatta (2px)
 * e barra normale chiusa (3px).
 */
export function interpolateNotchFootInset(height: number): number {
  const safeH = Number.isFinite(height) ? height : NOTCH_COLLAPSED_HEIGHT;
  const t = clamp(
    (safeH - NOTCH_ULTRA_HEIGHT) / (NOTCH_COLLAPSED_HEIGHT - NOTCH_ULTRA_HEIGHT),
    0,
    1
  );
  return NOTCH_ULTRA_FOOT_INSET + (NOTCH_FOOT_INSET - NOTCH_ULTRA_FOOT_INSET) * t;
}

/**
 * Genera i tracciati SVG della silhouette **S-Curve continua («liquid wing»)**:
 * - Per `height <= 36px` (extra-compatta 26px o barra normale chiusa 36px): una sola
 *   curva di Bézier cubica continua con tangenti orizzontali sia in alto sia in basso
 *   (zero pareti verticali).
 * - Per `height > 36px` (pannelli espansi): morph continuo verso un raccordo superiore
 *   concavo cubico (`28px`), parete verticale dritta per le card e angoli inferiori
 *   squircle G2 (`bottomRadiusTarget`).
 */
export function buildNotchSCurveGeometry(
  innerWidth: number,
  height: number,
  wingWidth: number,
  bottomRadiusTarget: number = NOTCH_BOTTOM_RADIUS,
  footInset: number = NOTCH_FOOT_INSET
): NotchSCurveGeometry {
  const safeW = Number.isFinite(innerWidth) ? Math.max(40, innerWidth) : 40;
  const safeH = Number.isFinite(height) ? Math.max(12, height) : NOTCH_COLLAPSED_HEIGHT;
  const safeWing = Number.isFinite(wingWidth)
    ? clamp(wingWidth, 4, safeW * 0.6)
    : NOTCH_WING_WIDTH;
  const safeBotTarget = Number.isFinite(bottomRadiusTarget)
    ? Math.max(0, bottomRadiusTarget)
    : NOTCH_BOTTOM_RADIUS;
  const safeFoot = Number.isFinite(footInset) ? clamp(footInset, 0, 12) : NOTCH_FOOT_INSET;

  const svgW = safeW + safeWing * 2;
  const leftIn = safeWing;
  const rightIn = safeWing + safeW;

  const t = clamp((safeH - NOTCH_COLLAPSED_HEIGHT) / NOTCH_PANEL_EXPAND_SPAN, 0, 1);
  const s = t * t * (3 - 2 * t);
  const wingH =
    safeH * (1 - s) + Math.min(safeH * 0.45, NOTCH_PANEL_FLARE_HEIGHT) * s;
  const p2XFactor = 0.44 * Math.pow(1 - s, 2.2);
  const fiBase = safeFoot * Math.pow(1 - s, 1.6);
  const maxBr = Math.max(0, Math.min(safeW * 0.35, safeH - wingH));
  const activeBr =
    safeH > NOTCH_COLLAPSED_HEIGHT && safeBotTarget > 0
      ? Math.min(safeBotTarget * Math.pow(s, 0.7), maxBr)
      : 0;

  const buildBody = (
    insetYBot: number,
    insetX: number,
    topY: number
  ): string => {
    const yb = Math.max(4, safeH - insetYBot);
    const rx = rightIn - insetX;
    const lx = leftIn + insetX;
    const r1x = svgW - safeWing * (0.54 + 0.06 * s);
    const r2x = rx + safeWing * p2XFactor;
    const l1x = svgW - r1x;
    const l2x = svgW - r2x;

    if (activeBr <= 0.2) {
      const r2y = Math.min(wingH * (1 - 0.58 * s), yb);
      const r3x = rx - fiBase;
      const l3x = svgW - r3x;
      return (
        `C ${fmt(r1x)} ${fmt(topY)}, ${fmt(r2x)} ${fmt(r2y)}, ${fmt(r3x)} ${fmt(yb)} ` +
        `L ${fmt(l3x)} ${fmt(yb)} ` +
        `C ${fmt(l2x)} ${fmt(r2y)}, ${fmt(l1x)} ${fmt(topY)}, 0 ${fmt(topY)}`
      );
    }

    const bi = Math.max(1.5, activeBr - insetX);
    const kb = bi * 0.68;
    const yv = Math.max(wingH, yb - bi);
    const wallBlend = Math.max(0, 1 - Math.max(0, yv - wingH) / 6);
    const r3x = rx - fiBase * wallBlend;
    const l3x = svgW - r3x;
    const r2y = Math.min(wingH * (1 - 0.58 * s), yv);

    return (
      `C ${fmt(r1x)} ${fmt(topY)}, ${fmt(r2x)} ${fmt(r2y)}, ${fmt(r3x)} ${fmt(wingH)} ` +
      `L ${fmt(r3x)} ${fmt(yv)} ` +
      `C ${fmt(r3x)} ${fmt(yv + kb)}, ${fmt(r3x - bi + kb)} ${fmt(yb)}, ${fmt(r3x - bi)} ${fmt(yb)} ` +
      `L ${fmt(lx + bi)} ${fmt(yb)} ` +
      `C ${fmt(lx + bi - kb)} ${fmt(yb)}, ${fmt(l3x)} ${fmt(yv + kb)}, ${fmt(l3x)} ${fmt(yv)} ` +
      `L ${fmt(l3x)} ${fmt(wingH)} ` +
      `C ${fmt(l2x)} ${fmt(r2y)}, ${fmt(l1x)} ${fmt(topY)}, 0 ${fmt(topY)}`
    );
  };

  const fillPath = `M 0 -1 L ${fmt(svgW)} -1 L ${fmt(svgW)} 0 ${buildBody(0, 0, 0)} Z`;
  const strokePath = `M ${fmt(svgW)} 0 ${buildBody(0.5, 0, 0)}`;
  const innerRimPath = `M ${fmt(svgW)} -1 ${buildBody(1.5, 1, -1)}`;

  return {
    svgW,
    fillPath,
    strokePath,
    innerRimPath,
    wingHeight: wingH,
    activeBottomRadius: activeBr,
    panelBlend: s,
  };
}
