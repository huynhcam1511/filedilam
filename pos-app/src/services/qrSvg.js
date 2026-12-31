/**
 * Offline pure-JS QR Code generator (ISO/IEC 18004 Byte Mode, Versions 1..10, EC Level M).
 * Zero network requests, deterministic in SSR and synchronous window.print().
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Version 1..10 specs for Error Correction Level M
const QR_M_SPECS = [
  null,
  { ver: 1, totalBytes: 26, ecPerBlock: 10, blocks: [[1, 16]], align: [], remBits: 0 },
  { ver: 2, totalBytes: 44, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18], remBits: 7 },
  { ver: 3, totalBytes: 70, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22], remBits: 7 },
  { ver: 4, totalBytes: 100, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26], remBits: 7 },
  { ver: 5, totalBytes: 134, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30], remBits: 7 },
  { ver: 6, totalBytes: 172, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34], remBits: 7 },
  { ver: 7, totalBytes: 196, ecPerBlock: 18, blocks: [[4, 31]], align: [6, 22, 38], remBits: 0 },
  { ver: 8, totalBytes: 242, ecPerBlock: 22, blocks: [[2, 38], [2, 39]], align: [6, 24, 42], remBits: 0 },
  { ver: 9, totalBytes: 292, ecPerBlock: 22, blocks: [[3, 36], [2, 37]], align: [6, 26, 46], remBits: 0 },
  { ver: 10, totalBytes: 346, ecPerBlock: 26, blocks: [[4, 43], [1, 44]], align: [6, 28, 50], remBits: 0 },
];

function encodeUtf8Bytes(text) {
  const s = String(text ?? '');
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(s));
  }
  const out = [];
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return out;
}

function chooseVersion(byteLen) {
  for (let v = 1; v < QR_M_SPECS.length; v += 1) {
    const spec = QR_M_SPECS[v];
    const dataCapacity = spec.blocks.reduce((sum, [cnt, sz]) => sum + cnt * sz, 0);
    const headerBits = 4 + (v >= 10 ? 16 : 8);
    const neededBits = headerBits + byteLen * 8;
    if (neededBits <= dataCapacity * 8) {
      return { spec, dataCapacity };
    }
  }
  // Truncate payload cleanly if extraordinarily long
  const spec = QR_M_SPECS[QR_M_SPECS.length - 1];
  const dataCapacity = spec.blocks.reduce((sum, [cnt, sz]) => sum + cnt * sz, 0);
  return { spec, dataCapacity };
}

function buildCodewords(bytes, spec, dataCapacity) {
  const countBits = spec.ver >= 10 ? 16 : 8;
  const maxBytes = Math.floor((dataCapacity * 8 - 4 - countBits) / 8);
  const payload = bytes.slice(0, Math.max(0, maxBytes));

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, countBits);
  for (let i = 0; i < payload.length; i += 1) {
    pushBits(payload[i], 8);
  }

  const maxDataBits = dataCapacity * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  for (let i = 0; i < termLen; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i + j];
    dataBytes.push(b);
  }

  let padToggle = 0;
  while (dataBytes.length < dataCapacity) {
    dataBytes.push(padToggle % 2 === 0 ? 0xec : 0x11);
    padToggle += 1;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, size] of spec.blocks) {
    for (let i = 0; i < count; i += 1) {
      const slice = dataBytes.slice(offset, offset + size);
      offset += size;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
    }
  }

  const interleaved = [];
  const maxBlockLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxBlockLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ec of ecBlocks) {
      if (i < ec.length) interleaved.push(ec[i]);
    }
  }

  const outBits = [];
  for (const byteVal of interleaved) {
    for (let i = 7; i >= 0; i -= 1) {
      outBits.push((byteVal >> i) & 1);
    }
  }
  for (let i = 0; i < spec.remBits; i += 1) {
    outBits.push(0);
  }
  return outBits;
}

function getFormatInfoBits(maskId) {
  // EC Level M = 00, mask = 3 bits
  const data = (0b00 << 3) | (maskId & 0b111);
  let rem = data << 10;
  const gen = 0b10100110111;
  for (let i = 4; i >= 0; i -= 1) {
    if (rem & (1 << (i + 10))) {
      rem ^= gen << i;
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function getVersionInfoBits(ver) {
  let rem = ver << 12;
  const gen = 0b1111100100101;
  for (let i = 5; i >= 0; i -= 1) {
    if (rem & (1 << (i + 12))) {
      rem ^= gen << i;
    }
  }
  return (ver << 12) | rem;
}

function createMatrix(ver) {
  const size = ver * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));
  return { size, modules, isFunc };
}

function setFuncModule(grid, r, c, val) {
  if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) return;
  grid.modules[r][c] = Boolean(val);
  grid.isFunc[r][c] = true;
}

function drawFinderPattern(grid, top, left) {
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = top + dr;
      const c = left + dc;
      if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) continue;
      const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
      const dark = dist !== 2 && dist !== 4;
      setFuncModule(grid, r, c, dark);
    }
  }
}

function drawAlignmentPattern(grid, centerR, centerC) {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      setFuncModule(grid, centerR + dr, centerC + dc, dist !== 1);
    }
  }
}

function drawFunctionPatterns(grid, spec) {
  const { size } = grid;
  drawFinderPattern(grid, 0, 0);
  drawFinderPattern(grid, 0, size - 7);
  drawFinderPattern(grid, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    setFuncModule(grid, 6, i, dark);
    setFuncModule(grid, i, 6, dark);
  }

  // Dark module
  setFuncModule(grid, 4 * spec.ver + 9, 8, true);

  // Alignment patterns
  const pos = spec.align;
  for (let i = 0; i < pos.length; i += 1) {
    for (let j = 0; j < pos.length; j += 1) {
      const isCorner =
        (i === 0 && j === 0) ||
        (i === 0 && j === pos.length - 1) ||
        (i === pos.length - 1 && j === 0);
      if (!isCorner) {
        drawAlignmentPattern(grid, pos[i], pos[j]);
      }
    }
  }

  // Reserve format info cells
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      grid.isFunc[8][i] = true;
      grid.isFunc[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    grid.isFunc[8][size - 1 - i] = true;
    if (i < 7) grid.isFunc[size - 1 - i][8] = true;
  }

  // Version info for >= 7
  if (spec.ver >= 7) {
    const vBits = getVersionInfoBits(spec.ver);
    for (let i = 0; i < 18; i += 1) {
      const bit = Boolean((vBits >> i) & 1);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFuncModule(grid, a, b, bit);
      setFuncModule(grid, b, a, bit);
    }
  }
}

function drawFormatBits(grid, maskId) {
  const { size } = grid;
  const fBits = getFormatInfoBits(maskId);
  // Copy 1 (top-left): bit 14 (MSB) at (8, 0) down to bit 0 (LSB) at (0, 8)
  for (let i = 0; i <= 5; i += 1) setFuncModule(grid, 8, i, (fBits >> (14 - i)) & 1);
  setFuncModule(grid, 8, 7, (fBits >> 8) & 1);
  setFuncModule(grid, 8, 8, (fBits >> 7) & 1);
  setFuncModule(grid, 7, 8, (fBits >> 6) & 1);
  for (let i = 0; i <= 5; i += 1) setFuncModule(grid, i, 8, (fBits >> i) & 1);

  // Copy 2 (split bottom-left & top-right): bit 14 at (size-1, 8) down to bit 0 at (8, size-1)
  for (let i = 0; i < 8; i += 1) setFuncModule(grid, 8, size - 1 - i, (fBits >> i) & 1);
  for (let i = 8; i < 15; i += 1) setFuncModule(grid, size - 15 + i, 8, (fBits >> i) & 1);
}

const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function placeDataBits(grid, allBits) {
  const { size, modules, isFunc } = grid;
  let bitIdx = 0;
  let up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = up ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = right - dx;
        if (!isFunc[r][c]) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx] : 0;
          modules[r][c] = Boolean(bit);
          bitIdx += 1;
        }
      }
    }
    up = !up;
  }
}

function applyMask(grid, maskId) {
  const fn = MASK_FNS[maskId];
  const { size, modules, isFunc } = grid;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isFunc[r][c] && fn(r, c)) {
        modules[r][c] = !modules[r][c];
      }
    }
  }
}

function computePenalty(modules) {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same color in row/col
  for (let r = 0; r < n; r += 1) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c += 1) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = modules[r][c];
      if (modules[r][c + 1] === v && modules[r + 1][c] === v && modules[r + 1][c + 1] === v) {
        penalty += 3;
      }
    }
  }

  // Rule 4: dark ratio
  let darkCount = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (modules[r][c]) darkCount += 1;
    }
  }
  const pct = (darkCount * 100) / (n * n);
  penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;

  return penalty;
}

export function generateQrMatrix(text) {
  const bytes = encodeUtf8Bytes(text);
  const { spec, dataCapacity } = chooseVersion(bytes.length);
  const allBits = buildCodewords(bytes, spec, dataCapacity);

  const grid = createMatrix(spec.ver);
  drawFunctionPatterns(grid, spec);
  placeDataBits(grid, allBits);

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules = null;

  for (let m = 0; m < 8; m += 1) {
    applyMask(grid, m);
    drawFormatBits(grid, m);
    const pen = computePenalty(grid.modules);
    if (pen < bestPenalty) {
      bestPenalty = pen;
      bestMask = m;
      bestModules = grid.modules.map((row) => row.slice());
    }
    applyMask(grid, m);
  }

  return {
    version: spec.ver,
    mask: bestMask,
    size: grid.size,
    modules: bestModules || grid.modules,
  };
}

export function buildQrSvgString(
  text,
  { size = 140, margin = 2, fg = '#0f172a', bg = '#ffffff' } = {}
) {
  const qr = generateQrMatrix(text);
  const pad = Math.max(0, Number(margin) || 0);
  const total = qr.size + pad * 2;
  const parts = [];
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        parts.push(`M${c + pad},${r + pad}h1v1h-1z`);
      }
    }
  }
  const pxSize = Math.max(40, Number(size) || 140);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pxSize}" height="${pxSize}" shape-rendering="crispEdges" role="img" aria-label="QR Code"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${parts.join('')}" fill="${fg}"/></svg>`;
}

export function buildQrSvgDataUrl(text, opts = {}) {
  const svg = buildQrSvgString(text, opts);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
