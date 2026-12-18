/* Kitolo QR encoder — byte mode, versions 1–40, error levels L/M/Q/H.
 *
 * Pure arithmetic: no DOM, no network, no dependencies. The page and the test
 * suite load this same file, so what is tested is what ships.
 *
 * Layout follows ISO/IEC 18004: finder, timing and alignment patterns, the two
 * copies of the format information, the version information from version 7 up,
 * Reed–Solomon error correction per block with the interleaving the standard
 * prescribes, and the eight data masks with the penalty score that picks one.
 *
 * The returned matrix is an array of rows of 0/1 without a quiet zone; the
 * renderer adds the four-module margin.
 */
var KLqr = (function () {
  "use strict";

  var LEVELS = { L: 0, M: 1, Q: 2, H: 3 };
  /* The two-bit error-level indicator used inside the format information. */
  var LEVEL_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  var ECC_PERCENT = { L: 7, M: 15, Q: 25, H: 30 };
  var MAX_VERSION = 40;

  /* [error codewords per block, blocks of size A, data codewords per A,
   *  blocks of size B, data codewords per B] for versions 1..40. */
  var RS = {
    L: [
      [7,1,19,0,0],[10,1,34,0,0],[15,1,55,0,0],[20,1,80,0,0],[26,1,108,0,0],
      [18,2,68,0,0],[20,2,78,0,0],[24,2,97,0,0],[30,2,116,0,0],[18,2,68,2,69],
      [20,4,81,0,0],[24,2,92,2,93],[26,4,107,0,0],[30,3,115,1,116],[22,5,87,1,88],
      [24,5,98,1,99],[28,1,107,5,108],[30,5,120,1,121],[28,3,113,4,114],[28,3,107,5,108],
      [28,4,116,4,117],[28,2,111,7,112],[30,4,121,5,122],[30,6,117,4,118],[26,8,106,4,107],
      [28,10,114,2,115],[30,8,122,4,123],[30,3,117,10,118],[30,7,116,7,117],[30,5,115,10,116],
      [30,13,115,3,116],[30,17,115,0,0],[30,17,115,1,116],[30,13,115,6,116],[30,12,121,7,122],
      [30,6,121,14,122],[30,17,122,4,123],[30,4,122,18,123],[30,20,117,4,118],[30,19,118,6,119]
    ],
    M: [
      [10,1,16,0,0],[16,1,28,0,0],[26,1,44,0,0],[18,2,32,0,0],[24,2,43,0,0],
      [16,4,27,0,0],[18,4,31,0,0],[22,2,38,2,39],[22,3,36,2,37],[26,4,43,1,44],
      [30,1,50,4,51],[22,6,36,2,37],[22,8,37,1,38],[24,4,40,5,41],[24,5,41,5,42],
      [28,7,45,3,46],[28,10,46,1,47],[26,9,43,4,44],[26,3,44,11,45],[26,3,41,13,42],
      [26,17,42,0,0],[28,17,46,0,0],[28,4,47,14,48],[28,6,45,14,46],[28,8,47,13,48],
      [28,19,46,4,47],[28,22,45,3,46],[28,3,45,23,46],[28,21,45,7,46],[28,19,47,10,48],
      [28,2,46,29,47],[28,10,46,23,47],[28,14,46,21,47],[28,14,46,23,47],[28,12,47,26,48],
      [28,6,47,34,48],[28,29,46,14,47],[28,13,46,32,47],[28,40,47,7,48],[28,18,47,31,48]
    ],
    Q: [
      [13,1,13,0,0],[22,1,22,0,0],[18,2,17,0,0],[26,2,24,0,0],[18,2,15,2,16],
      [24,4,19,0,0],[18,2,14,4,15],[22,4,18,2,19],[20,4,16,4,17],[24,6,19,2,20],
      [28,4,22,4,23],[26,4,20,6,21],[24,8,20,4,21],[20,11,16,5,17],[30,5,24,7,25],
      [24,15,19,2,20],[28,1,22,15,23],[28,17,22,1,23],[26,17,21,4,22],[30,15,24,5,25],
      [28,17,22,6,23],[30,7,24,16,25],[30,11,24,14,25],[30,11,24,16,25],[30,7,24,22,25],
      [28,28,22,6,23],[30,8,23,26,24],[30,4,24,31,25],[30,1,23,37,24],[30,15,24,25,25],
      [30,42,24,1,25],[30,10,24,35,25],[30,29,24,19,25],[30,44,24,7,25],[30,39,24,14,25],
      [30,46,24,10,25],[30,49,24,10,25],[30,48,24,14,25],[30,43,24,22,25],[30,34,24,34,25]
    ],
    H: [
      [17,1,9,0,0],[28,1,16,0,0],[22,2,13,0,0],[16,4,9,0,0],[22,2,11,2,12],
      [28,4,15,0,0],[26,4,13,1,14],[26,4,14,2,15],[24,4,12,4,13],[28,6,15,2,16],
      [24,3,12,8,13],[28,7,14,4,15],[22,12,11,4,12],[24,11,12,5,13],[24,11,12,7,13],
      [30,3,15,13,16],[28,2,14,17,15],[28,2,14,19,15],[26,9,13,16,14],[28,15,15,10,16],
      [30,19,16,6,17],[24,34,13,0,0],[30,16,15,14,16],[30,30,16,2,17],[30,22,15,13,16],
      [30,33,16,4,17],[30,12,15,28,16],[30,11,15,31,16],[30,19,15,26,16],[30,23,15,25,16],
      [30,23,15,28,16],[30,19,15,35,16],[30,11,15,46,16],[30,59,16,1,17],[30,22,15,41,16],
      [30,2,15,64,16],[30,24,15,46,16],[30,42,15,32,16],[30,10,15,67,16],[30,20,15,61,16]
    ]
  };

  /* Centres of the alignment patterns, per version (index version - 1). */
  var ALIGN = [
    [],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],
    [6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],
    [6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],
    [6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],
    [6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],
    [6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],
    [6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]
  ];

  /* ---------- GF(256), polynomial 0x11D ---------- */
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1, i;
    for (i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function mul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  var GEN = {};
  /* Generator polynomial for `degree` error codewords, highest power first. */
  function generator(degree) {
    if (GEN[degree]) return GEN[degree];
    var g = [1], i, j, next;
    for (i = 0; i < degree; i++) {
      next = new Array(g.length + 1);
      for (j = 0; j < next.length; j++) next[j] = 0;
      for (j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= mul(g[j], EXP[i]);
      }
      g = next;
    }
    GEN[degree] = g;
    return g;
  }

  /* The `degree` error-correction codewords for one block of data codewords. */
  function ecc(data, degree) {
    var g = generator(degree);
    var rem = new Array(degree), i, j;
    for (i = 0; i < degree; i++) rem[i] = 0;
    for (i = 0; i < data.length; i++) {
      var factor = data[i] ^ rem[0];
      rem.shift();
      rem.push(0);
      for (j = 0; j < degree; j++) rem[j] ^= mul(g[j + 1], factor);
    }
    return rem;
  }

  /* ---------- bytes ---------- */
  function utf8(text) {
    var out = [], i, c, d, cp;
    for (i = 0; i < text.length; i++) {
      c = text.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length &&
                 (d = text.charCodeAt(i + 1)) >= 0xdc00 && d <= 0xdfff) {
        cp = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
    }
    return out;
  }

  /* ---------- capacity ---------- */
  function layout(version, level) {
    var row = RS[level][version - 1], groups = [];
    if (row[1]) groups.push([row[1], row[2]]);
    if (row[3]) groups.push([row[3], row[4]]);
    return { ec: row[0], groups: groups };
  }

  function dataCodewords(version, level) {
    var g = layout(version, level), n = 0, i;
    for (i = 0; i < g.groups.length; i++) n += g.groups[i][0] * g.groups[i][1];
    return n;
  }

  function countBits(version) { return version < 10 ? 8 : 16; }

  function fits(bytes, version, level) {
    return 4 + countBits(version) + bytes * 8 <= dataCodewords(version, level) * 8;
  }

  /* Largest number of bytes (or plain ASCII characters) one version holds. */
  function capacity(level, version) {
    var v = version || MAX_VERSION;
    return Math.floor((dataCodewords(v, level) * 8 - 4 - countBits(v)) / 8);
  }

  /* ---------- bit stream and codewords ---------- */
  function codewords(bytes, version, level) {
    var bits = [], i, j, b;
    function push(value, length) {
      for (var k = length - 1; k >= 0; k--) bits.push((value >>> k) & 1);
    }
    push(4, 4);                                  /* byte mode */
    push(bytes.length, countBits(version));
    for (i = 0; i < bytes.length; i++) push(bytes[i], 8);

    var room = dataCodewords(version, level) * 8;
    push(0, Math.min(4, room - bits.length));     /* terminator */
    while (bits.length % 8) bits.push(0);

    var data = [];
    for (i = 0; i < bits.length; i += 8) {
      b = 0;
      for (j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    var pad = [0xec, 0x11], p = 0;
    while (data.length < dataCodewords(version, level)) data.push(pad[p++ % 2]);
    return data;
  }

  function interleave(data, version, level) {
    var g = layout(version, level), blocks = [], i, k, idx = 0, g2, maxLen = 0;
    for (i = 0; i < g.groups.length; i++) {
      for (k = 0; k < g.groups[i][0]; k++) {
        var chunk = data.slice(idx, idx + g.groups[i][1]);
        idx += g.groups[i][1];
        blocks.push({ d: chunk, e: ecc(chunk, g.ec) });
        if (chunk.length > maxLen) maxLen = chunk.length;
      }
    }
    var out = [];
    for (i = 0; i < maxLen; i++) {
      for (g2 = 0; g2 < blocks.length; g2++) {
        if (i < blocks[g2].d.length) out.push(blocks[g2].d[i]);
      }
    }
    for (i = 0; i < g.ec; i++) {
      for (g2 = 0; g2 < blocks.length; g2++) out.push(blocks[g2].e[i]);
    }
    return out;
  }

  /* ---------- the module grid ---------- */
  function maskOn(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  }

  function build(version, level, mask, words) {
    var size = version * 4 + 17, r, c, i, x, y, dy, dx;
    var m = [], fn = [];
    for (r = 0; r < size; r++) {
      m.push(new Array(size));
      fn.push(new Array(size));
      for (c = 0; c < size; c++) { m[r][c] = 0; fn[r][c] = false; }
    }
    function set(px, py, dark) {
      if (px < 0 || py < 0 || px >= size || py >= size) return;
      m[py][px] = dark ? 1 : 0;
      fn[py][px] = true;
    }

    /* timing patterns */
    for (i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }

    /* finder patterns with their separators (chebyshev distance from the centre) */
    var centres = [[3, 3], [size - 4, 3], [3, size - 4]];
    for (i = 0; i < centres.length; i++) {
      for (dy = -4; dy <= 4; dy++) {
        for (dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy));
          set(centres[i][0] + dx, centres[i][1] + dy, dist !== 2 && dist !== 4);
        }
      }
    }

    /* alignment patterns, skipping the three finder corners */
    var pos = ALIGN[version - 1];
    for (i = 0; i < pos.length; i++) {
      for (var j = 0; j < pos.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) ||
            (i === pos.length - 1 && j === 0)) continue;
        for (dy = -2; dy <= 2; dy++) {
          for (dx = -2; dx <= 2; dx++) {
            set(pos[j] + dx, pos[i] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }

    /* format information, both copies, plus the permanently dark module */
    var data = (LEVEL_BITS[level] << 3) | mask, rem = data;
    for (i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var format = ((data << 10) | rem) ^ 0x5412;
    function fbit(n) { return ((format >>> n) & 1) === 1; }
    for (i = 0; i <= 5; i++) set(8, i, fbit(i));
    set(8, 7, fbit(6));
    set(8, 8, fbit(7));
    set(7, 8, fbit(8));
    for (i = 9; i < 15; i++) set(14 - i, 8, fbit(i));
    for (i = 0; i < 8; i++) set(size - 1 - i, 8, fbit(i));
    for (i = 8; i < 15; i++) set(8, size - 15 + i, fbit(i));
    set(8, size - 8, true);

    /* version information from version 7 up */
    if (version >= 7) {
      rem = version;
      for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      var vbits = (version << 12) | rem;
      for (i = 0; i < 18; i++) {
        var bit = ((vbits >>> i) & 1) === 1;
        var a = size - 11 + (i % 3), b = Math.floor(i / 3);
        set(a, b, bit);
        set(b, a, bit);
      }
    }

    /* data, two-module-wide columns walked right to left, skipping column 6 */
    var index = 0, total = words.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var side = 0; side < 2; side++) {
          x = right - side;
          var upward = ((right + 1) & 2) === 0;
          y = upward ? size - 1 - vert : vert;
          if (fn[y][x]) continue;
          var value = 0;
          if (index < total) {
            value = (words[index >> 3] >>> (7 - (index & 7))) & 1;
            index++;
          }
          m[y][x] = value ^ (maskOn(mask, x, y) ? 1 : 0);
        }
      }
    }
    return m;
  }

  /* The standard's four penalty rules; the lowest score wins the mask. */
  function penalty(m) {
    var size = m.length, score = 0, r, c, i, run, dark = 0;
    var finder = [[1,0,1,1,1,0,1,0,0,0,0], [0,0,0,0,1,0,1,1,1,0,1]];

    for (r = 0; r < size; r++) {
      run = 1;
      for (c = 1; c < size; c++) {
        if (m[r][c] === m[r][c - 1]) { run++; } else { if (run >= 5) score += 3 + run - 5; run = 1; }
      }
      if (run >= 5) score += 3 + run - 5;
      run = 1;
      for (c = 1; c < size; c++) {
        if (m[c][r] === m[c - 1][r]) { run++; } else { if (run >= 5) score += 3 + run - 5; run = 1; }
      }
      if (run >= 5) score += 3 + run - 5;
    }

    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        var v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
      }
    }

    for (r = 0; r < size; r++) {
      for (c = 0; c + 11 <= size; c++) {
        for (var p = 0; p < 2; p++) {
          var hitRow = true, hitCol = true;
          for (i = 0; i < 11; i++) {
            if (m[r][c + i] !== finder[p][i]) hitRow = false;
            if (m[c + i][r] !== finder[p][i]) hitCol = false;
          }
          if (hitRow) score += 40;
          if (hitCol) score += 40;
        }
      }
    }

    for (r = 0; r < size; r++) for (c = 0; c < size; c++) dark += m[r][c];
    score += 10 * Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5);
    return score;
  }

  /* ---------- public ---------- */
  function encode(text, options) {
    var opts = options || {};
    var level = String(opts.ec || "M").toUpperCase();
    if (!LEVELS.hasOwnProperty(level)) level = "M";
    var bytes = utf8(text == null ? "" : String(text));
    if (!bytes.length) return { error: "empty" };

    var version = Math.floor(opts.version || 0);
    if (version) {
      if (version < 1 || version > MAX_VERSION) return { error: "version" };
      if (!fits(bytes.length, version, level)) return { error: "long" };
    } else {
      version = 0;
      for (var v = 1; v <= MAX_VERSION; v++) {
        if (fits(bytes.length, v, level)) { version = v; break; }
      }
      if (!version) return { error: "long" };
    }

    var words = interleave(codewords(bytes, version, level), version, level);
    var masks = (opts.mask == null) ? [0, 1, 2, 3, 4, 5, 6, 7] : [Math.floor(opts.mask) & 7];
    var best = null, bestMask = 0, bestScore = Infinity;
    for (var i = 0; i < masks.length; i++) {
      var matrix = build(version, level, masks[i], words);
      var score = penalty(matrix);
      if (score < bestScore) { best = matrix; bestScore = score; bestMask = masks[i]; }
    }

    return {
      error: null,
      bytes: bytes.length,
      version: version,
      ec: level,
      mask: bestMask,
      size: best.length,
      score: bestScore,
      matrix: best
    };
  }

  /* One <path> run per row: the download is a few kilobytes, not a tile grid. */
  function pathData(matrix, quiet) {
    var n = matrix.length, q = quiet == null ? 4 : quiet, d = "", r, c, start;
    for (r = 0; r < n; r++) {
      c = 0;
      while (c < n) {
        if (!matrix[r][c]) { c++; continue; }
        start = c;
        while (c < n && matrix[r][c]) c++;
        d += "M" + (start + q) + " " + (r + q) + "h" + (c - start) + "v1h-" + (c - start) + "z";
      }
    }
    return d;
  }

  function svg(result, quiet, pixels) {
    var q = quiet == null ? 4 : quiet;
    var span = result.size + q * 2;
    var px = pixels ? Math.max(48, Math.floor(pixels)) : span;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + span + " " + span +
      '" width="' + px + '" height="' + px + '" shape-rendering="crispEdges">' +
      '<rect width="' + span + '" height="' + span + '" fill="#ffffff"/>' +
      '<path d="' + pathData(result.matrix, q) + '" fill="#000000"/></svg>';
  }

  /* A phone number typed by hand becomes a tel: URI: digits, hyphens and one
   * leading + survive, everything else is dropped. Empty under 3 digits. */
  function telUri(raw) {
    var s = String(raw == null ? "" : raw).replace(/[^\d+\-]/g, "");
    var plus = s.charAt(0) === "+";
    s = s.replace(/\+/g, "").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");
    if (plus) s = "+" + s;
    return s.replace(/\D/g, "").length >= 3 ? "tel:" + s : "";
  }

  return {
    encode: encode,
    svg: svg,
    pathData: pathData,
    telUri: telUri,
    capacity: capacity,
    dataCodewords: dataCodewords,
    utf8: utf8,
    levels: ["L", "M", "Q", "H"],
    eccPercent: ECC_PERCENT,
    MAX_VERSION: MAX_VERSION
  };
})();
