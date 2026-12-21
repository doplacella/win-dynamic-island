import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  detectSensitiveClipboardText,
  filterClipboardItems,
  findExpiredSensitiveItemIds,
  getSensitiveBadgeLabel,
  maskSensitivePreview,
} = require("../.tmp-tests/src/utils/clipboardCore.js");

test("detectSensitiveClipboardText recognizes OTPs without flagging plain years", () => {
  assert.equal(detectSensitiveClipboardText("482910"), "otp");
  assert.equal(detectSensitiveClipboardText("482 910"), "otp");
  assert.equal(detectSensitiveClipboardText("482-910"), "otp");
  assert.equal(detectSensitiveClipboardText("Codice verifica: 1234"), "otp");
  assert.equal(detectSensitiveClipboardText("2026"), null);
  assert.equal(detectSensitiveClipboardText("1999"), null);
  assert.equal(detectSensitiveClipboardText("Ciao mondo"), null);
});

test("detectSensitiveClipboardText detects API keys, tokens, passwords, and Luhn cards", () => {
  assert.equal(
    detectSensitiveClipboardText("sk-1234567890abcdefghijklmnop"),
    "api_key"
  );
  assert.equal(
    detectSensitiveClipboardText("GOCSPX-abcdef1234567890XYZ"),
    "api_key"
  );
  assert.equal(
    detectSensitiveClipboardText(
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
    ),
    "token"
  );
  assert.equal(
    detectSensitiveClipboardText("Bearer abcdefghijklmnopqrstuvwxyz123456"),
    "token"
  );
  assert.equal(
    detectSensitiveClipboardText("password: SuperSecretValue!"),
    "password"
  );
  // Luhn-valid Visa test number vs invalid number
  assert.equal(detectSensitiveClipboardText("4532 0151 1283 0366"), "card");
  assert.equal(detectSensitiveClipboardText("4532 0151 1283 0367"), null);
});

test("maskSensitivePreview obscures secret content cleanly", () => {
  assert.equal(maskSensitivePreview("482910", "otp"), "••••••");
  assert.equal(
    maskSensitivePreview("4532 0151 1283 0366", "card"),
    "•••• •••• •••• 0366"
  );
  assert.equal(
    maskSensitivePreview("password=MySecret123", "password"),
    "password=••••••••"
  );
  assert.equal(
    maskSensitivePreview("sk-1234567890abcdefghijZ9", "api_key"),
    "sk-1••••••••ijZ9"
  );
  assert.equal(getSensitiveBadgeLabel("api_key"), "KEY");
  assert.equal(getSensitiveBadgeLabel("otp"), "OTP");
});

test("filterClipboardItems filters by category and protects masked raw text from plain search", () => {
  const items = [
    { id: "1", itemType: "text", text: "Appunto riunione", preview: "Appunto riunione", isUrl: false },
    { id: "2", itemType: "text", text: "https://example.com", preview: "https://example.com", isUrl: true },
    { id: "3", itemType: "image", text: "", preview: "Screenshot 1200x800", isUrl: false },
    { id: "4", itemType: "text", text: "987654", preview: "987654", isUrl: false },
  ];
  const sens = new Map(
    items.map((it) => [it.id, it.itemType === "image" ? null : detectSensitiveClipboardText(it.text)])
  );

  assert.deepEqual(
    filterClipboardItems(items, "all", "", sens).map((i) => i.id),
    ["1", "2", "3", "4"]
  );
  assert.deepEqual(
    filterClipboardItems(items, "text", "", sens).map((i) => i.id),
    ["1", "4"]
  );
  assert.deepEqual(
    filterClipboardItems(items, "url", "", sens).map((i) => i.id),
    ["2"]
  );
  assert.deepEqual(
    filterClipboardItems(items, "image", "", sens).map((i) => i.id),
    ["3"]
  );
  assert.deepEqual(
    filterClipboardItems(items, "sensitive", "", sens).map((i) => i.id),
    ["4"]
  );
  // Searching "otp" matches sensitive OTP entry, while searching digits doesn't leak masked code
  assert.deepEqual(
    filterClipboardItems(items, "all", "otp", sens).map((i) => i.id),
    ["4"]
  );
  assert.deepEqual(
    filterClipboardItems(items, "all", "9876", sens).map((i) => i.id),
    []
  );
});

test("findExpiredSensitiveItemIds removes only unpinned expired sensitive text entries", () => {
  const nowSec = 2_000;
  const items = [
    { id: "old-otp", itemType: "text", text: "123456", preview: "123456", isUrl: false, pinned: false, copiedAtUnix: nowSec - 600 },
    { id: "pinned-otp", itemType: "text", text: "654321", preview: "654321", isUrl: false, pinned: true, copiedAtUnix: nowSec - 900 },
    { id: "fresh-otp", itemType: "text", text: "112233", preview: "112233", isUrl: false, pinned: false, copiedAtUnix: nowSec - 30 },
    { id: "old-plain", itemType: "text", text: "Ciao", preview: "Ciao", isUrl: false, pinned: false, copiedAtUnix: nowSec - 900 },
    { id: "old-img", itemType: "image", text: "", preview: "Img", isUrl: false, pinned: false, copiedAtUnix: nowSec - 900 },
  ];
  const sens = new Map(
    items.map((it) => [it.id, it.itemType === "image" ? null : detectSensitiveClipboardText(it.text)])
  );

  assert.deepEqual(findExpiredSensitiveItemIds(items, nowSec, 0, sens), []);
  assert.deepEqual(findExpiredSensitiveItemIds(items, nowSec, 5, sens), ["old-otp"]);
  assert.deepEqual(findExpiredSensitiveItemIds(items, nowSec, 15, sens), []);
});
