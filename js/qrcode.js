/* FramX Offline QR Code Generator (ISO/IEC 18004, Byte Mode, EC Level M, Versions 1-10)
 * Pure zero-dependency JavaScript — works offline and online, zero paid APIs.
 */
(function (global) {
  'use strict';

  // GF(256) with primitive polynomial 0x11D
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(data.length + ecLen);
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

  // Version tables for EC level M: [totalCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignmentCenters]
  const VERSIONS_M = {
    1:  { total: 26,  ec: 10, g1b: 1, g1d: 16, g2b: 0, g2d: 0,  align: [] },
    2:  { total: 44,  ec: 16, g1b: 1, g1d: 28, g2b: 0, g2d: 0,  align: [6, 18] },
    3:  { total: 70,  ec: 26, g1b: 1, g1d: 44, g2b: 0, g2d: 0,  align: [6, 22] },
    4:  { total: 100, ec: 18, g1b: 2, g1d: 32, g2b: 0, g2d: 0,  align: [6, 26] },
    5:  { total: 134, ec: 24, g1b: 2, g1d: 43, g2b: 0, g2d: 0,  align: [6, 30] },
    6:  { total: 172, ec: 16, g1b: 4, g1d: 27, g2b: 0, g2d: 0,  align: [6, 34] },
    7:  { total: 196, ec: 18, g1b: 4, g1d: 31, g2b: 0, g2d: 0,  align: [6, 22, 38] },
    8:  { total: 242, ec: 22, g1b: 2, g1d: 38, g2b: 2, g2d: 39, align: [6, 24, 42] },
    9:  { total: 292, ec: 22, g1b: 3, g1d: 36, g2b: 2, g2d: 37, align: [6, 26, 46] },
    10: { total: 346, ec: 26, g1b: 4, g1d: 43, g2b: 1, g2d: 44, align: [6, 28, 50] }
  };

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(str));
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return bytes;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const info = VERSIONS_M[v];
      const dataCap = info.g1b * info.g1d + info.g2b * info.g2d;
      const countBits = v <= 9 ? 8 : 16;
      const maxBytes = Math.floor((dataCap * 8 - 4 - countBits) / 8);
      if (byteLen <= maxBytes) return v;
    }
    throw new Error('URL/text is too long for QR code (max ~213 characters).');
  }

  function makeDataCodewords(bytes, version) {
    const info = VERSIONS_M[version];
    const dataCap = info.g1b * info.g1d + info.g2b * info.g2d;
    const countBits = version <= 9 ? 8 : 16;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, countBits);
    for (const b of bytes) pushBits(b, 8);

    const totalBits = dataCap * 8;
    const term = Math.min(4, totalBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    const pads = [0xec, 0x11];
    let p = 0;
    while (data.length < dataCap) {
      data.push(pads[p++ & 1]);
    }
    return data;
  }

  function interleave(data, version) {
    const info = VERSIONS_M[version];
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < info.g1b; i++) {
      const blk = data.slice(offset, offset + info.g1d);
      offset += info.g1d;
      dataBlocks.push(blk);
      ecBlocks.push(Array.from(rsEncode(Uint8Array.from(blk), info.ec)));
    }
    for (let i = 0; i < info.g2b; i++) {
      const blk = data.slice(offset, offset + info.g2d);
      offset += info.g2d;
      dataBlocks.push(blk);
      ecBlocks.push(Array.from(rsEncode(Uint8Array.from(blk), info.ec)));
    }

    const out = [];
    const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]);
    }
    for (let i = 0; i < info.ec; i++) {
      for (const blk of ecBlocks) if (i < blk.length) out.push(blk[i]);
    }
    return out;
  }

  function bchFormatInfo(ecFormatBits, mask) {
    const data = (ecFormatBits << 3) | mask;
    let d = data << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersionInfo(version) {
    let d = version << 12;
    const poly = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 12);
    }
    return (version << 12) | d;
  }

  function buildMatrix(version) {
    const size = 17 + version * 4;
    const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, v) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mod[r][c] = v ? 1 : 0;
        isFunc[r][c] = 1;
      }
    };

    const drawFinder = (tr, tc) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = tr + dr, c = tc + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setMod(r, c, inOuter && (onBorder || inCenter));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const centers = VERSIONS_M[version].align;
    for (let i = 0; i < centers.length; i++) {
      for (let j = 0; j < centers.length; j++) {
        const cr = centers[i], cc = centers[j];
        if ((i === 0 && j === 0) || (i === 0 && j === centers.length - 1) || (i === centers.length - 1 && j === 0)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const onEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
            const center = dr === 0 && dc === 0;
            setMod(cr + dr, cc + dc, onEdge || center);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (!isFunc[6][i]) setMod(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setMod(i, 6, i % 2 === 0);
    }

    // Dark module
    setMod(size - 8, 8, 1);

    // Reserve format info cells
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setMod(8, i, 0);
      if (!isFunc[i][8]) setMod(i, 8, 0);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][size - 1 - i]) setMod(8, size - 1 - i, 0);
      if (i < 7 && !isFunc[size - 1 - i][8]) setMod(size - 1 - i, 8, 0);
    }

    // Reserve version info cells (v >= 7)
    if (version >= 7) {
      const vinfo = bchVersionInfo(version);
      for (let i = 0; i < 18; i++) {
        const bit = (vinfo >> i) & 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setMod(a, b, bit);
        setMod(b, a, bit);
      }
    }

    return { size, mod, isFunc };
  }

  function applyFormat(mod, size, mask) {
    // ISO/IEC 18004 EC level M = 00; bit 0 = LSB, bit 14 = MSB (MSB at row 8, col 0 and row size-1, col 8)
    const bits = bchFormatInfo(0b00, mask);
    // First copy (around top-left finder)
    for (let i = 0; i <= 5; i++) mod[i][8] = (bits >> i) & 1;
    mod[7][8] = (bits >> 6) & 1;
    mod[8][8] = (bits >> 7) & 1;
    mod[8][7] = (bits >> 8) & 1;
    for (let i = 9; i < 15; i++) mod[8][14 - i] = (bits >> i) & 1;

    // Second copy (top-right horizontal + bottom-left vertical)
    for (let i = 0; i < 8; i++) mod[8][size - 1 - i] = (bits >> i) & 1;
    for (let i = 8; i < 15; i++) mod[size - 15 + i][8] = (bits >> i) & 1;
    // Fixed dark module
    mod[size - 8][8] = 1;
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
      default: return false;
    }
  }

  function penalty(mod, size) {
    let score = 0;
    // Rule 1: runs in rows & cols
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (mod[r][c] === mod[r][c - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (mod[r][c] === mod[r - 1][c]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = mod[r][c];
        if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) score += 3;
      }
    }
    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (mod[r][c]) dark++;
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    const bytes = toUtf8Bytes(text);
    const version = pickVersion(bytes.length);
    const data = makeDataCodewords(bytes, version);
    const stream = interleave(data, version);
    const bits = [];
    for (const byte of stream) for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1);

    const { size, mod, isFunc } = buildMatrix(version);
    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (!isFunc[r][c]) {
            mod[r][c] = bitIdx < bits.length ? bits[bitIdx++] : 0;
          }
        }
      }
      upward = !upward;
    }

    let bestMask = 0;
    let bestScore = Infinity;
    let bestGrid = null;
    for (let m = 0; m < 8; m++) {
      const candidate = mod.map(row => Int8Array.from(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskBit(m, r, c)) candidate[r][c] ^= 1;
        }
      }
      applyFormat(candidate, size, m);
      const s = penalty(candidate, size);
      if (s < bestScore) {
        bestScore = s;
        bestMask = m;
        bestGrid = candidate;
      }
    }
    return { size, modules: bestGrid, version, mask: bestMask };
  }

  function createCanvas(text, opts = {}) {
    const size = opts.size || 240;
    const margin = opts.margin ?? 4;
    const dark = opts.dark || '#000000';
    const light = opts.light || '#ffffff';
    const qr = encode(text);
    const total = qr.size + margin * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, size, size);
    const cell = size / total;
    ctx.fillStyle = dark;
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          const x = Math.floor((c + margin) * cell);
          const y = Math.floor((r + margin) * cell);
          const w = Math.ceil((c + margin + 1) * cell) - x;
          const h = Math.ceil((r + margin + 1) * cell) - y;
          ctx.fillRect(x, y, w, h);
        }
      }
    }
    return canvas;
  }

  global.FramXQR = { encode, createCanvas };
})(typeof window !== 'undefined' ? window : globalThis);
