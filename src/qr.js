/**
 * @file qr.js: Zero-Dependency ISO/IEC 18004 QR-Code-Generator (Versionen 1-10, Byte-Modus)
 * mit GF(256) Reed-Solomon-Fehlerkorrektur und kompakter Inline-SVG-Ausgabe.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(deg) {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function bchDigit(val) {
  let d = 0;
  while (val > 0) {
    d += 1;
    val >>>= 1;
  }
  return d;
}

function formatBchBits(ecBits, mask) {
  const data = (ecBits << 3) | (mask & 7);
  let d = data << 10;
  const g = 0x537;
  while (bchDigit(d) >= 11) {
    d ^= g << (bchDigit(d) - 11);
  }
  return ((data << 10) | d) ^ 0x5412;
}

function versionBchBits(ver) {
  let d = ver << 12;
  const g = 0x1f25;
  while (bchDigit(d) >= 13) {
    d ^= g << (bchDigit(d) - 13);
  }
  return (ver << 12) | d;
}

const ALIGN_POS = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50]
];

// [version, ecLevelBits (0=M, 1=L), ecPerBlock, [[count, dataWords], ...]]
const QR_SPECS_M = [
  null,
  [1, 10, [[1, 16]]],
  [2, 16, [[1, 28]]],
  [3, 26, [[1, 44]]],
  [4, 18, [[2, 32]]],
  [5, 24, [[2, 43]]],
  [6, 16, [[4, 27]]],
  [7, 18, [[4, 31]]],
  [8, 22, [[2, 38], [2, 39]]],
  [9, 22, [[3, 36], [2, 37]]],
  [10, 26, [[4, 43], [1, 44]]]
];

const QR_SPEC_V10_L = [10, 18, [[2, 68], [2, 69]]];

function buildFunctionGrid(ver) {
  const size = 17 + ver * 4;
  const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const placeFinder = (row, col) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const onDark = (
          (r >= 0 && r <= 6 && (c === 0 || c === 6))
          || (c >= 0 && c <= 6 && (r === 0 || r === 6))
          || (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        );
        mod[rr][cc] = onDark ? 1 : 0;
        reserved[rr][cc] = 1;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  const align = ALIGN_POS[ver] || [];
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const cy = align[i];
      const cx = align[j];
      if (reserved[cy][cx]) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const dark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
          mod[cy + r][cx + c] = dark ? 1 : 0;
          reserved[cy + r][cx + c] = 1;
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) {
      mod[6][i] = i % 2 === 0 ? 1 : 0;
      reserved[6][i] = 1;
    }
    if (!reserved[i][6]) {
      mod[i][6] = i % 2 === 0 ? 1 : 0;
      reserved[i][6] = 1;
    }
  }

  // Reservierte Format- und Dark-Modul-Positionen
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = 1;
  }
  for (let i = 0; i < 7; i++) {
    reserved[size - 1 - i][8] = 1;
  }
  mod[4 * ver + 9][8] = 1;
  reserved[4 * ver + 9][8] = 1;

  if (ver >= 7) {
    const vBits = versionBchBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >> i) & 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      mod[a][size - 11 + b] = bit;
      reserved[a][size - 11 + b] = 1;
      mod[size - 11 + b][a] = bit;
      reserved[size - 11 + b][a] = 1;
    }
  }

  return { size, mod, reserved };
}

function writeFormat(mod, size, ecBits, mask) {
  const bits = formatBchBits(ecBits, mask);
  for (let i = 0; i < 15; i++) {
    const v = (bits >> i) & 1;
    if (i < 6) mod[i][8] = v;
    else if (i < 8) mod[i + 1][8] = v;
    else mod[size - 15 + i][8] = v;

    if (i < 8) mod[8][size - i - 1] = v;
    else if (i < 9) mod[8][15 - i] = v;
    else mod[8][14 - i] = v;
  }
}

function maskCond(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
    case 6: return ((r * c) % 2 + (r * c) % 3) % 2 === 0;
    case 7: return ((r + c) % 2 + (r * c) % 3) % 2 === 0;
    default: return false;
  }
}

function penaltyScore(grid, size) {
  let score = 0;
  // N1: 5+ gleiche Module in Folge (Zeilen + Spalten)
  for (let r = 0; r < size; r++) {
    let runC = 1;
    let runR = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) runC++;
      else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
      if (grid[c][r] === grid[c - 1][r]) runR++;
      else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
    }
    if (runC >= 5) score += 3 + (runC - 5);
    if (runR >= 5) score += 3 + (runR - 5);
  }
  // N2: 2x2-Bloecke gleicher Farbe
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  // N3: Finder-aehnliches 1:1:3:1:1 Muster + 4 Weiss
  const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      let mRA = true, mRB = true, mCA = true, mCB = true;
      for (let k = 0; k < 11; k++) {
        if (grid[r][c + k] !== patA[k]) mRA = false;
        if (grid[r][c + k] !== patB[k]) mRB = false;
        if (grid[c + k][r] !== patA[k]) mCA = false;
        if (grid[c + k][r] !== patB[k]) mCB = false;
      }
      if (mRA || mRB) score += 40;
      if (mCA || mCB) score += 40;
    }
  }
  // N4: Verhaeltnis dunkler Module
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) dark += grid[r][c];
  }
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

/**
 * Kodiert einen Text / URL in eine gueltige ISO-QR-Bitmatrix.
 * @param {string} rawText
 * @returns {{ size: number, version: number, matrix: number[][] }}
 */
export function encodeQrMatrix(rawText) {
  const bytes = new TextEncoder().encode(String(rawText || 'https://showkit.dev'));
  let chosen = null;
  let ecBits = 0; // 0 = M, 1 = L
  for (let v = 1; v <= 10; v++) {
    const spec = QR_SPECS_M[v];
    const dataWords = spec[2].reduce((a, [cnt, dw]) => a + cnt * dw, 0);
    const lenBits = v < 10 ? 8 : 16;
    const availDataBytes = Math.floor((dataWords * 8 - 4 - lenBits) / 8);
    if (bytes.length <= availDataBytes) {
      chosen = spec;
      break;
    }
  }
  if (!chosen) {
    chosen = QR_SPEC_V10_L;
    ecBits = 1;
  }

  const ver = chosen[0];
  const ecPerBlock = chosen[1];
  const blockGroups = chosen[2];
  const totalDataWords = blockGroups.reduce((a, [cnt, dw]) => a + cnt * dw, 0);
  const lenBits = ver < 10 ? 8 : 16;
  const maxBytes = Math.floor((totalDataWords * 8 - 4 - lenBits) / 8);
  const payload = bytes.length > maxBytes ? bytes.slice(0, maxBytes) : bytes;

  // Bitstream aufbauen (Byte-Mode 0100 + Laenge + Daten + Terminator + 0xEC/0x11 Padding)
  const bits = [];
  const pushBits = (val, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(payload.length, lenBits);
  for (let i = 0; i < payload.length; i++) pushBits(payload[i], 8);
  const maxBits = totalDataWords * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx += 1;
  }

  const dataWords = new Uint8Array(totalDataWords);
  for (let i = 0; i < totalDataWords; i++) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i * 8 + k];
    dataWords[i] = b;
  }

  // Bloecke teilen + Reed-Solomon berechnen + interleave
  const dBlocks = [];
  const eBlocks = [];
  let offset = 0;
  for (const [count, dw] of blockGroups) {
    for (let i = 0; i < count; i++) {
      const slice = dataWords.slice(offset, offset + dw);
      offset += dw;
      dBlocks.push(slice);
      eBlocks.push(rsRemainder(slice, ecPerBlock));
    }
  }
  const codewords = [];
  const maxDw = Math.max(...dBlocks.map((b) => b.length));
  for (let i = 0; i < maxDw; i++) {
    for (const blk of dBlocks) if (i < blk.length) codewords.push(blk[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of eBlocks) codewords.push(ec[i]);
  }

  const cwBits = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) cwBits.push((cw >> b) & 1);
  }

  const { size, mod, reserved } = buildFunctionGrid(ver);

  // Bestes Masken-Muster 0..7 waehlen
  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid = null;

  for (let mask = 0; mask < 8; mask++) {
    const grid = mod.map((row) => Array.from(row));
    let bitIdx = 0;
    let up = true;
    for (let right = size - 1; right > 0; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < size; i++) {
        const r = up ? size - 1 - i : i;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (!reserved[r][c]) {
            let bit = bitIdx < cwBits.length ? cwBits[bitIdx++] : 0;
            if (maskCond(mask, r, c)) bit ^= 1;
            grid[r][c] = bit;
          }
        }
      }
      up = !up;
    }
    writeFormat(grid, size, ecBits, mask);
    const sc = penaltyScore(grid, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      bestGrid = grid;
    }
  }

  return { size, version: ver, mask: bestMask, matrix: bestGrid };
}

/**
 * Rendert eine URL/Text als kompaktes, gestochen scharfes Inline-SVG.
 * @param {string} text
 * @param {{ color?: string, bg?: string, margin?: number }} [opts]
 * @returns {string} SVG markup string
 */
export function qrSvgString(text, opts = {}) {
  const { size, matrix } = encodeQrMatrix(text);
  const margin = opts.margin != null ? Math.max(1, opts.margin | 0) : 2;
  const total = size + margin * 2;
  const fg = String(opts.fg || opts.color || '#0f172a').replace(/"/g, '');
  const bg = String(opts.bg || '#ffffff').replace(/"/g, '');
  const pxSize = opts.size != null && Number(opts.size) > 0 ? Math.round(Number(opts.size)) : 0;
  const sizeAttr = pxSize ? ' width="' + pxSize + '" height="' + pxSize + '"' : '';

  let d = '';
  for (let r = 0; r < size; r++) {
    const row = matrix[r];
    for (let c = 0; c < size; c++) {
      if (row[c] === 1) {
        d += 'M' + (c + margin) + ' ' + (r + margin) + 'h1v1h-1z';
      }
    }
  }
  return '<svg class="mod-qr-svg"' + sizeAttr + ' viewBox="0 0 ' + total + ' ' + total + '" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">' +
    '<rect width="' + total + '" height="' + total + '" fill="' + bg + '"/>' +
    '<path d="' + d + '" fill="' + fg + '"/>' +
    '</svg>';
}
