import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  TRANSLATOR_LANGUAGES,
  normalizeTranslatorLang,
  resolveInitialTargetLang,
  formatSourcePillLabel,
  resolveAutoFlipTarget,
  canSwapLanguages,
} = require("../.tmp-tests/src/utils/translatorCore.js");

test("normalizeTranslatorLang handles locale tags and invalid values", () => {
  assert.equal(normalizeTranslatorLang("it-IT"), "it");
  assert.equal(normalizeTranslatorLang("en_US"), "en");
  assert.equal(normalizeTranslatorLang("auto"), "auto");
  assert.equal(normalizeTranslatorLang(""), "auto");
  assert.equal(normalizeTranslatorLang("xx-YY"), "en");
  assert.ok(TRANSLATOR_LANGUAGES.length >= 15);
});

test("resolveInitialTargetLang prefers saved target then system then browser", () => {
  assert.equal(resolveInitialTargetLang("de", "it-IT", "en-US"), "de");
  assert.equal(resolveInitialTargetLang("", "fr-FR", "en-US"), "fr");
  assert.equal(resolveInitialTargetLang("auto", "", "es-ES"), "es");
  assert.equal(resolveInitialTargetLang("", "", ""), "it");
});

test("formatSourcePillLabel shows detected code in auto mode", () => {
  assert.equal(formatSourcePillLabel("auto", null), "AUTO");
  assert.equal(formatSourcePillLabel("auto", "en"), "AUTO · EN");
  assert.equal(formatSourcePillLabel("de", "en"), "DE");
});

test("resolveAutoFlipTarget flips only when auto detects target language", () => {
  assert.deepEqual(resolveAutoFlipTarget("auto", "it", "it", "en", true), {
    target: "en",
    flipped: true,
  });
  assert.deepEqual(resolveAutoFlipTarget("auto", "it", "it", "en", false), {
    target: "it",
    flipped: false,
  });
  assert.deepEqual(resolveAutoFlipTarget("auto", "it", "de", "en", true), {
    target: "it",
    flipped: false,
  });
  assert.deepEqual(resolveAutoFlipTarget("auto", "en", "en", "en", true), {
    target: "it",
    flipped: true,
  });
});

test("canSwapLanguages enables swap once source is explicit or detected", () => {
  assert.equal(canSwapLanguages("auto", null), false);
  assert.equal(canSwapLanguages("auto", "en"), true);
  assert.equal(canSwapLanguages("it", null), true);
});
