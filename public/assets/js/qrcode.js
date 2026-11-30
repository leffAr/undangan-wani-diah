/**
 * Self-contained QR Code SVG Generator (ISO/IEC 18004, Byte Mode, ECC Level M, Versions 1-10).
 * Produces crisp, scannable SVG QR matrices without external network dependencies.
 */
(function (global) {
  "use strict";

  // Version capacities (total data codewords for ECC Level M) & EC blocks config:
  // [version, totalDataCodewords, ecCodewordsPerBlock, group1Blocks, group1Data, group2Blocks, group2Data]
  const VERSION_TABLE = [
    null,
    [1, 16, 10, 1, 16, 0, 0],
    [2, 28, 16, 1, 28, 0, 0],
    [3, 44, 26, 1, 44, 0, 0],
    [4, 64, 18, 2, 32, 0, 0],
    [5, 86, 24, 2, 43, 0, 0],
    [6, 108, 16, 4, 27, 0, 0],
    [7, 124, 18, 4, 31, 0, 0],
    [8, 154, 22, 2, 38, 2, 39],
    [9, 182, 22, 3, 36, 2, 37],
    [10, 216, 26, 4, 43, 1, 44],
  ];

  const ALIGNMENT_CENTERS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
  ];

  // GF(256) with primitive polynomial 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      for (let j = 0; j < ecCount - 1; j++) {
        res[j] = res[j + 1] ^ gfMul(gen[j + 1], factor);
      }
      res[ecCount - 1] = gfMul(gen[ecCount], factor);
    }
    return Array.from(res);
  }

  function utf8Bytes(str) {
    return Array.from(new TextEncoder().encode(str));
  }

  function selectVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const totalDataBytes = VERSION_TABLE[v][1];
      const charCountBits = v <= 9 ? 8 : 16;
      const overheadBits = 4 + charCountBits;
      const availableDataBytes = Math.floor((totalDataBytes * 8 - overheadBits) / 8);
      if (byteLen <= availableDataBytes) return v;
    }
    return 10;
  }

  function encodeData(bytes, version) {
    const [, totalDataBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] =
      VERSION_TABLE[version];
    const charCountBits = version <= 9 ? 8 : 16;
    const maxBytes = Math.floor((totalDataBytes * 8 - 4 - charCountBits) / 8);
    const payload = bytes.slice(0, maxBytes);

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    };

    // Mode 0100 (Byte)
    pushBits(0b0100, 4);
    pushBits(payload.length, charCountBits);
    for (const b of payload) pushBits(b, 8);

    const totalBits = totalDataBytes * 8;
    const terminatorLen = Math.min(4, totalBits - bits.length);
    pushBits(0, terminatorLen);

    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }

    const pads = [0xec, 0x11];
    let padIdx = 0;
    while (codewords.length < totalDataBytes) {
      codewords.push(pads[padIdx % 2]);
      padIdx++;
    }

    // Split into blocks and compute ECC
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let i = 0; i < g1Blocks; i++) {
      const blk = codewords.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, ecPerBlock));
    }
    for (let i = 0; i < g2Blocks; i++) {
      const blk = codewords.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, ecPerBlock));
    }

    const interleaved = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) interleaved.push(blk[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of ecBlocks) {
        interleaved.push(blk[i]);
      }
    }

    return interleaved;
  }

  function createMatrix(version) {
    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));

    const setModule = (r, c, val, isReserved = true) => {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      modules[r][c] = val ? 1 : 0;
      if (isReserved) reserved[r][c] = 1;
    };

    const drawFinder = (top, left) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = top + r;
          const cc = left + c;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          const onBorder = r === -1 || r === 7 || c === -1 || c === 7;
          const outer = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setModule(rr, cc, !onBorder && (outer || inner));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0 ? 1 : 0;
      setModule(6, i, bit);
      setModule(i, 6, bit);
    }

    // Alignment patterns
    const centers = ALIGNMENT_CENTERS[version];
    for (const r of centers) {
      for (const c of centers) {
        if (
          (r <= 8 && c <= 8) ||
          (r <= 8 && c >= size - 9) ||
          (r >= size - 9 && c <= 8)
        ) {
          continue;
        }
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setModule(r + dr, c + dc, dist === 2 || dist === 0);
          }
        }
      }
    }

    // Dark module
    setModule(size - 8, 8, 1);

    // Reserve format info areas
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        reserved[8][i] = 1;
        reserved[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      reserved[8][size - 1 - i] = 1;
      reserved[size - 1 - i][8] = 1;
    }

    // Reserve version info if version >= 7
    if (version >= 7) {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 3; j++) {
          reserved[i][size - 11 + j] = 1;
          reserved[size - 11 + j][i] = 1;
        }
      }
    }

    return { size, modules, reserved };
  }

  function placeData(matrixObj, codewords) {
    const { size, modules, reserved } = matrixObj;
    const bits = [];
    for (const cw of codewords) {
      for (let b = 7; b >= 0; b--) bits.push((cw >>> b) & 1);
    }

    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < size; i++) {
        const r = upward ? size - 1 - i : i;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (reserved[r][c]) continue;
          const bit = bitIdx < bits.length ? bits[bitIdx++] : 0;
          modules[r][c] = bit;
        }
      }
      upward = !upward;
    }
  }

  function computeFormatBits(eccLevelBits, maskPattern) {
    const data = (eccLevelBits << 3) | maskPattern;
    let rem = data << 10;
    const gen = 0b10100110111;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= gen << (i - 10);
    }
    return ((data << 10) | rem) ^ 0b101010000010010;
  }

  function computeVersionBits(version) {
    let rem = version << 12;
    const gen = 0b1111100100101;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= gen << (i - 12);
    }
    return (version << 12) | rem;
  }

  function applyMaskAndFormat(baseMatrix, version, maskPattern) {
    const size = baseMatrix.size;
    const modules = baseMatrix.modules.map((row) => Int8Array.from(row));
    const reserved = baseMatrix.reserved;

    const maskFn = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
    ][maskPattern];

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && maskFn(r, c)) {
          modules[r][c] ^= 1;
        }
      }
    }

    // ECC Level M = 00
    const fmt = computeFormatBits(0b00, maskPattern);
    for (let i = 0; i <= 5; i++) {
      const bit = (fmt >>> i) & 1;
      modules[8][size - 1 - i] = bit;
      modules[i][8] = bit;
    }
    modules[8][size - 7] = (fmt >>> 6) & 1;
    modules[7][8] = (fmt >>> 6) & 1;
    modules[8][size - 8] = (fmt >>> 7) & 1;
    modules[8][8] = (fmt >>> 7) & 1;
    modules[8][7] = (fmt >>> 8) & 1;
    modules[size - 7][8] = (fmt >>> 8) & 1;
    for (let i = 9; i < 15; i++) {
      const bit = (fmt >>> i) & 1;
      modules[8][14 - i] = bit;
      modules[size - 15 + i][8] = bit;
    }

    if (version >= 7) {
      const verBits = computeVersionBits(version);
      for (let i = 0; i < 18; i++) {
        const bit = (verBits >>> i) & 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        modules[r][c] = bit;
        modules[c][r] = bit;
      }
    }

    return modules;
  }

  function scorePenalty(modules) {
    const size = modules.length;
    let penalty = 0;

    // Rule 1: consecutive modules
    for (let r = 0; r < size; r++) {
      let runRow = 1;
      let runCol = 1;
      for (let c = 1; c < size; c++) {
        if (modules[r][c] === modules[r][c - 1]) {
          runRow++;
          if (runRow === 5) penalty += 3;
          else if (runRow > 5) penalty += 1;
        } else {
          runRow = 1;
        }
        if (modules[c][r] === modules[c - 1][r]) {
          runCol++;
          if (runCol === 5) penalty += 3;
          else if (runCol > 5) penalty += 1;
        } else {
          runCol = 1;
        }
      }
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = modules[r][c];
        if (
          v === modules[r][c + 1] &&
          v === modules[r + 1][c] &&
          v === modules[r + 1][c + 1]
        ) {
          penalty += 3;
        }
      }
    }

    return penalty;
  }

  function generateQRMatrix(text) {
    const bytes = utf8Bytes(String(text || "https://example.com"));
    const version = selectVersion(bytes.length);
    const codewords = encodeData(bytes, version);
    const base = createMatrix(version);
    placeData(base, codewords);

    let bestModules = null;
    let bestPenalty = Infinity;
    for (let m = 0; m < 8; m++) {
      const candidate = applyMaskAndFormat(base, version, m);
      const pen = scorePenalty(candidate);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestModules = candidate;
      }
    }
    return bestModules;
  }

  function renderQRCodeSVG(text, options = {}) {
    const fg = options.fg || "#183F70";
    const bg = options.bg || "#FFFFFF";
    const quiet = options.quietZone ?? 3;
    const modules = generateQRMatrix(text);
    const size = modules.length;
    const total = size + quiet * 2;

    let paths = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (modules[r][c] === 1) {
          paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR Code">
      <rect width="${total}" height="${total}" fill="${bg}"/>
      <path d="${paths}" fill="${fg}"/>
    </svg>`;
  }

  global.WeddingQR = {
    generateMatrix: generateQRMatrix,
    renderSVG: renderQRCodeSVG,
  };
})(window);
