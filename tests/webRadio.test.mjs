import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_ITALIAN_RADIOS,
  DEFAULT_WEBRADIO_PREFS,
  normalizeStationName,
  mergeWebRadioPrefs,
  matchTvItaliaIcon,
  applyTvItaliaIconsToStations,
  buildStationFromCatalogItem,
  formatCatalogCacheAge,
  mergeBackgroundRadioUrls,
  isHttpsStreamUrl,
  isLoopbackStreamUrl,
  sanitizeFallbackUrls,
  filterHttpsRadioBrowserUrls,
  buildWaterfallCandidateQueue,
  enqueueHttpsFallbackUrls,
  prioritizeStreamUrlsHttpsFirst,
  enqueueFallbackUrlsHttpsFirst,
} = require("../.tmp-tests/src/utils/webRadioCore.js");

test("DEFAULT_ITALIAN_RADIOS has unique IDs and valid hex accent colors", () => {
  assert.ok(DEFAULT_ITALIAN_RADIOS.length >= 10);
  const ids = DEFAULT_ITALIAN_RADIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const station of DEFAULT_ITALIAN_RADIOS) {
    assert.match(station.accentHex, /^#[0-9a-f]{6}$/i);
    assert.ok(station.aliases.length > 0);
  }
  assert.equal(DEFAULT_WEBRADIO_PREFS.volumePercent, 75);
  assert.equal(DEFAULT_WEBRADIO_PREFS.stations, DEFAULT_ITALIAN_RADIOS);
});

test("normalizeStationName strips file extensions, punctuation, and uppercases", () => {
  assert.equal(normalizeStationName("RAI-Radio_1.png"), "rairadio1");
  assert.equal(normalizeStationName("RTL 102.5.svg"), "rtl1025");
  assert.equal(normalizeStationName("rds.webp"), "rds");
  assert.equal(normalizeStationName("m2o.jpeg"), "m2o");
  assert.equal(normalizeStationName("  Radio 105!  "), "radio105");
});

test("mergeWebRadioPrefs falls back cleanly on invalid payloads and non-finite volumes", () => {
  for (const bad of [null, undefined, "raw", 42, []]) {
    const merged = mergeWebRadioPrefs(bad);
    assert.equal(merged.volumePercent, 75);
    assert.deepEqual(merged.stations, DEFAULT_ITALIAN_RADIOS);
  }
  assert.equal(mergeWebRadioPrefs({ volumePercent: Number.NaN }).volumePercent, 75);
  assert.equal(mergeWebRadioPrefs({ volumePercent: Number.POSITIVE_INFINITY }).volumePercent, 75);
});

test("mergeWebRadioPrefs preserves order, clamps volume, deduplicates IDs, and restores built-in aliases", () => {
  const defaults = [
    {
      id: "alpha",
      name: "Radio Alpha",
      shortCode: "AL",
      accentHex: "#111111",
      streamUrl: "https://example.com/a.mp3",
      iconUrl: null,
      enabled: true,
      aliases: ["alpha", "radioalpha"],
    },
    {
      id: "beta",
      name: "Radio Beta",
      shortCode: "BT",
      accentHex: "#222222",
      streamUrl: "https://example.com/b.mp3",
      iconUrl: null,
      enabled: false,
      aliases: ["beta"],
    },
  ];

  const merged = mergeWebRadioPrefs(
    {
      volumePercent: 140,
      stations: [
        {
          id: "beta",
          name: "Beta Custom Name",
          shortCode: "BT",
          accentHex: "#333333",
          streamUrl: "https://example.com/b-hd.mp3",
          iconUrl: "https://example.com/b.svg",
          enabled: true,
          aliases: ["stale-alias"],
        },
        {
          id: "custom-fm",
          name: "Custom FM",
          shortCode: "CF",
          accentHex: "#444444",
          streamUrl: "https://example.com/c.m3u8",
          iconUrl: null,
          enabled: true,
          aliases: "invalid",
        },
        {
          id: "beta",
          name: "Duplicate Beta",
          shortCode: "BT",
          accentHex: "#999999",
          streamUrl: "https://example.com/dup.mp3",
          iconUrl: null,
          enabled: false,
          aliases: [],
        },
      ],
    },
    defaults
  );

  assert.equal(merged.volumePercent, 100);
  assert.deepEqual(
    merged.stations.map((s) => s.id),
    ["beta", "custom-fm", "alpha"]
  );
  assert.equal(merged.stations[0].name, "Beta Custom Name");
  assert.deepEqual(merged.stations[0].aliases, ["beta"]);
  assert.equal(merged.stations[1].isCustom, true);
  assert.deepEqual(merged.stations[1].aliases, []);
  assert.equal(merged.stations[2].id, "alpha");

  assert.equal(mergeWebRadioPrefs({ volumePercent: -5.6 }, defaults).volumePercent, 0);
  assert.equal(mergeWebRadioPrefs({ volumePercent: 62.7 }, defaults).volumePercent, 63);
});

test("matchTvItaliaIcon returns null for empty icon list or unmatched station", () => {
  const rtl = DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "rtl-1025");
  assert.equal(matchTvItaliaIcon(rtl, []), null);
  assert.equal(
    matchTvItaliaIcon(rtl, [
      { name: "unrelated.png", path: "radio/unrelated.png", url: "https://example.com/u.png" },
    ]),
    null
  );
});

test("matchTvItaliaIcon blocks non-radio false positives on RAI stations and matches radio logo", () => {
  const rai1 = DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "rai-radio-1");
  const tvIconOnly = [
    { name: "rai-1.png", path: "tv/rai-1.png", url: "https://example.com/rai1-tv.png" },
  ];
  assert.equal(matchTvItaliaIcon(rai1, tvIconOnly), null);

  // Anche con un alias ambiguo "rai1", la penalità (-80 senza "radio" e -18 per "tv") scarta il logo TV
  const raiWithAmbiguousAlias = { ...rai1, aliases: ["rai1", ...rai1.aliases] };
  assert.equal(matchTvItaliaIcon(raiWithAmbiguousAlias, tvIconOnly), null);

  const mixed = [
    ...tvIconOnly,
    { name: "rai-radio-1.png", path: "tv/rai-radio-1.png", url: "https://example.com/rai1-r-tv.png" },
    { name: "rai-radio-1.svg", path: "radio/logos/rai-radio-1.svg", url: "https://example.com/rai1-radio.svg" },
  ];
  assert.equal(matchTvItaliaIcon(rai1, mixed), "https://example.com/rai1-radio.svg");
});

test("matchTvItaliaIcon prefers radio SVG logos over social and TV variants", () => {
  const rtl = DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "rtl-1025");
  const icons = [
    { name: "rtl-102.5.png", path: "tv/social/rtl-102.5.png", url: "https://example.com/rtl-social.png" },
    { name: "rtl-102.5.png", path: "radio/rtl-102.5.png", url: "https://example.com/rtl-radio.png" },
    { name: "rtl-102.5.svg", path: "radio/logos/rtl-102.5.svg", url: "https://example.com/rtl-logo.svg" },
  ];
  assert.equal(matchTvItaliaIcon(rtl, icons), "https://example.com/rtl-logo.svg");

  const rds = DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "rds");
  assert.equal(
    matchTvItaliaIcon(rds, [
      { name: "rds-logo.png", path: "radio/rds-logo.png", url: "https://example.com/rds.png" },
    ]),
    "https://example.com/rds.png"
  );
});

test("applyTvItaliaIconsToStations respects overwriteExisting and counts matched entries", () => {
  const stations = [
    { ...DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "rtl-1025"), iconUrl: "https://existing.example/rtl.png" },
    { ...DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "rds"), iconUrl: "   " },
    { ...DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "radio-deejay"), iconUrl: null },
  ];
  const icons = [
    { name: "rtl-102.5.svg", path: "radio/rtl-102.5.svg", url: "https://new.example/rtl.svg" },
    { name: "rds.svg", path: "radio/rds.svg", url: "https://new.example/rds.svg" },
  ];

  const keepExisting = applyTvItaliaIconsToStations(stations, icons, false);
  assert.equal(keepExisting.matchedCount, 1);
  assert.equal(keepExisting.updated[0].iconUrl, "https://existing.example/rtl.png");
  assert.equal(keepExisting.updated[1].iconUrl, "https://new.example/rds.svg");
  assert.equal(keepExisting.updated[2].iconUrl, null);

  const overwrite = applyTvItaliaIconsToStations(stations, icons, true);
  assert.equal(overwrite.matchedCount, 2);
  assert.equal(overwrite.updated[0].iconUrl, "https://new.example/rtl.svg");
  assert.equal(overwrite.updated[1].iconUrl, "https://new.example/rds.svg");
  assert.equal(overwrite.updated[2].iconUrl, null);
});


test("mergeBackgroundRadioUrls fills empty URLs and protects manual custom streams", () => {
  const stations = [
    { ...DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "radio-deejay"), streamUrl: "" },
    { ...DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "virgin-radio"), streamUrl: "https://custom.example/virgin.mp3", isCustomStream: true },
    { ...DEFAULT_ITALIAN_RADIOS.find((s) => s.id === "r101"), streamUrl: "https://old.example/r101.mp3", isCustomStream: false },
  ];
  const matches = [
    { stationId: "radio-deejay", urlResolved: "https://new.example/dj.mp3" },
    { stationId: "virgin-radio", urlResolved: "https://dir.example/virgin.mp3" },
    { stationId: "r101", urlResolved: "https://dir.example/r101.mp3" },
  ];

  const bgOnly = mergeBackgroundRadioUrls(stations, matches, true);
  assert.equal(bgOnly.updatedCount, 1);
  assert.equal(bgOnly.skippedCustomCount, 0);
  assert.equal(bgOnly.updated[0].streamUrl, "https://new.example/dj.mp3");
  assert.equal(bgOnly.updated[1].streamUrl, "https://custom.example/virgin.mp3");
  assert.equal(bgOnly.updated[2].streamUrl, "https://old.example/r101.mp3");

  const manualRefresh = mergeBackgroundRadioUrls(stations, matches, false);
  assert.equal(manualRefresh.updatedCount, 2);
  assert.equal(manualRefresh.skippedCustomCount, 1);
  assert.equal(manualRefresh.updated[0].streamUrl, "https://new.example/dj.mp3");
  assert.equal(manualRefresh.updated[1].streamUrl, "https://custom.example/virgin.mp3");
  assert.equal(manualRefresh.updated[2].streamUrl, "https://dir.example/r101.mp3");
});

test("formatCatalogCacheAge formats Italian relative cache ages cleanly", () => {
  const now = 1_000_000;
  assert.equal(formatCatalogCacheAge(0, now), "mai");
  assert.equal(formatCatalogCacheAge(now - 20, now), "adesso");
  assert.equal(formatCatalogCacheAge(now - 12 * 60, now), "12 min fa");
  assert.equal(formatCatalogCacheAge(now - 5 * 3600, now), "5 h fa");
  assert.equal(formatCatalogCacheAge(now - 72 * 3600, now), "3 g fa");
});

test("buildStationFromCatalogItem builds custom station with TVITALIA fallback icon", () => {
  const icons = [
    { name: "rds.svg", path: "radio/rds.svg", url: "https://tvitalia.example/rds.svg" },
  ];
  const created = buildStationFromCatalogItem(
    { name: "RDS", streamUrl: "https://icstream.rds.radio/rds", favicon: null },
    3,
    icons,
    123456
  );
  assert.ok(created.id.startsWith("rb-rds-"));
  assert.equal(created.isCustom, true);
  assert.equal(created.isCustomStream, false);
  assert.equal(created.enabled, true);
  assert.equal(created.iconUrl, "https://tvitalia.example/rds.svg");

  const withFavicon = buildStationFromCatalogItem(
    { name: "Rock FM", streamUrl: "https://rock.example/live.mp3", favicon: "https://rock.example/logo.png" },
    0,
    icons,
    123456
  );
  assert.equal(withFavicon.shortCode, "RF");
  assert.equal(withFavicon.iconUrl, "https://rock.example/logo.png");
});

test("filterHttpsRadioBrowserUrls keeps only non-loopback HTTPS URLs deduplicated case-insensitively", () => {
  assert.equal(isLoopbackStreamUrl("http://127.0.0.1:41234/stream"), true);
  assert.equal(isLoopbackStreamUrl("https://localhost/stream"), true);
  assert.equal(isHttpsStreamUrl("https://cdn.example/live.mp3"), true);
  assert.equal(isHttpsStreamUrl("HTTPS://cdn.example/live.mp3"), true);
  assert.equal(isHttpsStreamUrl("http://legacy.example/live.mp3"), false);
  assert.equal(isHttpsStreamUrl("https://127.0.0.1:8080/live.mp3"), false);

  const filtered = filterHttpsRadioBrowserUrls([
    "http://legacy.example/a.mp3",
    " https://cdn.example/a.mp3 ",
    "https://CDN.EXAMPLE/a.mp3",
    "https://localhost:3000/loop.mp3",
    "ftp://other.example/f.mp3",
    null,
    undefined,
    "",
    "HTTPS://backup.example/b.aac",
  ]);
  assert.deepEqual(filtered, [
    "https://cdn.example/a.mp3",
    "HTTPS://backup.example/b.aac",
  ]);
});

test("buildWaterfallCandidateQueue orders primary, static fallbacks, and HTTPS Radio-Browser URLs", () => {
  const queue = buildWaterfallCandidateQueue(
    "https://primary.example/live.mp3",
    [
      "https://mirror1.example/live.mp3",
      "http://mirror-static.example/live.mp3",
      "https://PRIMARY.EXAMPLE/live.mp3",
      "http://127.0.0.1:9999/skip",
    ],
    [
      "http://rb-http-only.example/live.mp3",
      "https://mirror1.example/live.mp3",
      "https://rb1.example/live.mp3",
      "https://rb2.example/live.m3u8",
    ],
    ["https://rb2.example/live.m3u8"]
  );

  assert.deepEqual(queue, [
    "https://primary.example/live.mp3",
    "https://mirror1.example/live.mp3",
    "http://mirror-static.example/live.mp3",
    "https://rb1.example/live.mp3",
  ]);
});

test("enqueueHttpsFallbackUrls appends only untried HTTPS URLs without duplicates", () => {
  const res = enqueueHttpsFallbackUrls(
    ["https://mirror1.example/live.mp3"],
    [
      "http://skip-http.example/live.mp3",
      "https://mirror1.example/live.mp3",
      "https://already-tried.example/live.mp3",
      "https://new-https.example/live.mp3",
    ],
    ["https://ALREADY-TRIED.EXAMPLE/live.mp3"]
  );

  assert.equal(res.addedCount, 1);
  assert.deepEqual(res.nextQueue, [
    "https://mirror1.example/live.mp3",
    "https://new-https.example/live.mp3",
  ]);
});

test("mergeWebRadioPrefs preserves fallbackUrls and mergeBackgroundRadioUrls respects httpsOnly", () => {
  const defaults = [
    {
      id: "r-test",
      name: "Radio Test",
      shortCode: "RT",
      accentHex: "#0054a6",
      streamUrl: "https://main.example/live.mp3",
      fallbackUrls: ["https://def-mirror.example/live.mp3"],
      iconUrl: null,
      enabled: true,
      aliases: ["radiotest"],
    },
  ];
  const merged = mergeWebRadioPrefs(
    {
      volumePercent: 75,
      stations: [
        {
          id: "r-test",
          name: "Radio Test",
          shortCode: "RT",
          accentHex: "#0054a6",
          streamUrl: "https://main.example/live.mp3",
          iconUrl: null,
          enabled: true,
          aliases: [],
        },
      ],
    },
    defaults
  );
  assert.deepEqual(merged.stations[0].fallbackUrls, ["https://def-mirror.example/live.mp3"]);
  assert.deepEqual(sanitizeFallbackUrls([" https://a.example/1 ", "http://127.0.0.1/x", "bad"]), [
    "https://a.example/1",
  ]);

  const emptyStations = [
    { ...defaults[0], streamUrl: "" },
  ];
  const httpOnlyMatch = [{ stationId: "r-test", urlResolved: "http://plain.example/live.mp3" }];
  assert.equal(mergeBackgroundRadioUrls(emptyStations, httpOnlyMatch, true, true).updatedCount, 0);
  assert.equal(mergeBackgroundRadioUrls(emptyStations, httpOnlyMatch, true, false).updatedCount, 1);
});

test("prioritizeStreamUrlsHttpsFirst ranks HTTPS ahead of HTTP and rejects loopback/invalid URLs", () => {
  const res = prioritizeStreamUrlsHttpsFirst([
    "http://plain-1.example/live.mp3",
    "https://secure-1.example/live.mp3",
    "http://127.0.0.1:8080/local.mp3",
    "ftp://bad.example/live.mp3",
    "HTTPS://SECURE-1.EXAMPLE/live.mp3",
    "https://secure-2.example/live.m3u8",
    "HTTP://PLAIN-1.EXAMPLE/live.mp3",
    "http://plain-2.example/live.aac",
  ]);
  assert.deepEqual(res, [
    "https://secure-1.example/live.mp3",
    "https://secure-2.example/live.m3u8",
    "http://plain-1.example/live.mp3",
    "http://plain-2.example/live.aac",
  ]);
});

test("enqueueFallbackUrlsHttpsFirst appends untried HTTPS first then HTTP without duplicates", () => {
  const res = enqueueFallbackUrlsHttpsFirst(
    ["https://main.example/live.mp3"],
    [
      "http://http-fb.example/live.mp3",
      "https://main.example/live.mp3",
      "https://tried.example/live.mp3",
      "https://new-https.example/live.mp3",
    ],
    ["https://TRIED.EXAMPLE/live.mp3"]
  );
  assert.equal(res.addedCount, 2);
  assert.deepEqual(res.nextQueue, [
    "https://main.example/live.mp3",
    "https://new-https.example/live.mp3",
    "http://http-fb.example/live.mp3",
  ]);
});
