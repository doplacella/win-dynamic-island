import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  ULTRA_SIDE_ORDER,
  getDefaultUltraSideOrder,
  partitionUltraSidePills,
} = require("../.tmp-tests/src/utils/ultraLayout.js");

test("empty active list returns empty sides", () => {
  assert.deepEqual(partitionUltraSidePills([]), { left: [], right: [] });
});

test("all 7 pills balance around centered privacy LEDs with canonical ordering", () => {
  const res = partitionUltraSidePills(ULTRA_SIDE_ORDER, true);
  assert.deepEqual(res.left, ["media", "pomodoro", "weather", "whatsapp"]);
  assert.deepEqual(res.right, ["mail", "calendar", "battery"]);
});

test("single-sided subsets are split to both sides", () => {
  assert.deepEqual(partitionUltraSidePills(["media", "pomodoro"], true), {
    left: ["media"],
    right: ["pomodoro"],
  });
  assert.deepEqual(partitionUltraSidePills(["mail", "whatsapp", "battery"], true), {
    left: ["whatsapp", "battery"],
    right: ["mail"],
  });
});

test("deduplicates repeated IDs and respects preview mode without expand button", () => {
  const res = partitionUltraSidePills(["mail", "mail", "media", "calendar"], false);
  assert.deepEqual(res.left, ["media"]);
  assert.deepEqual(res.right, ["mail", "calendar"]);
});

test("default side order keeps left-preferred pills before right-preferred pills", () => {
  assert.ok(getDefaultUltraSideOrder("media") < getDefaultUltraSideOrder("mail"));
  assert.ok(getDefaultUltraSideOrder("weather") < getDefaultUltraSideOrder("battery"));
});
