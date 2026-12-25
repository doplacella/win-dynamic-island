import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_NEWS_AUDIO_SOURCES,
  DEFAULT_NEWS_FEEDS,
  buildNewsPlaybackStation,
  computeFiniteAudioProgress,
  filterNewsArticles,
  formatAudioDuration,
  formatNewsRelativeTime,
  isValidNewsHttpUrl,
  makeNewsItemId,
  normalizeNewsPrefs,
  resolveFiniteSeekTargetSec,
} = require("../.tmp-tests/src/utils/newsCore.js");

test("default news feeds and audio sources cover Sky TG24, ANSA, RAI, Capital, and Radio Italia", () => {
  assert.ok(DEFAULT_NEWS_FEEDS.some((f) => f.url.includes("ansa.it") && f.enabled));
  assert.ok(DEFAULT_NEWS_FEEDS.some((f) => f.url.includes("tg24.sky.it") && f.enabled));
  assert.ok(DEFAULT_NEWS_FEEDS.some((f) => f.url.includes("rainews.it") && f.enabled));
  // Lowercase gr3.xml verified 200 OK (Gr3.xml returned 404)
  assert.ok(DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.url.endsWith("/gr3.xml")));
  assert.ok(!DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.url.endsWith("/Gr3.xml")));
  assert.ok(DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.id === "live-radio-capital" && a.kind === "live"));
  assert.ok(DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.id === "live-radio-italia" && a.kind === "live"));
  assert.ok(DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.id === "live-rai-radio1" && a.kind === "live"));
});

test("isValidNewsHttpUrl allows only valid http/https URLs", () => {
  assert.equal(isValidNewsHttpUrl("https://www.ansa.it/sito/ansait_rss.xml"), true);
  assert.equal(isValidNewsHttpUrl("http://icestreaming.rai.it/1.mp3"), true);
  assert.equal(isValidNewsHttpUrl("javascript:alert(1)"), false);
  assert.equal(isValidNewsHttpUrl("file:///C:/Windows/win.ini"), false);
  assert.equal(isValidNewsHttpUrl("https://example.com\nfoo"), false);
  assert.equal(isValidNewsHttpUrl("   "), false);
});

test("normalizeNewsPrefs filters invalid entries, deduplicates IDs, and clamps maxItemsPerFeed", () => {
  const fallback = normalizeNewsPrefs(null);
  assert.equal(fallback.feeds.length, DEFAULT_NEWS_FEEDS.length);
  assert.equal(fallback.audioSources.length, DEFAULT_NEWS_AUDIO_SOURCES.length);

  const custom = normalizeNewsPrefs({
    feeds: [
      { id: "f1", name: "Test RSS", url: "https://example.org/rss.xml", enabled: true },
      { id: "f1", name: "Duplicate", url: "https://example.org/dup.xml", enabled: true },
      { id: "bad", name: "Bad", url: "javascript:void(0)", enabled: true },
    ],
    audioSources: [
      { id: "a1", name: "Mio GR", url: "https://example.org/pod.xml", kind: "podcast", enabled: true },
      { id: "a2", name: "Live Test", url: "https://example.org/live.m3u8", kind: "live", accentHex: "invalid", enabled: false },
    ],
    maxItemsPerFeed: 99,
    showExcerpt: false,
  });
  assert.equal(custom.feeds.length, 1);
  assert.equal(custom.audioSources.length, 2);
  assert.equal(custom.audioSources[1].accentHex, "#0284c7");
  assert.equal(custom.maxItemsPerFeed, 12);
  assert.equal(custom.showExcerpt, false);
});

test("filterNewsArticles applies source filter and case-insensitive search", () => {
  const items = [
    { id: "1", sourceId: "ansa", sourceName: "ANSA", title: "Bilancio approvato", link: "https://ansa.it/1", summary: "Economia italiana", publishedUnix: 100 },
    { id: "2", sourceId: "sky", sourceName: "Sky TG24", title: "Meteo weekend", link: "https://sky.it/2", summary: "Pioggia al nord", publishedUnix: 200 },
  ];
  assert.deepEqual(filterNewsArticles(items, "all", "").map((i) => i.id), ["1", "2"]);
  assert.deepEqual(filterNewsArticles(items, "sky", "").map((i) => i.id), ["2"]);
  assert.deepEqual(filterNewsArticles(items, "all", "economia").map((i) => i.id), ["1"]);
});

test("formatNewsRelativeTime and formatAudioDuration format compact labels", () => {
  const now = 1_766_600_000;
  assert.equal(formatNewsRelativeTime(0, now), "");
  assert.equal(formatNewsRelativeTime(now - 20, now), "ora");
  assert.equal(formatNewsRelativeTime(now - 12 * 60, now), "12m");
  assert.equal(formatNewsRelativeTime(now - 4 * 3600, now), "4h");
  assert.equal(formatNewsRelativeTime(now - 30 * 3600, now), "ieri");
  assert.equal(formatNewsRelativeTime(now - 3 * 86400, now), "3g");

  assert.equal(formatAudioDuration(null), "");
  assert.equal(formatAudioDuration(0), "");
  assert.equal(formatAudioDuration(128), "2:08");
  assert.equal(formatAudioDuration(3605), "60:05");
});

test("buildNewsPlaybackStation resolves podcast enclosure and live URLs safely", () => {
  const pod = DEFAULT_NEWS_AUDIO_SOURCES.find((a) => a.id === "gr-sky-tg24");
  assert.equal(buildNewsPlaybackStation(pod, null), null);

  const builtPod = buildNewsPlaybackStation(pod, {
    sourceId: pod.id,
    sourceName: pod.name,
    title: "Edizione sera",
    audioUrl: "https://dts.podtrac.com/redirect.mp3/api.spreaker.com/download/episode/1/test.mp3",
    durationSecs: 120,
    publishedUnix: 100,
    mimeType: "audio/mpeg",
  });
  assert.ok(builtPod !== null);
  assert.equal(builtPod.id, "news:gr-sky-tg24");
  assert.equal(builtPod.isCustomStream, true);

  const live = DEFAULT_NEWS_AUDIO_SOURCES.find((a) => a.id === "live-radio-capital");
  const builtLive = buildNewsPlaybackStation(live, null);
  assert.ok(builtLive !== null);
  assert.equal(builtLive.streamUrl, live.url);
});

test("makeNewsItemId normalizes accented labels into safe slugs", () => {
  assert.equal(makeNewsItemId("feed", "ANSA Cronaca & Sport!"), "feed-ansa-cronaca-sport");
  assert.equal(makeNewsItemId("gr", "   "), "gr-custom");
});

test("computeFiniteAudioProgress clamps ranges and handles unknown or invalid durations", () => {
  assert.deepEqual(computeFiniteAudioProgress(-500, 120_000), {
    clampedPosMs: 0,
    elapsedSec: 0,
    remainingSec: 120,
    progressPct: 0,
  });
  assert.deepEqual(computeFiniteAudioProgress(30_000, 120_000), {
    clampedPosMs: 30_000,
    elapsedSec: 30,
    remainingSec: 90,
    progressPct: 25,
  });
  assert.deepEqual(computeFiniteAudioProgress(150_000, 120_000), {
    clampedPosMs: 120_000,
    elapsedSec: 120,
    remainingSec: 0,
    progressPct: 100,
  });
  assert.deepEqual(computeFiniteAudioProgress(15_400, 0), {
    clampedPosMs: 15_400,
    elapsedSec: 15,
    remainingSec: 0,
    progressPct: 0,
  });
  assert.deepEqual(computeFiniteAudioProgress(Number.NaN, Number.NaN), {
    clampedPosMs: 0,
    elapsedSec: 0,
    remainingSec: 0,
    progressPct: 0,
  });
});

test("resolveFiniteSeekTargetSec clamps ratio and respects seekableEndSec", () => {
  assert.equal(resolveFiniteSeekTargetSec(0.5, 0), null);
  assert.equal(resolveFiniteSeekTargetSec(Number.NaN, 120), null);
  assert.equal(resolveFiniteSeekTargetSec(-0.2, 120), 0);
  assert.equal(resolveFiniteSeekTargetSec(0.5, 120), 60);
  assert.equal(resolveFiniteSeekTargetSec(1.4, 120), 120);
  assert.equal(resolveFiniteSeekTargetSec(0.9, 120, 80), 80);
  assert.equal(resolveFiniteSeekTargetSec(0.5, 120, 80), 60);
});
