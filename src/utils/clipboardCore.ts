export type ClipboardFilterId = "all" | "text" | "url" | "image" | "sensitive";

export type ClipboardSensitivityKind =
  | "otp"
  | "api_key"
  | "token"
  | "password"
  | "card"
  | null;

export interface ClipboardFilterableItem {
  id: string;
  itemType?: "text" | "image";
  text: string;
  preview: string;
  isUrl: boolean;
}

const OTP_KEYWORD_RE =
  /\b(?:otp|2fa|totp|mfa|codice|code|verifica|verification|pin|passcode|security)\b/i;

const API_KEY_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/,
  /\bGOCSPX-[A-Za-z0-9_-]{16,}\b/,
];

const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,}\b/;
const BEARER_RE = /^Bearer\s+[A-Za-z0-9._~+/=-]{20,}$/i;
const PASSWORD_ASSIGN_RE =
  /\b(?:password|passwd|pwd|passphrase)\s*[:=]\s*(\S{4,})/i;
const CARD_CANDIDATE_RE = /^(?:\d[ -]?){13,19}$/;

function passesLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum > 0 && sum % 10 === 0;
}

export function detectSensitiveClipboardText(
  rawText: string
): ClipboardSensitivityKind {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  for (const pat of API_KEY_PATTERNS) {
    if (pat.test(trimmed)) return "api_key";
  }

  if (JWT_RE.test(trimmed) || BEARER_RE.test(trimmed)) {
    return "token";
  }

  if (trimmed.length <= 240 && PASSWORD_ASSIGN_RE.test(trimmed)) {
    return "password";
  }

  // Carta di pagamento solo se supera la verifica di Luhn (evita falsi positivi su codici tracking)
  if (CARD_CANDIDATE_RE.test(trimmed)) {
    const digits = trimmed.replace(/[ -]/g, "");
    if (passesLuhn(digits)) {
      return "card";
    }
  }

  // OTP standalone: 6-8 cifre oppure 3+3 cifre con spazio/trattino (esclude anni a 4 cifre come 2026)
  if (/^\d{6,8}$/.test(trimmed) || /^\d{3}[\s-]\d{3}$/.test(trimmed)) {
    return "otp";
  }

  // OTP con etichetta testuale esplicita (ammette anche codici a 4-5 cifre)
  if (
    trimmed.length <= 96 &&
    OTP_KEYWORD_RE.test(trimmed) &&
    /(?:^|[^\d])\d{4,8}(?:[^\d]|$)/.test(trimmed)
  ) {
    return "otp";
  }

  return null;
}

export function getSensitiveBadgeLabel(kind: ClipboardSensitivityKind): string {
  switch (kind) {
    case "otp":
      return "OTP";
    case "api_key":
      return "KEY";
    case "token":
      return "TOKEN";
    case "password":
      return "PASS";
    case "card":
      return "CARTA";
    default:
      return "";
  }
}

export function maskSensitivePreview(
  rawText: string,
  kind: ClipboardSensitivityKind
): string {
  if (!kind) return rawText;
  const trimmed = rawText.trim();

  switch (kind) {
    case "otp":
      return "••••••";
    case "card": {
      const digits = trimmed.replace(/\D/g, "");
      const last4 = digits.slice(-4);
      return last4 ? `•••• •••• •••• ${last4}` : "•••• •••• •••• ••••";
    }
    case "password":
      return trimmed.replace(
        /\b(password|passwd|pwd|passphrase)(\s*[:=]\s*)\S+/gi,
        "$1$2••••••••"
      );
    case "api_key":
    case "token": {
      if (trimmed.includes("PRIVATE KEY")) {
        return "-----PRIVATE KEY NASCOSTA-----";
      }
      if (trimmed.length <= 12) return "••••••••";
      return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
    }
  }
}

export function filterClipboardItems<T extends ClipboardFilterableItem>(
  items: readonly T[],
  filter: ClipboardFilterId,
  rawQuery: string,
  sensitivityMap: ReadonlyMap<string, ClipboardSensitivityKind>
): T[] {
  const q = rawQuery.trim().toLowerCase();

  return items.filter((item) => {
    const isImage = item.itemType === "image";
    const kind = isImage ? null : sensitivityMap.get(item.id) ?? null;

    if (filter === "image" && !isImage) return false;
    if (filter === "url" && (isImage || !item.isUrl)) return false;
    if (filter === "text" && (isImage || item.isUrl)) return false;
    if (filter === "sensitive" && !kind) return false;

    if (!q) return true;

    if (isImage) {
      return (
        "immagine".includes(q) ||
        "img".includes(q) ||
        item.preview.toLowerCase().includes(q)
      );
    }

    if (kind) {
      const label = getSensitiveBadgeLabel(kind).toLowerCase();
      return label.includes(q) || kind.includes(q) || "sensibile".includes(q);
    }

    return item.text.toLowerCase().includes(q);
  });
}

export function findExpiredSensitiveItemIds<
  T extends ClipboardFilterableItem & { pinned: boolean; copiedAtUnix: number }
>(
  items: readonly T[],
  nowUnixSec: number,
  ttlMinutes: number,
  sensitivityMap: ReadonlyMap<string, ClipboardSensitivityKind>
): string[] {
  if (!Number.isFinite(ttlMinutes) || ttlMinutes <= 0) return [];
  const maxAgeSec = ttlMinutes * 60;
  const expired: string[] = [];
  for (const item of items) {
    if (item.pinned || item.itemType === "image") continue;
    if (!sensitivityMap.get(item.id)) continue;
    if (
      Number.isFinite(item.copiedAtUnix) &&
      nowUnixSec - item.copiedAtUnix >= maxAgeSec
    ) {
      expired.push(item.id);
    }
  }
  return expired;
}
