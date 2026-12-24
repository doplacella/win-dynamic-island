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
  TRANSLATOR_HISTORY_MAX_ITEMS,
  normalizeHistoryEntries,
  pushTranslatorHistory,
  removeTranslatorHistoryItem,
  formatHistoryPairBadge,
  formatHistoryTimestamp,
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

test("normalizeHistoryEntries discards malformed items and enforces cap", () => {
  assert.deepEqual(normalizeHistoryEntries(null), []);
  assert.deepEqual(normalizeHistoryEntries("bad"), []);
  const items = normalizeHistoryEntries([
    null,
    { id: "dup", sourceText: "Hello", translatedText: "Ciao", effectiveSourceLang: "en", effectiveTargetLang: "it", engineUsed: "mymemory", createdAt: 1000 },
    { id: "dup", sourceText: "Second", translatedText: "Secondo", effectiveSourceLang: "en", effectiveTargetLang: "it", createdAt: 2000 },
    { id: "empty", sourceText: "   ", translatedText: "Ciao", effectiveSourceLang: "en", effectiveTargetLang: "it" },
    ...Array.from({ length: 15 }, (_, i) => ({
      id: `item-${i}`,
      sourceText: `Test ${i}`,
      translatedText: `Prova ${i}`,
      effectiveSourceLang: "en-US",
      effectiveTargetLang: "it-IT",
      engineUsed: i % 2 === 0 ? "deepl" : "other",
      createdAt: 3000 + i,
    })),
  ]);
  assert.equal(items.length, TRANSLATOR_HISTORY_MAX_ITEMS);
  assert.equal(items[0].id, "dup");
  assert.equal(items[1].effectiveSourceLang, "en");
  assert.equal(items[1].effectiveTargetLang, "it");
  assert.equal(items[1].engineUsed, "deepl");
  assert.equal(items[2].engineUsed, "mymemory");
});

test("pushTranslatorHistory deduplicates, skips no-ops, and respects cap", () => {
  const base = pushTranslatorHistory(
    [],
    {
      sourceText: "Hello world",
      translatedText: "Ciao mondo",
      effectiveSourceLang: "en",
      effectiveTargetLang: "it",
      autoFlipped: false,
      engineUsed: "mymemory",
    },
    1000
  );
  assert.equal(base.length, 1);
  assert.equal(base[0].createdAt, 1000);

  // Skip empty & same-language no-op
  const noop1 = pushTranslatorHistory(base, {
    sourceText: "   ",
    translatedText: "Ciao",
    effectiveSourceLang: "en",
    effectiveTargetLang: "it",
    autoFlipped: false,
    engineUsed: "mymemory",
  }, 1500);
  assert.equal(noop1, base);
  const noop2 = pushTranslatorHistory(base, {
    sourceText: "Ciao",
    translatedText: "Ciao",
    effectiveSourceLang: "it",
    effectiveTargetLang: "it",
    autoFlipped: false,
    engineUsed: "mymemory",
  }, 1500);
  assert.equal(noop2, base);

  // Case-insensitive dedup updates entry and moves to front
  const withSecond = pushTranslatorHistory(
    base,
    {
      sourceText: "Good morning",
      translatedText: "Buongiorno",
      effectiveSourceLang: "en",
      effectiveTargetLang: "it",
      autoFlipped: false,
      engineUsed: "mymemory",
    },
    2000
  );
  const deduped = pushTranslatorHistory(
    withSecond,
    {
      sourceText: "hello world",
      translatedText: "Salve mondo",
      effectiveSourceLang: "en",
      effectiveTargetLang: "it",
      autoFlipped: false,
      engineUsed: "deepl",
    },
    3000
  );
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].translatedText, "Salve mondo");
  assert.equal(deduped[0].engineUsed, "deepl");
  assert.equal(deduped[0].createdAt, 3000);

  let capped = deduped;
  for (let i = 0; i < 15; i++) {
    capped = pushTranslatorHistory(
      capped,
      {
        sourceText: `Phrase ${i}`,
        translatedText: `Frase ${i}`,
        effectiveSourceLang: "en",
        effectiveTargetLang: "it",
        autoFlipped: false,
        engineUsed: "mymemory",
      },
      4000 + i
    );
  }
  assert.equal(capped.length, TRANSLATOR_HISTORY_MAX_ITEMS);
  assert.equal(capped[0].sourceText, "Phrase 14");
});

test("removeTranslatorHistoryItem deletes only the target id", () => {
  const sample = [
    { id: "a", sourceText: "One", translatedText: "Uno", effectiveSourceLang: "en", effectiveTargetLang: "it", autoFlipped: false, engineUsed: "mymemory", createdAt: 10 },
    { id: "b", sourceText: "Two", translatedText: "Due", effectiveSourceLang: "en", effectiveTargetLang: "it", autoFlipped: false, engineUsed: "deepl", createdAt: 20 },
  ];
  const next = removeTranslatorHistoryItem(sample, "a");
  assert.equal(next.length, 1);
  assert.equal(next[0].id, "b");
});

test("formatHistoryPairBadge and formatHistoryTimestamp format compact labels", () => {
  const now = 1_700_000_000_000;
  assert.equal(formatHistoryPairBadge("en", "it"), "EN → IT");
  assert.equal(formatHistoryPairBadge("auto", "de"), "AUTO → DE");
  assert.equal(formatHistoryTimestamp(0, now), "");
  assert.equal(formatHistoryTimestamp(now - 10_000, now), "ora");
  assert.equal(formatHistoryTimestamp(now - 5 * 60_000, now), "5m");
  assert.equal(formatHistoryTimestamp(now - 3 * 3600_000, now), "3h");
  assert.equal(formatHistoryTimestamp(now - 26 * 3600_000, now), "ieri");
});
