import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  concatUint8,
  describeMediaError,
  describePlayError,
  extractAlignedMp3Chunk,
  findFirstMp3SyncOffset,
  getErrorName,
  getId3v2TagSize,
  getMp3FrameLength,
  isAbortError,
  isMp3ContentType,
  toExactArrayBuffer,
} = require("../.tmp-tests/src/utils/mp3FrameCore.js");

function makeMpegFrame(headerBytes, fillByte = 0x55) {
  const tmp = Uint8Array.from([headerBytes[0], headerBytes[1], headerBytes[2], headerBytes[3]]);
  const len = getMp3FrameLength(tmp, 0);
  assert.ok(len >= 4, `expected valid header, got len=${len}`);
  const out = new Uint8Array(len);
  out.set(tmp, 0);
  out.fill(fillByte, 4);
  return out;
}

// MPEG-1 Layer III, 128 kbps (brIdx=9), 44100 Hz (srIdx=0), pad=0 -> 417 bytes
const MP1_L3_128_44K = [0xff, 0xfb, 0x90, 0x00];
// MPEG-1 Layer III, 128 kbps (brIdx=9), 44100 Hz (srIdx=0), pad=1 -> 418 bytes
const MP1_L3_128_44K_PAD = [0xff, 0xfb, 0x92, 0x00];
// MPEG-1 Layer III, 128 kbps (brIdx=9), 48000 Hz (srIdx=1), pad=0 -> 384 bytes
const MP1_L3_128_48K = [0xff, 0xfb, 0x94, 0x00];
// MPEG-2 Layer III (ver=2 -> 0b10), 64 kbps (brIdx=8 -> 0x80), 24000 Hz (srIdx=1 -> 0x04), pad=0 -> 192 bytes
const MP2_L3_64_24K = [0xff, 0xf3, 0x84, 0x00];
// MPEG-1 Layer I (ver=3, lay=3 -> 0xfe), 128 kbps (brIdx=4 -> 0x40), 48000 Hz (srIdx=1 -> 0x04), pad=0 -> 128 bytes
const MP1_L1_128_48K = [0xff, 0xfe, 0x44, 0x00];

test("getMp3FrameLength computes MPEG-1/2 frame lengths and rejects invalid headers", () => {
  assert.equal(getMp3FrameLength(Uint8Array.from(MP1_L3_128_44K), 0), 417);
  assert.equal(getMp3FrameLength(Uint8Array.from(MP1_L3_128_44K_PAD), 0), 418);
  assert.equal(getMp3FrameLength(Uint8Array.from(MP1_L3_128_48K), 0), 384);
  assert.equal(getMp3FrameLength(Uint8Array.from(MP2_L3_64_24K), 0), 192);
  assert.equal(getMp3FrameLength(Uint8Array.from(MP1_L1_128_48K), 0), 128);

  // Truncated / negative offset / invalid sync / reserved version / reserved sample rate / free bitrate
  assert.equal(getMp3FrameLength(Uint8Array.from([0xff, 0xfb, 0x90]), 0), 0);
  assert.equal(getMp3FrameLength(Uint8Array.from(MP1_L3_128_44K), -1), 0);
  assert.equal(getMp3FrameLength(Uint8Array.from([0x00, 0xfb, 0x90, 0x00]), 0), 0);
  assert.equal(getMp3FrameLength(Uint8Array.from([0xff, 0xeb, 0x90, 0x00]), 0), 0); // ver=1 reserved
  assert.equal(getMp3FrameLength(Uint8Array.from([0xff, 0xfb, 0x0c, 0x00]), 0), 0); // brIdx=0, srIdx=3
  assert.equal(getMp3FrameLength(Uint8Array.from([0xff, 0xfb, 0xf0, 0x00]), 0), 0); // brIdx=15 invalid
});

test("getId3v2TagSize decodes synchsafe size and optional footer", () => {
  assert.equal(getId3v2TagSize(new Uint8Array(5), 0), -1);
  assert.equal(getId3v2TagSize(new Uint8Array(10), 0), 0);
  assert.equal(getId3v2TagSize(new Uint8Array(12), -1), -1);

  // Header "ID3", version 2.4.0, flags=0x00, synchsafe size = (1 << 7) | 5 = 133 -> total 143
  const tag = Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0x00, 0x00, 0x00, 0x01, 0x05]);
  assert.equal(getId3v2TagSize(tag, 0), 143);

  // Footer flag 0x10 adds 10 bytes -> 153
  const tagFooter = Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0x10, 0x00, 0x00, 0x01, 0x05]);
  assert.equal(getId3v2TagSize(tagFooter, 0), 153);
});

test("findFirstMp3SyncOffset skips noise and ID3v2 tags and requires consecutive frames", () => {
  const f1 = makeMpegFrame(MP1_L3_128_48K, 0x11);
  const f2 = makeMpegFrame(MP1_L3_128_48K, 0x22);
  const noise = Uint8Array.from([0x01, 0x02, 0x03, 0x04, 0x05]);

  // Complete ID3v2 tag (10 byte header + 16 byte payload) followed by noise + 2 frames
  const id3 = new Uint8Array(26);
  id3.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 16], 0);
  const stream = concatUint8(id3, concatUint8(noise, concatUint8(f1, f2)));
  assert.equal(findFirstMp3SyncOffset(stream), id3.length + noise.length);

  // Incomplete ID3v2 tag -> -1
  const truncatedId3 = Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 50, 0xaa, 0xbb]);
  assert.equal(findFirstMp3SyncOffset(truncatedId3), -1);

  // Single frame without confirmation header -> -1
  assert.equal(findFirstMp3SyncOffset(f1), -1);
});

test("concatUint8 and toExactArrayBuffer handle empty fast paths and sliced views", () => {
  const empty = new Uint8Array(0);
  const a = Uint8Array.from([1, 2, 3]);
  const b = Uint8Array.from([4, 5]);
  assert.equal(concatUint8(empty, b), b);
  assert.equal(concatUint8(a, empty), a);
  assert.deepEqual(Array.from(concatUint8(a, b)), [1, 2, 3, 4, 5]);

  const big = Uint8Array.from([9, 8, 7, 6, 5]);
  const view = big.subarray(1, 4);
  const exact = toExactArrayBuffer(view);
  assert.equal(exact.byteLength, 3);
  assert.deepEqual(Array.from(new Uint8Array(exact)), [8, 7, 6]);
  // Ensure copy is detached from source buffer mutations
  big[2] = 0;
  assert.equal(new Uint8Array(exact)[1], 7);
});

test("extractAlignedMp3Chunk emits whole frames meeting minBytes and preserves tail", () => {
  const f1 = makeMpegFrame(MP1_L3_128_48K, 0x10);
  const f2 = makeMpegFrame(MP1_L3_128_48K, 0x20);
  const f3 = makeMpegFrame(MP1_L3_128_48K, 0x30);
  const tail = Uint8Array.from([0xaa, 0xbb, 0xcc]);

  const buf = concatUint8(concatUint8(f1, f2), concatUint8(f3, tail));
  // Requesting more than total returns null
  assert.equal(extractAlignedMp3Chunk(buf, 5000), null);

  // Requesting 500 bytes must return f1 + f2 (768 bytes, 2 frames) and leave f3 + tail
  const res = extractAlignedMp3Chunk(buf, 500);
  assert.ok(res !== null);
  assert.equal(res.chunk.length, f1.length + f2.length);
  assert.equal(res.rest.length, f3.length + tail.length);
  assert.equal(res.chunk[4], 0x10);
  assert.equal(res.rest[4], 0x30);

  // Corrupted next-frame header stops before invalid frame
  const badNext = new Uint8Array(f2.length);
  badNext.fill(0x00);
  const broken = concatUint8(concatUint8(f1, f2), badNext);
  assert.equal(extractAlignedMp3Chunk(broken, 1000), null);
});

test("isMp3ContentType matches MP3 MIME variants case-insensitively", () => {
  assert.equal(isMp3ContentType("audio/mpeg"), true);
  assert.equal(isMp3ContentType("AUDIO/MP3; charset=utf-8"), true);
  assert.equal(isMp3ContentType("audio/x-mpeg"), true);
  assert.equal(isMp3ContentType("audio/aac"), false);
  assert.equal(isMp3ContentType("application/vnd.apple.mpegurl"), false);
  assert.equal(isMp3ContentType(""), false);
});

test("isAbortError, getErrorName, and describePlayError classify WebView2 errors", () => {
  const abortErr = { name: "AbortError", message: "aborted" };
  const notAllowed = { name: "NotAllowedError" };
  const notSupported = { name: "NotSupportedError" };
  const customErr = new Error("rete caduta");
  customErr.name = "NetworkError";

  assert.equal(isAbortError(abortErr), true);
  assert.equal(isAbortError(notAllowed), false);
  assert.equal(isAbortError(null), false);
  assert.equal(getErrorName(notAllowed), "NotAllowedError");
  assert.equal(getErrorName("string"), "");

  assert.equal(
    describePlayError(notAllowed),
    "autoplay bloccato da WebView2 (NotAllowedError)"
  );
  assert.equal(
    describePlayError(notSupported),
    "formato o sorgente non supportati (NotSupportedError)"
  );
  assert.equal(describePlayError(customErr), "NetworkError: rete caduta");
  assert.equal(describePlayError("fallback"), "fallback");
});

test("describeMediaError maps HTMLMediaElement codes with safe fallback", () => {
  assert.equal(describeMediaError(1), "riproduzione interrotta");
  assert.equal(describeMediaError(2), "errore di rete");
  assert.equal(describeMediaError(3), "errore di decodifica audio");
  assert.equal(describeMediaError(4), "formato o sorgente non supportati");
  assert.equal(describeMediaError(99), "connessione rifiutata o scaduta");
  assert.equal(describeMediaError(undefined), "connessione rifiutata o scaduta");
});
