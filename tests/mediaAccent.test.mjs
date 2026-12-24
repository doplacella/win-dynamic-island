import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  adaptAccentForTone,
  deriveCoverAccentPair,
  hexToAccentGlow,
  hslToHex,
  pickDominantRgbFromPixels,
  rgbToHsl,
} = require("../.tmp-tests/src/utils/mediaAccentCore.js");

function fillPixels(entries) {
  const arr = [];
  for (const [r, g, b, a = 255] of entries) {
    arr.push(r, g, b, a);
  }
  return new Uint8ClampedArray(arr);
}

test("rgbToHsl and hslToHex round-trip saturated primary colors accurately", () => {
  const hslRed = rgbToHsl(255, 0, 0);
  assert.equal(Math.round(hslRed.h), 0);
  assert.ok(hslRed.s > 0.99);
  assert.equal(hslToHex(hslRed.h, hslRed.s, hslRed.l), "#ff0000");

  const hslBlue = rgbToHsl(0, 128, 255);
  assert.ok(hslBlue.h > 205 && hslBlue.h < 215);
  assert.equal(hslToHex(hslBlue.h, hslBlue.s, hslBlue.l), "#0080ff");

  const hslGray = rgbToHsl(128, 128, 128);
  assert.equal(hslGray.s, 0);
});

test("pickDominantRgbFromPixels ignores grey/white/black/transparent and picks dominant hue", () => {
  const pixels = fillPixels([
    [0, 0, 0, 255],
    [255, 255, 255, 255],
    [128, 128, 128, 255],
    [240, 20, 20, 50],   // transparent ignored
    [20, 140, 240, 255],
    [24, 150, 245, 255],
    [30, 130, 235, 255],
    [18, 145, 230, 255],
    [220, 40, 60, 255],
  ]);
  const dom = pickDominantRgbFromPixels(pixels, 1);
  assert.ok(dom !== null);
  assert.ok(dom.b > dom.r && dom.b > 180);
});

test("pickDominantRgbFromPixels returns null on monochrome or empty buffers", () => {
  assert.equal(pickDominantRgbFromPixels(new Uint8ClampedArray([]), 1), null);
  const monochrome = fillPixels(Array.from({ length: 16 }, () => [120, 120, 120, 255]));
  assert.equal(pickDominantRgbFromPixels(monochrome, 1), null);
});

test("adaptAccentForTone and deriveCoverAccentPair enforce readable lightness bands", () => {
  const darkHex = adaptAccentForTone({ r: 20, g: 30, b: 180 }, true);
  const lightHex = adaptAccentForTone({ r: 20, g: 30, b: 180 }, false);
  const parseRgb = (hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const darkHsl = rgbToHsl(...parseRgb(darkHex));
  const lightHsl = rgbToHsl(...parseRgb(lightHex));
  assert.ok(darkHsl.l >= 0.56 && darkHsl.l <= 0.74, `dark l=${darkHsl.l}`);
  assert.ok(lightHsl.l >= 0.32 && lightHsl.l <= 0.48, `light l=${lightHsl.l}`);

  const pixels = fillPixels(Array.from({ length: 12 }, () => [245, 130, 20, 255]));
  const pair = deriveCoverAccentPair(pixels, 1);
  assert.ok(pair && /^#[0-9a-f]{6}$/i.test(pair.light) && /^#[0-9a-f]{6}$/i.test(pair.dark));
  assert.notEqual(pair.light, pair.dark);
});

test("hexToAccentGlow converts valid hex and clamps alpha with safe fallback", () => {
  assert.equal(hexToAccentGlow("#0ea5e9", 0.5), "rgba(14, 165, 233, 0.5)");
  assert.equal(hexToAccentGlow("#f0a", 1.8), "rgba(255, 0, 170, 1)");
  assert.equal(hexToAccentGlow("not-hex", -0.2), "rgba(14, 165, 233, 0)");
});
