const MPEG1_L1_BR = [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0];
const MPEG1_L2_BR = [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0];
const MPEG1_L3_BR = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const MPEG2_L1_BR = [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0];
const MPEG2_L23_BR = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const MPEG_SR: Record<number, readonly [number, number, number]> = {
  3: [44100, 48000, 32000],
  2: [22050, 24000, 16000],
  0: [11025, 12000, 8000],
};

export function getMp3FrameLength(buf: Uint8Array, pos: number): number {
  if (pos < 0 || pos + 4 > buf.length) return 0;
  const b0 = buf[pos];
  const b1 = buf[pos + 1];
  const b2 = buf[pos + 2];
  if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return 0;
  const ver = (b1 >> 3) & 0x03;
  const lay = (b1 >> 1) & 0x03;
  const brIdx = (b2 >> 4) & 0x0f;
  const srIdx = (b2 >> 2) & 0x03;
  const pad = (b2 >> 1) & 0x01;
  if (ver === 1 || lay === 0 || brIdx === 0 || brIdx === 15 || srIdx === 3) return 0;
  const srTable = MPEG_SR[ver];
  if (!srTable) return 0;
  const sr = srTable[srIdx];
  let br = 0;
  if (ver === 3) {
    br = lay === 3 ? MPEG1_L1_BR[brIdx] : lay === 2 ? MPEG1_L2_BR[brIdx] : MPEG1_L3_BR[brIdx];
  } else {
    br = lay === 3 ? MPEG2_L1_BR[brIdx] : MPEG2_L23_BR[brIdx];
  }
  if (br <= 0) return 0;
  const bps = br * 1000;
  if (lay === 3) return Math.floor(((12 * bps) / sr + pad) * 4);
  if (ver === 3 || lay === 2) return Math.floor((144 * bps) / sr + pad);
  return Math.floor((72 * bps) / sr + pad);
}

export function getId3v2TagSize(buf: Uint8Array, pos: number): number {
  if (pos < 0 || pos + 10 > buf.length) return -1;
  if (buf[pos] !== 0x49 || buf[pos + 1] !== 0x44 || buf[pos + 2] !== 0x33) return 0;
  const b5 = buf[pos + 5];
  const size =
    ((buf[pos + 6] & 0x7f) << 21) |
    ((buf[pos + 7] & 0x7f) << 14) |
    ((buf[pos + 8] & 0x7f) << 7) |
    (buf[pos + 9] & 0x7f);
  const footer = (b5 & 0x10) !== 0 ? 10 : 0;
  return 10 + size + footer;
}

export function findFirstMp3SyncOffset(buf: Uint8Array): number {
  let i = 0;
  while (i + 4 <= buf.length) {
    const id3 = getId3v2TagSize(buf, i);
    if (id3 === -1) return -1;
    if (id3 > 0) {
      if (i + id3 > buf.length) return -1;
      i += id3;
      continue;
    }
    const len = getMp3FrameLength(buf, i);
    if (len > 0) {
      if (i + len + 4 <= buf.length) {
        if (getMp3FrameLength(buf, i + len) > 0) return i;
      } else {
        return -1;
      }
    }
    i += 1;
  }
  return -1;
}

export function concatUint8(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

export function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function extractAlignedMp3Chunk(
  buf: Uint8Array,
  minBytes: number
): { chunk: Uint8Array; rest: Uint8Array } | null {
  const start = findFirstMp3SyncOffset(buf);
  if (start < 0) return null;
  let pos = start;
  let frameCount = 0;
  while (pos + 4 <= buf.length) {
    const len = getMp3FrameLength(buf, pos);
    if (len <= 0 || pos + len > buf.length) break;
    // Conferma sync del frame successivo per evitare falsi sync dentro il payload
    if (pos + len + 4 <= buf.length && getMp3FrameLength(buf, pos + len) <= 0) {
      break;
    }
    pos += len;
    frameCount += 1;
    if (pos - start >= minBytes && frameCount >= 2) {
      return {
        chunk: buf.slice(start, pos),
        rest: buf.slice(pos),
      };
    }
  }
  return null;
}

export function isMp3ContentType(contentType: string): boolean {
  const ct = contentType.toLowerCase();
  return (
    ct.includes("audio/mpeg") ||
    ct.includes("audio/mp3") ||
    ct.includes("audio/x-mpeg")
  );
}

export function getErrorName(err: unknown): string {
  if (!err || typeof err !== "object") return "";
  const name = (err as { name?: unknown }).name;
  return typeof name === "string" ? name : "";
}

export function isAbortError(err: unknown): boolean {
  return getErrorName(err) === "AbortError";
}

export function describePlayError(err: unknown): string {
  const name = getErrorName(err);
  switch (name) {
    case "NotAllowedError":
      return "autoplay bloccato da WebView2 (NotAllowedError)";
    case "NotSupportedError":
      return "formato o sorgente non supportati (NotSupportedError)";
    default:
      if (err instanceof Error && err.message.trim()) {
        return name ? `${name}: ${err.message.trim()}` : err.message.trim();
      }
      return name || String(err);
  }
}

export function describeMediaError(code?: number): string {
  switch (code) {
    case 1:
      return "riproduzione interrotta";
    case 2:
      return "errore di rete";
    case 3:
      return "errore di decodifica audio";
    case 4:
      return "formato o sorgente non supportati";
    default:
      return "connessione rifiutata o scaduta";
  }
}
