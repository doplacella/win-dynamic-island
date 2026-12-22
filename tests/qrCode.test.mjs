import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  MAX_QR_BYTE_LENGTH,
  buildQrSvgPath,
  encodeQrMatrix,
} = require("../.tmp-tests/src/utils/qrCodeCore.js");

test("encodeQrMatrix selects expected ISO versions 1 through 6 for ECC M", () => {
  assert.equal(encodeQrMatrix("http://a.io").length, 21);          // V1 (11 B)
  assert.equal(encodeQrMatrix("http://192.168.1.5:8080").length, 25); // V2 (23 B)
  assert.equal(encodeQrMatrix("http://192.168.1.42:54321/s/a1b2c3d4").length, 29); // V3 (36 B)
  assert.equal(encodeQrMatrix("http://192.168.100.123:54321/s/0123456789abcdef").length, 33); // V4 (47 B)
  assert.equal(encodeQrMatrix("a".repeat(75)).length, 37);         // V5
  assert.equal(encodeQrMatrix("a".repeat(100)).length, 41);        // V6
});

test("encodeQrMatrix places valid finder patterns, separators, and dark module", () => {
  const mat = encodeQrMatrix("http://192.168.1.42:54321/s/0123456789abcdef");
  const n = mat.length;
  for (const [tr, tc] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    for (let dr = 0; dr < 7; dr++) {
      for (let dc = 0; dc < 7; dc++) {
        const expected =
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
        assert.equal(mat[tr + dr][tc + dc], expected);
      }
    }
  }
  // Dark module at (size - 8, 8)
  assert.equal(mat[n - 8][8], true);
});

test("encodeQrMatrix is deterministic and handles UTF-8 multibyte text", () => {
  const url = "http://192.168.1.12:49200/s/abcdef0123456789";
  assert.deepEqual(encodeQrMatrix(url), encodeQrMatrix(url));
  const utf8Mat = encodeQrMatrix("Ciao caffè è €");
  assert.equal(utf8Mat.length, 25); // 18 UTF-8 bytes -> V2
});

test("encodeQrMatrix throws clearly when payload exceeds 106 UTF-8 bytes", () => {
  assert.equal(MAX_QR_BYTE_LENGTH, 106);
  assert.doesNotThrow(() => encodeQrMatrix("x".repeat(106)));
  assert.throws(() => encodeQrMatrix("x".repeat(107)));
  assert.throws(() => encodeQrMatrix("€".repeat(36))); // 108 UTF-8 bytes
});

test("buildQrSvgPath produces valid single SVG path with quiet zone", () => {
  const mat = encodeQrMatrix("http://192.168.1.5:8080");
  const svg = buildQrSvgPath(mat, 4);
  assert.equal(svg.size, mat.length + 8);
  assert.ok(svg.path.startsWith("M"));
  assert.ok(svg.path.includes("h1v1h-1z"));
  const darkCount = mat.flat().filter(Boolean).length;
  const cmdCount = svg.path.split("z").length - 1;
  assert.equal(cmdCount, darkCount);
});
