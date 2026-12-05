/**
 * qr.js
 * Zero-dependency ISO/IEC 18004 QR Code encoder (Versions 1-40, Byte Mode,
 * ECC Levels L & M) + branded downloadable Other Half QR card renderer.
 */
(function (global) {
  'use strict';

  const ECC_PER_BLOCK = {
    L: [
      -1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30,
      28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
      30, 30, 30,
    ],
    M: [
      -1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26,
      26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
      28, 28, 28,
    ],
  };

  const NUM_BLOCKS = {
    L: [
      -1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9,
      10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25,
    ],
    M: [
      -1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17,
      17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
    ],
  };

  function getAlignmentPositions(ver) {
    if (ver === 1) return [];
    const numAlign = Math.floor(ver / 7) + 2;
    const step =
      ver === 32
        ? 26
        : Math.floor((ver * 4 + numAlign * 2 + 1) / (numAlign * 2 - 2)) * 2;
    const res = [6];
    for (let pos = ver * 4 + 10; res.length < numAlign; pos -= step) {
      res.splice(1, 0, pos);
    }
    return res;
  }

  function getNumRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function getDataCodewords(ver, ecc) {
    return (
      Math.floor(getNumRawDataModules(ver) / 8) -
      ECC_PER_BLOCK[ecc][ver] * NUM_BLOCKS[ecc][ver]
    );
  }

  function rsMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i -= 1) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsDivisor(degree) {
    const res = new Array(degree).fill(0);
    res[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i += 1) {
      for (let j = 0; j < degree; j += 1) {
        res[j] = rsMul(res[j], root);
        if (j + 1 < degree) res[j] ^= res[j + 1];
      }
      root = rsMul(root, 0x02);
    }
    return res;
  }

  function rsRemainder(data, divisor) {
    const res = new Array(divisor.length).fill(0);
    for (let i = 0; i < data.length; i += 1) {
      const factor = data[i] ^ res.shift();
      res.push(0);
      for (let j = 0; j < divisor.length; j += 1) {
        res[j] ^= rsMul(divisor[j], factor);
      }
    }
    return res;
  }

  function encodeQR(text, preferredEcc) {
    const dataBytes = new TextEncoder().encode(text);
    const ecc = preferredEcc === 'M' && dataBytes.length < 300 ? 'M' : 'L';
    const fmtEccBits = ecc === 'L' ? 1 : 0;

    let ver = -1;
    for (let v = 1; v <= 40; v += 1) {
      const capBits = getDataCodewords(v, ecc) * 8;
      const ccBits = v <= 9 ? 8 : 16;
      if (4 + ccBits + dataBytes.length * 8 <= capBits) {
        ver = v;
        break;
      }
    }
    if (ver === -1) {
      throw new Error('Link is too long for a QR code.');
    }

    const bits = [];
    function appendBits(val, len) {
      for (let i = len - 1; i >= 0; i -= 1) {
        bits.push((val >>> i) & 1);
      }
    }

    appendBits(0b0100, 4); // Byte mode
    appendBits(dataBytes.length, ver <= 9 ? 8 : 16);
    for (let i = 0; i < dataBytes.length; i += 1) {
      appendBits(dataBytes[i], 8);
    }

    const dataCapBits = getDataCodewords(ver, ecc) * 8;
    appendBits(0, Math.min(4, dataCapBits - bits.length));
    appendBits(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < dataCapBits; pad = pad === 0xec ? 0x11 : 0xec) {
      appendBits(pad, 8);
    }

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byteVal = 0;
      for (let j = 0; j < 8; j += 1) {
        byteVal = (byteVal << 1) | bits[i + j];
      }
      dataCw.push(byteVal);
    }

    const rawCw = Math.floor(getNumRawDataModules(ver) / 8);
    const numBlocks = NUM_BLOCKS[ecc][ver];
    const blockEccLen = ECC_PER_BLOCK[ecc][ver];
    const numShortBlocks = numBlocks - (rawCw % numBlocks);
    const shortBlockLen = Math.floor(rawCw / numBlocks);
    const div = rsDivisor(blockEccLen);

    const blocks = [];
    let k = 0;
    for (let i = 0; i < numBlocks; i += 1) {
      const datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      const dat = dataCw.slice(k, k + datLen);
      k += datLen;
      const eccBytes = rsRemainder(dat, div);
      if (i < numShortBlocks) dat.push(-1);
      blocks.push(dat.concat(eccBytes));
    }

    const allCw = [];
    for (let i = 0; i < blocks[0].length; i += 1) {
      for (let b = 0; b < blocks.length; b += 1) {
        if (blocks[b][i] !== -1) allCw.push(blocks[b][i]);
      }
    }

    const size = ver * 4 + 17;
    const modules = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

    function setFunc(x, y, dark) {
      modules[y][x] = dark;
      isFunc[y][x] = true;
    }

    for (let i = 0; i < size; i += 1) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    function drawFinder(cx, cy) {
      for (let dy = -4; dy <= 4; dy += 1) {
        for (let dx = -4; dx <= 4; dx += 1) {
          const xx = cx + dx;
          const yy = cy + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            const d = Math.max(Math.abs(dx), Math.abs(dy));
            setFunc(xx, yy, d !== 2 && d !== 4);
          }
        }
      }
    }

    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);

    const align = getAlignmentPositions(ver);
    for (let i = 0; i < align.length; i += 1) {
      for (let j = 0; j < align.length; j += 1) {
        if (
          (i === 0 && j === 0) ||
          (i === 0 && j === align.length - 1) ||
          (i === align.length - 1 && j === 0)
        ) {
          continue;
        }
        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            setFunc(align[i] + dx, align[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }

    function drawFormat(mask) {
      const data = (fmtEccBits << 3) | mask;
      let rem = data;
      for (let i = 0; i < 10; i += 1) {
        rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      }
      const b = ((data << 10) | rem) ^ 0x5412;
      for (let i = 0; i <= 5; i += 1) setFunc(8, i, ((b >>> i) & 1) !== 0);
      setFunc(8, 7, ((b >>> 6) & 1) !== 0);
      setFunc(8, 8, ((b >>> 7) & 1) !== 0);
      setFunc(7, 8, ((b >>> 8) & 1) !== 0);
      for (let i = 9; i < 15; i += 1) setFunc(14 - i, 8, ((b >>> i) & 1) !== 0);
      for (let i = 0; i < 8; i += 1) setFunc(size - 1 - i, 8, ((b >>> i) & 1) !== 0);
      for (let i = 8; i < 15; i += 1) setFunc(8, size - 15 + i, ((b >>> i) & 1) !== 0);
      setFunc(8, size - 8, true);
    }

    drawFormat(0);

    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i += 1) {
        rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      }
      const vb = (ver << 12) | rem;
      for (let i = 0; i < 18; i += 1) {
        const bit = ((vb >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    let bitIdx = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunc[y][x] && bitIdx < allCw.length * 8) {
            modules[y][x] = ((allCw[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
            bitIdx += 1;
          }
        }
      }
    }

    function applyMask(mask) {
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (isFunc[y][x]) continue;
          let inv = false;
          if (mask === 0) inv = (x + y) % 2 === 0;
          else if (mask === 1) inv = y % 2 === 0;
          else if (mask === 2) inv = x % 3 === 0;
          else if (mask === 3) inv = (x + y) % 3 === 0;
          else if (mask === 4) inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
          else if (mask === 5) inv = ((x * y) % 2) + ((x * y) % 3) === 0;
          else if (mask === 6) inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
          else inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
          if (inv) modules[y][x] = !modules[y][x];
        }
      }
    }

    function penaltyScore() {
      let pen = 0;
      for (let y = 0; y < size; y += 1) {
        let runC = modules[y][0];
        let runL = 1;
        for (let x = 1; x < size; x += 1) {
          if (modules[y][x] === runC) {
            runL += 1;
            if (runL === 5) pen += 3;
            else if (runL > 5) pen += 1;
          } else {
            runC = modules[y][x];
            runL = 1;
          }
        }
      }
      for (let x = 0; x < size; x += 1) {
        let runC = modules[0][x];
        let runL = 1;
        for (let y = 1; y < size; y += 1) {
          if (modules[y][x] === runC) {
            runL += 1;
            if (runL === 5) pen += 3;
            else if (runL > 5) pen += 1;
          } else {
            runC = modules[y][x];
            runL = 1;
          }
        }
      }
      for (let y = 0; y < size - 1; y += 1) {
        for (let x = 0; x < size - 1; x += 1) {
          const c = modules[y][x];
          if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
            pen += 3;
          }
        }
      }
      return pen;
    }

    let bestMask = 0;
    let bestPen = Infinity;
    for (let m = 0; m < 8; m += 1) {
      applyMask(m);
      drawFormat(m);
      const p = penaltyScore();
      if (p < bestPen) {
        bestPen = p;
        bestMask = m;
      }
      applyMask(m);
    }

    applyMask(bestMask);
    drawFormat(bestMask);
    return { version: ver, size, modules, ecc };
  }

  /**
   * Render a crisp, print-ready branded QR invite/result card onto a canvas.
   */
  async function renderQrCard(url, meta) {
    const qr = encodeQR(url, 'L');
    const W = 900;
    const H = 1140;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Warm archival paper card background
    ctx.fillStyle = '#FDFBF7';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#DDD5C7';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Header
    ctx.fillStyle = '#C83E37';
    ctx.font = '500 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('★  other half', W / 2, 90);

    ctx.fillStyle = '#1C1917';
    ctx.font = '400 44px "Instrument Serif", Georgia, serif';
    ctx.fillText(
      meta && meta.heading ? meta.heading : 'scan to finish your half',
      W / 2,
      146
    );

    // High-contrast crisp white QR frame with generous quiet zone
    const boxSize = 740;
    const boxX = (W - boxSize) / 2;
    const boxY = 182;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(boxX, boxY, boxSize, boxSize);
    ctx.strokeStyle = '#E5DED2';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxSize, boxSize);

    const quiet = 4;
    const totalMods = qr.size + quiet * 2;
    const modPx = Math.floor(boxSize / totalMods);
    const drawSize = modPx * totalMods;
    const ox = Math.floor(boxX + (boxSize - drawSize) / 2) + quiet * modPx;
    const oy = Math.floor(boxY + (boxSize - drawSize) / 2) + quiet * modPx;

    ctx.fillStyle = '#111111';
    for (let y = 0; y < qr.size; y += 1) {
      for (let x = 0; x < qr.size; x += 1) {
        if (qr.modules[y][x]) {
          ctx.fillRect(ox + x * modPx, oy + y * modPx, modPx, modPx);
        }
      }
    }

    // Footer metadata
    const subline =
      (meta && meta.subtitle) || '4 poses · 1 song · 2 cities';
    ctx.fillStyle = '#5B544C';
    ctx.font = '400 24px "JetBrains Mono", monospace';
    ctx.fillText(subline.toLowerCase(), W / 2, 992);

    ctx.fillStyle = '#8A8177';
    ctx.font = '400 21px "DM Sans", sans-serif';
    ctx.fillText(
      'scan with phone camera or Google Lens · works on any device',
      W / 2,
      1042
    );

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return { dataUrl, blob, version: qr.version, size: qr.size };
  }

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.QR = { encodeQR, renderQrCard };
})(window);
