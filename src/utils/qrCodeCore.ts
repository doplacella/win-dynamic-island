// Generatore puro QR Code Model 2 (ISO/IEC 18004), modalità Byte UTF-8,
// correzione errori M (15%), Versioni 1–6 (fino a 106 byte) — zero dipendenze.

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  alignCenter: number | null;
  remainderBits: number;
}

const QR_VERSIONS_M: readonly QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, blocks: 1, alignCenter: null, remainderBits: 0 },
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: 1, alignCenter: 18, remainderBits: 7 },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: 1, alignCenter: 22, remainderBits: 7 },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: 2, alignCenter: 26, remainderBits: 7 },
  { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, blocks: 2, alignCenter: 30, remainderBits: 7 },
  { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, blocks: 4, alignCenter: 34, remainderBits: 7 },
];

export const MAX_QR_BYTE_LENGTH = 106;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: readonly number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const buf = new Uint8Array(data.length + ecLen);
  for (let i = 0; i < data.length; i++) {
    buf[i] = data[i];
  }
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return Array.from(buf.slice(data.length));
}

function encodeUtf8Bytes(text: string): number[] {
  if (typeof TextEncoder !== "undefined") {
    return Array.from(new TextEncoder().encode(text));
  }
  const encoded = unescape(encodeURIComponent(text));
  const out: number[] = [];
  for (let i = 0; i < encoded.length; i++) {
    out.push(encoded.charCodeAt(i));
  }
  return out;
}

function pickVersion(byteLen: number): QrVersionSpec {
  for (const spec of QR_VERSIONS_M) {
    const maxBytes = Math.floor((spec.dataCodewords * 8 - 4 - 8) / 8);
    if (byteLen <= maxBytes) return spec;
  }
  throw new Error(`Testo troppo lungo per QR v1–6 ECC M (${byteLen} byte, max ${MAX_QR_BYTE_LENGTH}).`);
}

function buildInterleavedCodewords(bytes: readonly number[], spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Modalità Byte (0100) + conteggio byte a 8 bit (Versioni 1–9)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) {
    bits.push(0);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let cw = 0;
    for (let j = 0; j < 8; j++) {
      cw = (cw << 1) | bits[i + j];
    }
    data.push(cw);
  }

  let padIdx = 0;
  while (data.length < spec.dataCodewords) {
    data.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx += 1;
  }

  const blockLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = data.slice(b * blockLen, (b + 1) * blockLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
  }

  const interleaved: number[] = [];
  for (let i = 0; i < blockLen; i++) {
    for (const blk of dataBlocks) {
      interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      interleaved.push(ec[i]);
    }
  }
  return interleaved;
}

function computeFormatBits(mask: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function shouldFlipMask(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function computePenalty(matrix: readonly (readonly boolean[])[]): number {
  const n = matrix.length;
  let score = 0;

  // Regola 1: sequenze consecutive di >= 5 moduli dello stesso colore
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (matrix[r][c] === matrix[r][c - 1]) {
        run += 1;
      } else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    if (run >= 5) score += run - 2;
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (matrix[r][c] === matrix[r - 1][c]) {
        run += 1;
      } else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    if (run >= 5) score += run - 2;
  }

  // Regola 2: blocchi 2×2 omogenei
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = matrix[r][c];
      if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Regola 3: falsi finder pattern (1:1:3:1:1 con 4 moduli chiari)
  const p1 = [true, false, true, true, true, false, true, false, false, false, false];
  const p2 = [false, false, false, false, true, false, true, true, true, false, true];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c <= n - 11; c++) {
      let m1 = true;
      let m2 = true;
      for (let k = 0; k < 11; k++) {
        const val = matrix[r][c + k];
        if (val !== p1[k]) m1 = false;
        if (val !== p2[k]) m2 = false;
        if (!m1 && !m2) break;
      }
      if (m1 || m2) score += 40;
    }
  }
  for (let c = 0; c < n; c++) {
    for (let r = 0; r <= n - 11; r++) {
      let m1 = true;
      let m2 = true;
      for (let k = 0; k < 11; k++) {
        const val = matrix[r + k][c];
        if (val !== p1[k]) m1 = false;
        if (val !== p2[k]) m2 = false;
        if (!m1 && !m2) break;
      }
      if (m1 || m2) score += 40;
    }
  }

  // Regola 4: bilanciamento moduli scuri rispetto al 50%
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) dark += 1;
    }
  }
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = encodeUtf8Bytes(text);
  const spec = pickVersion(bytes.length);
  const size = spec.size;
  const codewords = buildInterleavedCodewords(bytes, spec);

  const mat: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      mat[r][c] = val;
      reserved[r][c] = true;
    }
  };

  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        if (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) {
          const dark =
            dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          setFn(r, c, dark);
        } else {
          setFn(r, c, false);
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  if (spec.alignCenter !== null) {
    const ac = spec.alignCenter;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        setFn(ac + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setFn(6, i, dark);
    setFn(i, 6, dark);
  }

  // Modulo scuro fisso
  setFn(size - 8, 8, true);

  // Riserva aree format info
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
  }
  for (let i = 0; i < 7; i++) {
    reserved[size - 1 - i][8] = true;
  }

  const dataBits: number[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) {
      dataBits.push((cw >> i) & 1);
    }
  }

  let bitIdx = 0;
  let col = size - 1;
  let upward = true;
  while (col > 0) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (!reserved[r][c]) {
          mat[r][c] = bitIdx < dataBits.length ? dataBits[bitIdx] === 1 : false;
          bitIdx += 1;
        }
      }
    }
    col -= 2;
    upward = !upward;
  }

  let bestMatrix: boolean[][] = mat;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask++) {
    const cand = mat.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && shouldFlipMask(mask, r, c)) {
          cand[r][c] = !cand[r][c];
        }
      }
    }
    const fmt = computeFormatBits(mask);
    for (let i = 0; i < 6; i++) {
      cand[i][8] = ((fmt >> i) & 1) === 1;
    }
    cand[7][8] = ((fmt >> 6) & 1) === 1;
    cand[8][8] = ((fmt >> 7) & 1) === 1;
    cand[8][7] = ((fmt >> 8) & 1) === 1;
    for (let i = 9; i < 15; i++) {
      cand[8][14 - i] = ((fmt >> i) & 1) === 1;
    }
    for (let i = 0; i < 7; i++) {
      cand[size - 1 - i][8] = ((fmt >> (14 - i)) & 1) === 1;
    }
    for (let i = 0; i < 8; i++) {
      cand[8][size - 8 + i] = ((fmt >> (7 - i)) & 1) === 1;
    }

    const score = computePenalty(cand);
    if (score < bestScore) {
      bestScore = score;
      bestMatrix = cand;
    }
  }

  return bestMatrix;
}

export function buildQrSvgPath(
  matrix: readonly (readonly boolean[])[],
  quietZone = 4
): { size: number; path: string } {
  const n = matrix.length;
  const q = Math.max(0, Math.floor(quietZone));
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        parts.push(`M${c + q},${r + q}h1v1h-1z`);
      }
    }
  }
  return { size: n + q * 2, path: parts.join("") };
}
