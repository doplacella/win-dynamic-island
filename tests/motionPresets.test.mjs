import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  MOTION_PRESETS,
  getContainerTransition,
  getContentMotionProps,
  getPanelSwitchMotionProps,
  getUltraMorphTransition,
} = require("../.tmp-tests/src/utils/motionPresets.js");

test("MOTION_PRESETS lists all 8 unique motion styles", () => {
  const ids = MOTION_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, [
    "elastic",
    "bouncy",
    "smooth",
    "snappy",
    "gentle",
    "crisp",
    "silk",
    "pop",
  ]);
});

test("getContainerTransition returns instant transition when disabled", () => {
  for (const preset of MOTION_PRESETS) {
    assert.deepEqual(getContainerTransition(false, preset.id), { duration: 0 });
  }
});

test("getContainerTransition returns spring configs for spring presets and eases for gentle/silk", () => {
  for (const id of ["elastic", "bouncy", "smooth", "snappy", "crisp", "pop"]) {
    const tr = getContainerTransition(true, id);
    assert.equal(tr.type, "spring");
    assert.ok(tr.stiffness > 0 && tr.damping > 0 && tr.mass > 0);
  }
  const gentle = getContainerTransition(true, "gentle");
  assert.equal(gentle.duration, 0.28);
  assert.equal(Array.isArray(gentle.ease), true);

  const silk = getContainerTransition(true, "silk");
  assert.equal(silk.duration, 0.44);
  assert.equal(Array.isArray(silk.ease), true);
  assert.notDeepEqual(silk.ease, gentle.ease);
});

test("getContentMotionProps disables motion cleanly and syncs enabled transition", () => {
  const off = getContentMotionProps(false, "elastic");
  assert.deepEqual(off.initial, { opacity: 1, y: 0 });
  assert.deepEqual(off.animate, { opacity: 1, y: 0 });
  assert.deepEqual(off.transition, { duration: 0 });

  const on = getContentMotionProps(true, "snappy");
  assert.deepEqual(on.initial, { opacity: 0, y: -10 });
  assert.deepEqual(on.animate, { opacity: 1, y: 0 });
  assert.deepEqual(on.transition, getContainerTransition(true, "snappy"));
});

test("getUltraMorphTransition returns distinct collapse/expand eases and zero duration when disabled", () => {
  assert.deepEqual(getUltraMorphTransition(false, "collapse"), { duration: 0 });
  assert.deepEqual(getUltraMorphTransition(false, "expand"), { duration: 0 });
  const collapse = getUltraMorphTransition(true, "collapse");
  const expand = getUltraMorphTransition(true, "expand");
  assert.equal(collapse.duration, 0.38);
  assert.equal(expand.duration, 0.4);
  assert.notDeepEqual(collapse.ease, expand.ease);
});

test("getPanelSwitchMotionProps uses crisp non-spring ease for smooth tab changes", () => {
  const off = getPanelSwitchMotionProps(false);
  assert.deepEqual(off.initial, { opacity: 1, y: 0, scale: 1 });
  assert.deepEqual(off.transition, { duration: 0 });

  const on = getPanelSwitchMotionProps(true);
  assert.equal(on.initial.opacity, 0);
  assert.equal(on.animate.opacity, 1);
  assert.equal(on.animate.scale, 1);
  assert.equal(on.transition.duration, 0.18);
  assert.equal(Array.isArray(on.transition.ease), true);
});
