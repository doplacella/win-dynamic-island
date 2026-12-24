import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const prefsCore = require("../.tmp-tests/src/utils/preferencesCore.js");
const {
  DEFAULT_APPEARANCE_PREFS,
  DEFAULT_BAR_BEHAVIOR_PREFS,
  DEFAULT_COMPACT_INDICATORS_PREFS,
  DEFAULT_PLUGINS,
  mapLegacyPluginId,
  mergeSavedJson,
  mergeSavedPlugins,
} = prefsCore;

test("DEFAULT_PLUGINS and storage keys are unique and well-formed", () => {
  assert.equal(DEFAULT_PLUGINS.length, 17);
  const ids = DEFAULT_PLUGINS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const plugin of DEFAULT_PLUGINS) {
    assert.equal(typeof plugin.label, "string");
    assert.ok(plugin.label.trim().length > 0);
    assert.equal(plugin.enabled, true);
  }

  const keyNames = Object.keys(prefsCore).filter((k) => k.endsWith("_KEY"));
  assert.ok(keyNames.length >= 20);
  const keyValues = keyNames.map((k) => prefsCore[k]);
  assert.equal(new Set(keyValues).size, keyValues.length);
  for (const value of keyValues) {
    assert.equal(typeof value, "string");
    assert.ok(value.startsWith("wdi_"));
  }
});

test("mapLegacyPluginId consolidates legacy widget IDs and leaves current IDs intact", () => {
  assert.equal(mapLegacyPluginId("dropshelf"), "clipboard");
  assert.equal(mapLegacyPluginId("pomodoro"), "notes");
  assert.equal(mapLegacyPluginId("network"), "sysmon");
  assert.equal(mapLegacyPluginId("battery"), "sysmon");
  assert.equal(mapLegacyPluginId("media"), "media");
  assert.equal(mapLegacyPluginId("calendar"), "calendar");
});

test("mergeSavedPlugins falls back to default plugins on invalid payloads and ignores malformed items", () => {
  for (const bad of [null, undefined, "oops", 42, true, { id: "media" }]) {
    const res = mergeSavedPlugins(bad);
    assert.deepEqual(res, DEFAULT_PLUGINS);
    assert.notEqual(res, DEFAULT_PLUGINS);
  }

  const mixed = mergeSavedPlugins([
    null,
    42,
    { id: "media" },
    { id: 123, enabled: false },
    { id: "weather", enabled: "yes" },
    { id: "unknown_widget", enabled: false },
    { id: "weather", enabled: false },
  ]);
  assert.equal(mixed.length, DEFAULT_PLUGINS.length);
  assert.equal(mixed[0].id, "weather");
  assert.equal(mixed[0].enabled, false);
  assert.equal(mixed.find((p) => p.id === "media").enabled, true);
});

test("mergeSavedPlugins migrates legacy groups with OR semantics, deduplicates, and appends missing defaults", () => {
  const migrated = mergeSavedPlugins([
    { id: "dropshelf", enabled: true },
    { id: "clipboard", enabled: false },
    { id: "pomodoro", enabled: false },
    { id: "notes", enabled: false },
    { id: "network", enabled: false },
    { id: "battery", enabled: true },
    { id: "sysmon", enabled: false },
    { id: "media", enabled: false },
    { id: "media", enabled: true },
  ]);

  assert.equal(migrated.length, DEFAULT_PLUGINS.length);
  assert.deepEqual(
    migrated.slice(0, 4).map((p) => [p.id, p.enabled]),
    [
      ["clipboard", true],
      ["notes", false],
      ["sysmon", true],
      ["media", false],
    ]
  );
  // Missing defaults appended without duplication
  assert.equal(new Set(migrated.map((p) => p.id)).size, DEFAULT_PLUGINS.length);
  assert.equal(DEFAULT_PLUGINS.find((p) => p.id === "notes").enabled, true);
});

test("mergeSavedJson safely ignores non-object payloads and merges partial preferences", () => {
  for (const bad of [null, undefined, "str", 123, false, ["a", "b"]]) {
    assert.equal(mergeSavedJson(bad, DEFAULT_APPEARANCE_PREFS), DEFAULT_APPEARANCE_PREFS);
  }

  const merged = mergeSavedJson(
    { barOpacity: 60, barZoom: 1.25 },
    DEFAULT_APPEARANCE_PREFS
  );
  assert.equal(merged.barOpacity, 60);
  assert.equal(merged.barZoom, 1.25);
  assert.equal(merged.themeMode, DEFAULT_APPEARANCE_PREFS.themeMode);
  assert.equal(merged.surfaceTheme, DEFAULT_APPEARANCE_PREFS.surfaceTheme);
  assert.equal(DEFAULT_APPEARANCE_PREFS.barOpacity, 100);

  const barMerged = mergeSavedJson({ maxVisibleBarIcons: 8 }, DEFAULT_BAR_BEHAVIOR_PREFS);
  assert.equal(barMerged.maxVisibleBarIcons, 8);
  assert.equal(barMerged.wheelToggleUltraCompact, true);

  const compactMerged = mergeSavedJson({ showBattery: true }, DEFAULT_COMPACT_INDICATORS_PREFS);
  assert.equal(compactMerged.showBattery, true);
  assert.equal(compactMerged.showPrivacyLeds, true);
});
