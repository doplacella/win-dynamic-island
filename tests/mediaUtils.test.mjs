import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  formatTime,
  formatOffsetLabel,
  isHlsStreamUrl,
  isLegacyPlaylistUrl,
} = require("../.tmp-tests/src/components/plugins/media/mediaUtils.js");

test("formatTime formats MM:SS and clamps negatives", () => {
  assert.equal(formatTime(0), "0:00");
  assert.equal(formatTime(-5), "0:00");
  assert.equal(formatTime(65.9), "1:05");
  assert.equal(formatTime(600), "10:00");
});

test("formatOffsetLabel formats millisecond offsets", () => {
  assert.equal(formatOffsetLabel(0), "0.0s");
  assert.equal(formatOffsetLabel(1500), "+1.5s");
  assert.equal(formatOffsetLabel(-700), "-0.7s");
});

test("stream URL detectors separate HLS .m3u8 from legacy playlists", () => {
  assert.equal(isHlsStreamUrl("https://stream.example.com/live/playlist.m3u8?token=1"), true);
  assert.equal(isHlsStreamUrl("https://stream.example.com/radio.mp3"), false);
  assert.equal(isHlsStreamUrl(null), false);

  assert.equal(isLegacyPlaylistUrl("https://stream.example.com/live.pls"), true);
  assert.equal(isLegacyPlaylistUrl("https://stream.example.com/live.ASX"), true);
  assert.equal(isLegacyPlaylistUrl("https://stream.example.com/live.m3u8"), false);
});
