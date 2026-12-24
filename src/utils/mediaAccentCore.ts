export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface AdaptedAccentPair {
  light: string;
  dark: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampChannel(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(clamp(value, 0, 255));
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) => clampChannel(c).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = clampChannel(r) / 255;
  const gn = clampChannel(g) / 255;
  const bn = clampChannel(b) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l };
  }

  const s =
    l > 0.5 ? delta / (2 - max - min) : delta / (max + min);

  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60;
  } else if (max === gn) {
    h = ((bn - rn) / delta + 2) * 60;
  } else {
    h = ((rn - gn) / delta + 4) * 60;
  }

  return { h: h >= 360 ? h - 360 : h, s, l };
}

export function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 1);
  const ln = clamp(l, 0, 1);

  if (sn === 0) {
    const v = clampChannel(ln * 255);
    return { r: v, g: v, b: v };
  }

  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hn < 60) {
    r1 = c; g1 = x;
  } else if (hn < 120) {
    r1 = x; g1 = c;
  } else if (hn < 180) {
    g1 = c; b1 = x;
  } else if (hn < 240) {
    g1 = x; b1 = c;
  } else if (hn < 300) {
    r1 = x; b1 = c;
  } else {
    r1 = c; b1 = x;
  }

  return {
    r: clampChannel((r1 + m) * 255),
    g: clampChannel((g1 + m) * 255),
    b: clampChannel((b1 + m) * 255),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

interface HueBucket {
  weight: number;
  rSum: number;
  gSum: number;
  bSum: number;
  count: number;
}

/**
 * Estrae il colore cromatico dominante da un buffer RGBA (`ImageData.data`).
 * Esclude trasparenze, grigi, neri e bianchi puri; restituisce `null` per
 * copertine monocromatiche così l'interfaccia mantiene il colore d'accento attivo.
 */
export function pickDominantRgbFromPixels(
  rgba: ArrayLike<number>,
  pixelStride: number = 1
): RgbColor | null {
  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels <= 0) return null;
  const step = Math.max(1, Math.floor(pixelStride));
  const BIN_COUNT = 12;
  const buckets: HueBucket[] = Array.from({ length: BIN_COUNT }, () => ({
    weight: 0,
    rSum: 0,
    gSum: 0,
    bSum: 0,
    count: 0,
  }));

  let chromaticCount = 0;

  for (let i = 0; i < totalPixels; i += step) {
    const off = i * 4;
    const r = rgba[off] ?? 0;
    const g = rgba[off + 1] ?? 0;
    const b = rgba[off + 2] ?? 0;
    const a = rgba[off + 3] ?? 0;
    if (a < 180) continue;

    const { h, s, l } = rgbToHsl(r, g, b);
    if (s < 0.16 || l < 0.12 || l > 0.9) continue;

    const weight = Math.max(0.05, s * (1 - Math.abs(l - 0.5) * 1.4));
    const binIdx = Math.min(BIN_COUNT - 1, Math.floor(h / 30));
    const bucket = buckets[binIdx];
    bucket.weight += weight;
    bucket.rSum += r * weight;
    bucket.gSum += g * weight;
    bucket.bSum += b * weight;
    bucket.count += 1;
    chromaticCount += 1;
  }

  if (chromaticCount < 4) return null;

  let best: HueBucket | null = null;
  for (const bucket of buckets) {
    if (bucket.count > 0 && (!best || bucket.weight > best.weight)) {
      best = bucket;
    }
  }

  if (!best || best.weight <= 0) return null;

  return {
    r: clampChannel(best.rSum / best.weight),
    g: clampChannel(best.gSum / best.weight),
    b: clampChannel(best.bSum / best.weight),
  };
}

/**
 * Adatta un colore estratto affinché risulti vivido e leggibile su superfici chiare o scure.
 */
export function adaptAccentForTone(
  rgb: RgbColor,
  isDarkSurface: boolean
): string {
  const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const nextS = clamp(s, 0.52, 0.88);
  const nextL = isDarkSurface ? clamp(l, 0.58, 0.72) : clamp(l, 0.34, 0.46);
  return hslToHex(h, nextS, nextL);
}

export function deriveCoverAccentPair(
  rgba: ArrayLike<number>,
  pixelStride: number = 1
): AdaptedAccentPair | null {
  const rgb = pickDominantRgbFromPixels(rgba, pixelStride);
  if (!rgb) return null;
  return {
    light: adaptAccentForTone(rgb, false),
    dark: adaptAccentForTone(rgb, true),
  };
}

export function hexToAccentGlow(hex: string, alpha: number): string {
  const safeAlpha = Number.isFinite(alpha) ? Number(clamp(alpha, 0, 1).toFixed(3)) : 0.4;
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(14, 165, 233, ${safeAlpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
}
