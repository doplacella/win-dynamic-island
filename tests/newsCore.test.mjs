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
  isSquarePhotoLogoUrl,
  isValidNewsHttpUrl,
  makeNewsItemId,
  normalizeNewsPrefs,
  resolveFiniteSeekTargetSec,
  resolveNewsSourceLogoCandidates,
  resolveNewsSourceLogoUrl,
} = require("../.tmp-tests/src/utils/newsCore.js");

test("default news feeds and audio sources include only GR on-demand feeds", () => {
  assert.ok(DEFAULT_NEWS_FEEDS.some((f) => f.url.includes("ansa.it") && f.enabled));
  assert.ok(DEFAULT_NEWS_FEEDS.some((f) => f.url.includes("tg24.sky.it") && f.enabled));
  assert.ok(DEFAULT_NEWS_FEEDS.some((f) => f.url.includes("rainews.it") && f.enabled));
  assert.equal(DEFAULT_NEWS_AUDIO_SOURCES.length, 5);
  assert.ok(DEFAULT_NEWS_AUDIO_SOURCES.every((a) => a.kind === "podcast"));
  // Lowercase gr3.xml verified 200 OK (Gr3.xml returned 404)
  assert.ok(DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.url.endsWith("/gr3.xml")));
  assert.ok(!DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.url.endsWith("/Gr3.xml")));
  assert.ok(!DEFAULT_NEWS_AUDIO_SOURCES.some((a) => a.id.startsWith("live-")));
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
      { id: "a1", name: "Mio GR", url: "https://example.org/pod.xml", kind: "podcast", accentHex: "invalid", enabled: true },
      { id: "a2", name: "Live Legacy", url: "https://example.org/live.m3u8", kind: "live", enabled: true },
    ],
    maxItemsPerFeed: 99,
    showExcerpt: false,
  });
  assert.equal(custom.feeds.length, 1);
  assert.equal(custom.audioSources.length, 1);
  assert.equal(custom.audioSources[0].id, "a1");
  assert.equal(custom.audioSources[0].kind, "podcast");
  assert.equal(custom.audioSources[0].accentHex, "#0284c7");
  assert.equal(custom.maxItemsPerFeed, 12);
  assert.equal(custom.showExcerpt, false);

  const onlyLiveLegacy = normalizeNewsPrefs({
    audioSources: [
      { id: "live-radio-capital", name: "Radio Capital", url: "https://example.org/cap.m3u8", kind: "live", enabled: true },
    ],
  });
  assert.equal(onlyLiveLegacy.audioSources.length, DEFAULT_NEWS_AUDIO_SOURCES.length);
  assert.ok(onlyLiveLegacy.audioSources.every((a) => a.kind === "podcast"));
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

test("buildNewsPlaybackStation resolves GR podcast enclosures safely", () => {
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
  assert.equal(builtPod.shortCode, "SKY");
  assert.deepEqual(builtPod.aliases, []);
  assert.equal(builtPod.isCustomStream, true);

  const gr1 = DEFAULT_NEWS_AUDIO_SOURCES.find((a) => a.id === "gr-rai-1");
  assert.equal(buildNewsPlaybackStation(gr1, {
    sourceId: gr1.id,
    sourceName: gr1.name,
    title: "GR1",
    audioUrl: "javascript:alert(1)",
    durationSecs: 60,
    publishedUnix: 100,
    mimeType: "audio/mpeg",
  }), null);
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

test("resolveNewsSourceLogoCandidates prioritizes podcast covers, radio stations, and curated TVITALIA hints", () => {
  const tvItalia = [
    { name: "italia1.png", path: "TVL/italia1.png", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/TVL/italia1.png" },
    { name: "radioitaliatv.png", path: "TVL/radioitaliatv.png", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/TVL/radioitaliatv.png" },
    { name: "italia.jpg", path: "RDL/italia.jpg", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/RDL/italia.jpg" },
    { name: "radiocapitaltv.png", path: "TVL/radiocapitaltv.png", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/TVL/radiocapitaltv.png" },
    { name: "capital.jpg", path: "RDL/capital.jpg", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/RDL/capital.jpg" },
    { name: "skytg24.png", path: "TVL/skytg24.png", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/TVL/skytg24.png" },
    { name: "rai1.png", path: "TVL/rai1.png", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/TVL/rai1.png" },
    { name: "radio24.png", path: "RDL/radio24.png", url: "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/RDL/radio24.png" },
  ];

  const skyPod = DEFAULT_NEWS_AUDIO_SOURCES.find((a) => a.id === "gr-sky-tg24");
  const skyEp = {
    sourceId: skyPod.id,
    sourceName: skyPod.name,
    title: "Sky TG24",
    audioUrl: "https://example.org/sky.mp3",
    durationSecs: 120,
    publishedUnix: 100,
    mimeType: "audio/mpeg",
    imageUrl: "https://d3wo5wojvuv7l.cloudfront.net/sky-cover.jpg",
  };
  assert.deepEqual(
    resolveNewsSourceLogoCandidates(skyPod, skyEp, tvItalia, []),
    [
      "https://d3wo5wojvuv7l.cloudfront.net/sky-cover.jpg",
      "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/TVL/skytg24.png",
    ]
  );

  // RAI GR1 falls back to TVL/rai1.png when episode cover is absent
  const gr1 = DEFAULT_NEWS_AUDIO_SOURCES.find((a) => a.id === "gr-rai-1");
  assert.equal(
    resolveNewsSourceLogoUrl(gr1, null, tvItalia, []),
    "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/TVL/rai1.png"
  );

  // Custom GR source reuses matching Web Radio station icon by normalized name
  assert.equal(
    resolveNewsSourceLogoUrl(
      { id: "gr-r24", name: "Radio 24", shortLabel: "24", kind: "podcast", url: "https://example.org/24.xml", accentHex: "#059669", enabled: true },
      null,
      tvItalia,
      [
        { id: "radio-24", name: "Radio 24", shortCode: "24", accentHex: "#059669", streamUrl: "", iconUrl: "https://custom.example.org/r24.png", enabled: true, aliases: [] },
      ]
    ),
    "https://custom.example.org/r24.png"
  );

  // Custom GR source matches exact TVITALIA stem preferring RDL/
  assert.equal(
    resolveNewsSourceLogoUrl(
      { id: "gr-r24", name: "Radio 24", shortLabel: "24", kind: "podcast", url: "https://example.org/24.xml", accentHex: "#059669", enabled: true },
      null,
      tvItalia,
      []
    ),
    "https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/main/RDL/radio24.png"
  );
});

test("isSquarePhotoLogoUrl and buildNewsPlaybackStation handle logo formats and invalid icon URLs", () => {
  assert.equal(isSquarePhotoLogoUrl("https://cdn.example.org/cover.jpg"), true);
  assert.equal(isSquarePhotoLogoUrl("https://cdn.example.org/cover.JPEG?w=200"), true);
  assert.equal(isSquarePhotoLogoUrl("https://cdn.example.org/logo.png"), false);
  assert.equal(isSquarePhotoLogoUrl("https://cdn.example.org/logo.svg"), false);

  const pod = DEFAULT_NEWS_AUDIO_SOURCES.find((a) => a.id === "gr-sky-tg24");
  const ep = {
    sourceId: pod.id,
    sourceName: pod.name,
    title: "Edizione mattina",
    audioUrl: "https://dts.podtrac.com/redirect.mp3/api.spreaker.com/download/episode/2/tg24.mp3",
    durationSecs: 120,
    publishedUnix: 100,
    mimeType: "audio/mpeg",
  };
  assert.equal(
    buildNewsPlaybackStation(pod, ep, "https://cdn.example.org/sky.jpg").iconUrl,
    "https://cdn.example.org/sky.jpg"
  );
  assert.equal(buildNewsPlaybackStation(pod, ep, "javascript:alert(1)").iconUrl, null);
});
