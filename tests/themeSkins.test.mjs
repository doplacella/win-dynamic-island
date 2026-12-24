import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  opacityToTransparencyPercent,
  transparencyPercentToOpacity,
  resolveBarShadowFilter,
  resolveIconVisibility,
  resolveSurfaceVisuals,
} = require("../.tmp-tests/src/utils/themeSkins.js");

test("opacity and transparency conversions clamp and round-trip cleanly", () => {
  assert.equal(opacityToTransparencyPercent(100), 0);
  assert.equal(opacityToTransparencyPercent(0), 100);
  assert.equal(opacityToTransparencyPercent(150), 0);
  assert.equal(transparencyPercentToOpacity(75), 25);
  assert.equal(transparencyPercentToOpacity(-10), 100);
});

test("resolveBarShadowFilter hides shadow at 0% intensity or ultra-transparent bar", () => {
  assert.equal(resolveBarShadowFilter(0, 12, 1, "main"), undefined);
  assert.equal(resolveBarShadowFilter(50, 12, 0.04, "main"), undefined);
  const main = resolveBarShadowFilter(50, 16, 1, "main");
  const ultra = resolveBarShadowFilter(50, 16, 1, "ultra");
  assert.match(main, /^drop-shadow\(/);
  assert.match(ultra, /^drop-shadow\(/);
  assert.notEqual(main, ultra);
});

test("resolveIconVisibility scales monotonically as transparency increases", () => {
  const opaque = resolveIconVisibility(100, true);
  const mid = resolveIconVisibility(50, true);
  const clear = resolveIconVisibility(0, true);

  assert.equal(opaque.boost, 0);
  assert.equal(opaque.dropShadow, undefined);
  assert.equal(opaque.chipBg, undefined);

  assert.ok(mid.boost > 0 && mid.boost < clear.boost);
  assert.ok(mid.strokeWidth > opaque.strokeWidth);
  assert.ok(clear.strokeWidth > mid.strokeWidth);
  assert.match(clear.dropShadow, /rgba\(0, 0, 0,/);
  assert.match(clear.chipBg, /rgba\(10, 10, 14,/);

  const clearLightBar = resolveIconVisibility(0, false);
  assert.match(clearLightBar.dropShadow, /rgba\(255, 255, 255,/);
  assert.match(clearLightBar.chipBg, /rgba\(255, 255, 255,/);
});

test("resolveIconVisibility returns neutral values when disabled", () => {
  const off = resolveIconVisibility(0, true, false);
  assert.equal(off.boost, 0);
  assert.equal(off.strokeWidth, 1.75);
  assert.equal(off.strokeWidthBold, 2.0);
  assert.equal(off.strokeWidthHeavy, 2.2);
  assert.equal(off.dropShadow, undefined);
  assert.equal(off.chipBg, undefined);
  assert.equal(off.chipBorder, undefined);
  assert.equal(off.dividerColor, undefined);
});

test("resolveSurfaceVisuals preserves dark/light tone polarity for skins", () => {
  assert.equal(resolveSurfaceVisuals("notch-oled", "light", 100).isDarkSurface, true);
  assert.equal(resolveSurfaceVisuals("silver-aqua", "dark", 100).isDarkSurface, false);
  assert.equal(resolveSurfaceVisuals("adaptive", "dark", 50).fillOpacity, 0.5);
  assert.equal(resolveSurfaceVisuals("adaptive", "light", 50).isDarkSurface, false);
});

test("resolveAccentCssVars returns complete high-contrast token set for every accent", () => {
  const { resolveAccentCssVars, ACCENT_COLOR_PRESETS } = require("../.tmp-tests/src/utils/themeSkins.js");
  for (const preset of ACCENT_COLOR_PRESETS) {
    const vars = resolveAccentCssVars(preset.id);
    assert.equal(vars["--wdi-accent"], preset.hex);
    assert.equal(vars["--wdi-accent-strong"], preset.strongHex);
    assert.match(vars["--wdi-accent-text-light"], /^#[0-9a-f]{6}$/i);
    assert.match(vars["--wdi-accent-text-dark"], /^#[0-9a-f]{6}$/i);
    assert.match(vars["--wdi-accent-icon-light"], /^#[0-9a-f]{6}$/i);
    assert.match(vars["--wdi-accent-icon-dark"], /^#[0-9a-f]{6}$/i);
    assert.match(vars["--wdi-accent-surface-light"], /^rgba\(/);
    assert.match(vars["--wdi-accent-border-dark"], /^rgba\(/);
  }
});

function relativeLuminance(hex) {
  const clean = hex.replace("#", "");
  const rgb = [0, 2, 4].map((idx) => parseInt(clean.slice(idx, idx + 2), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(a, b) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("solid accent buttons expose adaptive foreground and strong contrast on rest and hover", () => {
  const { resolveAccentCssVars, ACCENT_COLOR_PRESETS } = require("../.tmp-tests/src/utils/themeSkins.js");
  for (const preset of ACCENT_COLOR_PRESETS) {
    const vars = resolveAccentCssVars(preset.id);
    assert.equal(vars["--wdi-accent-on-solid"], preset.onSolidHex);
    assert.equal(vars["--wdi-accent-solid-hover"], preset.solidHoverHex);
    assert.match(vars["--wdi-accent-on-solid-soft"], /^rgba\(/);

    const restContrast = contrastRatio(preset.hex, preset.onSolidHex);
    const hoverContrast = contrastRatio(preset.solidHoverHex, preset.onSolidHex);
    assert.ok(
      restContrast >= 4.45,
      `Low rest contrast for ${preset.id}: ${restContrast.toFixed(2)}:1`
    );
    assert.ok(
      hoverContrast >= 4.5,
      `Low hover contrast for ${preset.id}: ${hoverContrast.toFixed(2)}:1`
    );
  }
});

test("BAR_SURFACE_THEMES exposes 6 classic themes plus featured liquid-glass", () => {
  const { BAR_SURFACE_THEMES } = require("../.tmp-tests/src/utils/themeSkins.js");
  const classics = BAR_SURFACE_THEMES.filter((t) => !t.featured);
  const featured = BAR_SURFACE_THEMES.filter((t) => t.featured);
  assert.equal(classics.length, 6);
  assert.equal(featured.length, 1);
  assert.equal(featured[0].id, "liquid-glass");
  assert.equal(featured[0].forceTone, null);
});

test("resolveSurfaceVisuals configures adaptive liquid-glass optical properties only for liquid-glass", () => {
  const darkLiquid = resolveSurfaceVisuals("liquid-glass", "dark", 75);
  const lightLiquid = resolveSurfaceVisuals("liquid-glass", "light", 75);
  const adaptiveClassic = resolveSurfaceVisuals("adaptive", "dark", 75);

  assert.equal(darkLiquid.isLiquidGlass, true);
  assert.equal(darkLiquid.isDarkSurface, true);
  assert.equal(darkLiquid.fillOpacity, 0.75);
  assert.ok(
    darkLiquid.liquidRimColors &&
      darkLiquid.liquidMeniscusColor &&
      darkLiquid.liquidInnerGlowColor &&
      darkLiquid.liquidOuterRimColor
  );

  assert.equal(lightLiquid.isLiquidGlass, true);
  assert.equal(lightLiquid.isDarkSurface, false);
  assert.equal(lightLiquid.fillOpacity, 0.75);
  assert.notEqual(darkLiquid.liquidRimColors.start, lightLiquid.liquidRimColors.start);

  assert.ok(!adaptiveClassic.isLiquidGlass);
  assert.equal(adaptiveClassic.liquidRimColors, undefined);
});

test("isNativeAcrylicOpacityActive matches exact [5, 98] barOpacity window", () => {
  const { isNativeAcrylicOpacityActive } = require("../.tmp-tests/src/utils/themeSkins.js");
  assert.equal(isNativeAcrylicOpacityActive(100), false); // 0% trasparenza
  assert.equal(isNativeAcrylicOpacityActive(99), false);  // 1% trasparenza
  assert.equal(isNativeAcrylicOpacityActive(98), true);   // 2% trasparenza
  assert.equal(isNativeAcrylicOpacityActive(55), true);   // 45% trasparenza
  assert.equal(isNativeAcrylicOpacityActive(5), true);    // 95% trasparenza
  assert.equal(isNativeAcrylicOpacityActive(4), false);   // 96% trasparenza
  assert.equal(isNativeAcrylicOpacityActive(0), false);   // 100% trasparenza
});

test("clampBarZoom and resolveBarZoomPercent sanitize non-finite values and bounds", () => {
  const {
    BAR_ZOOM_MIN,
    BAR_ZOOM_MAX,
    BAR_ZOOM_DEFAULT,
    clampBarZoom,
    resolveBarZoomPercent,
  } = require("../.tmp-tests/src/utils/themeSkins.js");
  assert.equal(clampBarZoom(undefined), BAR_ZOOM_DEFAULT);
  assert.equal(clampBarZoom(Number.NaN), BAR_ZOOM_DEFAULT);
  assert.equal(clampBarZoom(Number.POSITIVE_INFINITY), BAR_ZOOM_DEFAULT);
  assert.equal(clampBarZoom(0.4), BAR_ZOOM_MIN);
  assert.equal(clampBarZoom(2.1), BAR_ZOOM_MAX);
  assert.equal(clampBarZoom(1.154), 1.15);
  assert.equal(resolveBarZoomPercent(1.25), 125);
  assert.equal(resolveBarZoomPercent(undefined), 100);
});

test("BAR_ZOOM_PRESETS stay sorted inside [BAR_ZOOM_MIN, BAR_ZOOM_MAX] and include 100%", () => {
  const {
    BAR_ZOOM_MIN,
    BAR_ZOOM_MAX,
    BAR_ZOOM_PRESETS,
  } = require("../.tmp-tests/src/utils/themeSkins.js");
  assert.equal(BAR_ZOOM_PRESETS.length, 6);
  assert.ok(BAR_ZOOM_PRESETS.some((p) => p.value === 1.0 && p.label === "100%"));
  for (let i = 0; i < BAR_ZOOM_PRESETS.length; i++) {
    const val = BAR_ZOOM_PRESETS[i].value;
    assert.ok(val >= BAR_ZOOM_MIN && val <= BAR_ZOOM_MAX);
    if (i > 0) assert.ok(val > BAR_ZOOM_PRESETS[i - 1].value);
  }
});

test("computeAutoBarZoom keeps standard DPI monitors at >= 100% and caps at 135%", () => {
  const {
    BAR_ZOOM_AUTO_MIN_STD,
    BAR_ZOOM_AUTO_MAX,
    computeAutoBarZoom,
  } = require("../.tmp-tests/src/utils/themeSkins.js");
  assert.equal(BAR_ZOOM_AUTO_MIN_STD, 1.0);
  assert.equal(BAR_ZOOM_AUTO_MAX, 1.35);
  assert.equal(computeAutoBarZoom(1280, 720, 1.0), 1.0);
  assert.equal(computeAutoBarZoom(1920, 1080, 1.0), 1.0);
  assert.equal(computeAutoBarZoom(2560, 1440, 1.0), 1.15);
  assert.equal(computeAutoBarZoom(3840, 2160, 1.0), 1.35);
});

test("computeAutoBarZoom scales down HiDPI displays within [85%, 135%] in 5% steps", () => {
  const {
    BAR_ZOOM_AUTO_MIN_HIDPI,
    computeAutoBarZoom,
  } = require("../.tmp-tests/src/utils/themeSkins.js");
  assert.equal(BAR_ZOOM_AUTO_MIN_HIDPI, 0.85);
  assert.equal(computeAutoBarZoom(1920, 1080, 1.25), 0.9);
  assert.equal(computeAutoBarZoom(1920, 1080, 1.5), 0.85);
  assert.equal(computeAutoBarZoom(2880, 1800, 1.5), 1.0);
  assert.equal(computeAutoBarZoom(3840, 2160, 1.5), 1.15);
  assert.equal(computeAutoBarZoom(3840, 2160, 2.0), 1.0);
});

test("computeAutoBarZoom falls back safely on invalid dimensions or scale factor", () => {
  const {
    BAR_ZOOM_DEFAULT,
    computeAutoBarZoom,
  } = require("../.tmp-tests/src/utils/themeSkins.js");
  assert.equal(computeAutoBarZoom(0, 1080, 1.0), BAR_ZOOM_DEFAULT);
  assert.equal(computeAutoBarZoom(1920, -50, 1.25), BAR_ZOOM_DEFAULT);
  assert.equal(computeAutoBarZoom(Number.NaN, 1080, 1.5), BAR_ZOOM_DEFAULT);
  assert.equal(computeAutoBarZoom(2560, 1440, 0), 1.15);
  assert.equal(computeAutoBarZoom(2560, 1440, Number.NaN), 1.15);
});
