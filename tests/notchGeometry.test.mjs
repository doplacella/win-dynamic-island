import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  NOTCH_BOTTOM_RADIUS,
  NOTCH_COLLAPSED_HEIGHT,
  NOTCH_FOOT_INSET,
  NOTCH_ULTRA_FOOT_INSET,
  NOTCH_ULTRA_HEIGHT,
  NOTCH_ULTRA_WING_WIDTH,
  NOTCH_WING_WIDTH,
  buildNotchSCurveGeometry,
  interpolateNotchFootInset,
  interpolateNotchWingWidth,
} = require("../.tmp-tests/src/utils/notchGeometry.js");

test("wing width and foot inset interpolate and clamp smoothly between 26px and 36px", () => {
  assert.equal(interpolateNotchWingWidth(10), NOTCH_ULTRA_WING_WIDTH);
  assert.equal(interpolateNotchWingWidth(NOTCH_ULTRA_HEIGHT), NOTCH_ULTRA_WING_WIDTH);
  assert.equal(interpolateNotchWingWidth(NOTCH_COLLAPSED_HEIGHT), NOTCH_WING_WIDTH);
  assert.equal(interpolateNotchWingWidth(200), NOTCH_WING_WIDTH);
  assert.ok(
    interpolateNotchWingWidth(31) > NOTCH_ULTRA_WING_WIDTH &&
      interpolateNotchWingWidth(31) < NOTCH_WING_WIDTH
  );

  assert.equal(interpolateNotchFootInset(NOTCH_ULTRA_HEIGHT), NOTCH_ULTRA_FOOT_INSET);
  assert.equal(interpolateNotchFootInset(NOTCH_COLLAPSED_HEIGHT), NOTCH_FOOT_INSET);
});

test("extra-compact and collapsed bars generate pure cubic S-Curves with zero arcs", () => {
  for (const [w, h, wing, fi] of [
    [240, NOTCH_ULTRA_HEIGHT, NOTCH_ULTRA_WING_WIDTH, NOTCH_ULTRA_FOOT_INSET],
    [440, NOTCH_COLLAPSED_HEIGHT, NOTCH_WING_WIDTH, NOTCH_FOOT_INSET],
  ]) {
    const g = buildNotchSCurveGeometry(w, h, wing, NOTCH_BOTTOM_RADIUS, fi);
    assert.equal(g.svgW, w + wing * 2);
    assert.equal(g.activeBottomRadius, 0);
    assert.equal(g.panelBlend, 0);
    assert.ok(g.fillPath.startsWith("M 0 -1 ") && g.fillPath.endsWith(" Z"));
    assert.ok(g.strokePath.includes(" C ") && !g.strokePath.includes(" A "));
    assert.ok(g.innerRimPath.includes(" C ") && !g.innerRimPath.includes(" A "));
    assert.equal((g.strokePath.match(/\bC\b/g) || []).length, 2);
  }
});

test("expanded panels morph smoothly into top concave flare plus squircle G2 bottom corners", () => {
  const mid = buildNotchSCurveGeometry(460, 45, NOTCH_WING_WIDTH, NOTCH_BOTTOM_RADIUS, NOTCH_FOOT_INSET);
  const full = buildNotchSCurveGeometry(460, 140, NOTCH_WING_WIDTH, NOTCH_BOTTOM_RADIUS, NOTCH_FOOT_INSET);

  assert.ok(mid.panelBlend > 0 && mid.panelBlend < 1);
  assert.ok(mid.activeBottomRadius > 0 && mid.activeBottomRadius < NOTCH_BOTTOM_RADIUS);

  assert.equal(full.panelBlend, 1);
  assert.equal(full.activeBottomRadius, NOTCH_BOTTOM_RADIUS);
  assert.equal(full.wingHeight, 28);
  assert.equal(full.svgW, 460 + NOTCH_WING_WIDTH * 2);
  assert.ok(!full.strokePath.includes(" A "));
  assert.equal((full.strokePath.match(/\bC\b/g) || []).length, 4);
});
