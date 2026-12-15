/* Kitolo Daily Grid — puzzle logic with no DOM, so the tests run the same code
 * the page runs.
 *
 * One grid a day, chosen by the UTC day number alone: no server, no stored
 * puzzle list, nothing to fetch. Every grid is built so that exactly one set of
 * four numbers satisfies both rules (one per row, one per column) and adds up
 * to the target.
 *
 * The page loads common.js, then this file, then daily-grid.js.
 */
(function (w) {
  "use strict";

  var KLgrid = (w.KLgrid = {});

  var DAY_MS = 86400000;
  var SIZE = 4;
  var ATTEMPTS = 4;
  var MIN_VALUE = 10;              // two-digit numbers only: quicker to read, never ambiguous
  var MAX_VALUE = 99;
  var EPOCH = Date.UTC(2026, 11, 3);   // grid #1 opens on 3 December 2026

  /* every way to take one cell from each row, from four different columns */
  var PERMS = (function () {
    var out = [], a, b, c, d;
    for (a = 0; a < 4; a++) {
      for (b = 0; b < 4; b++) {
        if (b === a) continue;
        for (c = 0; c < 4; c++) {
          if (c === a || c === b) continue;
          d = 6 - a - b - c;
          out.push([a, b, c, d]);
        }
      }
    }
    return out;
  })();

  /* 32-bit integer mix (Math.imul keeps it inside 32 bits, so no two days
     can land on the same seed), then a small deterministic generator */
  function hash32(n) {
    n = (n | 0) ^ 0x9e3779b9;
    n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
    n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
    return (n ^ (n >>> 16)) >>> 0;
  }

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rnd) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function sumOf(grid, perm) {
    return grid[0][perm[0]] + grid[1][perm[1]] + grid[2][perm[2]] + grid[3][perm[3]];
  }

  /* pick a target reached by exactly one of the 24 arrangements */
  function build(day) {
    var rnd = rng(hash32(day * 2654435761 + 1013904223));
    var pool = [], v, tries, i;
    for (v = MIN_VALUE; v <= MAX_VALUE; v++) pool.push(v);

    for (tries = 0; tries < 80; tries++) {
      var bag = shuffle(pool.slice(), rnd);
      var grid = [bag.slice(0, 4), bag.slice(4, 8), bag.slice(8, 12), bag.slice(12, 16)];

      var sums = [], counts = {}, min = Infinity, max = -Infinity;
      for (i = 0; i < PERMS.length; i++) {
        var s = sumOf(grid, PERMS[i]);
        sums[i] = s;
        counts[s] = (counts[s] || 0) + 1;
        if (s < min) min = s;
        if (s > max) max = s;
      }

      var unique = [];
      for (i = 0; i < PERMS.length; i++) {
        /* an extreme total is usually "the smallest (or biggest) number in each
           row", which gives the answer away before the player thinks, and an
           answer that is the top or bottom value of three rows is a giveaway
           too */
        if (counts[sums[i]] !== 1 || sums[i] <= min + 8 || sums[i] >= max - 8) continue;
        if (PERMS[i][0] === 0 && PERMS[i][1] === 1 && PERMS[i][2] === 2) continue;  /* not the plain diagonal */
        var top = 0, low = 0;
        for (var r = 0; r < 4; r++) {
          var row = grid[r], val = row[PERMS[i][r]];
          if (val === Math.max(row[0], row[1], row[2], row[3])) top++;
          if (val === Math.min(row[0], row[1], row[2], row[3])) low++;
        }
        if (top < 3 && low < 3) unique.push(i);
      }

      if (unique.length) {
        var pick = unique[Math.floor(rnd() * unique.length)];
        return {
          day: day,
          grid: grid,
          cols: PERMS[pick].slice(),
          target: sums[pick],
          sums: sums,
          uniqueAt: unique.length
        };
      }
    }
    return null;
  }

  var cache = {};

  KLgrid.SIZE = SIZE;
  KLgrid.ATTEMPTS = ATTEMPTS;
  KLgrid.EPOCH = EPOCH;
  KLgrid.DAY_MS = DAY_MS;
  KLgrid.VALUE_RANGE = [MIN_VALUE, MAX_VALUE];

  /* 1-based day number: grid #1 on the EPOCH day, 0 the day before it */
  KLgrid.dayIndex = function (ms) {
    var t = ms === undefined ? Date.now() : ms;
    return Math.floor((t - EPOCH) / DAY_MS) + 1;
  };

  /* UTC midnight that starts a given day number */
  KLgrid.dateFor = function (day) {
    return new Date(EPOCH + (day - 1) * DAY_MS);
  };

  /* the whole puzzle for one day; always the same for the same day number */
  KLgrid.puzzle = function (day) {
    if (day === undefined) day = KLgrid.dayIndex();
    if (!cache[day]) cache[day] = build(day);
    return cache[day];
  };

  /* every arrangement that hits the target — exactly one for a real puzzle */
  KLgrid.solutions = function (p) {
    var out = [];
    for (var i = 0; i < PERMS.length; i++) {
      if (sumOf(p.grid, PERMS[i]) === p.target) out.push(PERMS[i].slice());
    }
    return out;
  };

  KLgrid.validPicks = function (picks) {
    if (!picks || picks.length !== SIZE) return false;
    var used = {};
    for (var r = 0; r < SIZE; r++) {
      var c = picks[r];
      if (typeof c !== "number" || c < 0 || c > 3) return false;
      if (used[c]) return false;
      used[c] = 1;
    }
    return true;
  };

  KLgrid.picksSum = function (p, picks) {
    var total = 0;
    for (var r = 0; r < SIZE; r++) {
      if (picks[r] >= 0) total += p.grid[r][picks[r]];
    }
    return total;
  };

  /* grade one check: which rows are right, the total and how far it is off */
  KLgrid.grade = function (p, picks) {
    var hits = [], right = 0, total = 0;
    for (var r = 0; r < SIZE; r++) {
      var ok = picks[r] === p.cols[r];
      hits.push(ok);
      if (ok) right++;
      total += p.grid[r][picks[r]];
    }
    return { hits: hits, right: right, sum: total, delta: total - p.target, solved: right === SIZE };
  };

  /* the emoji block, one row per check, one square per row of the grid */
  KLgrid.emojiRow = function (grade) {
    var out = "";
    for (var r = 0; r < SIZE; r++) out += grade.hits[r] ? "\uD83D\uDFE9" : "\u2B1B";
    return out;
  };

  KLgrid.shareText = function (p, checks, solved) {
    var score = solved ? checks.length : "X";
    var lines = ["Kitolo Daily Grid #" + p.day + " \u2014 " + score + "/" + ATTEMPTS];
    for (var i = 0; i < checks.length; i++) lines.push(KLgrid.emojiRow(checks[i]));
    lines.push("https://kirolo-tools.github.io/daily-puzzle.html");
    return lines.join("\n");
  };

  /* "Thursday, 3 December 2026" without relying on the visitor's locale */
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  KLgrid.dateLabel = function (day) {
    var d = KLgrid.dateFor(day);
    var loc = (typeof window !== "undefined" && window.KL && window.KL.locale) ? window.KL.locale() : "en";
    if (loc === "en") {
      return DAYS[d.getUTCDay()] + ", " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
    }
    try {
      return new Intl.DateTimeFormat(loc, {
        weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
      }).format(d);
    } catch (e) {
      return DAYS[d.getUTCDay()] + ", " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
    }
  };

  w.KLgrid = KLgrid;
  if (typeof module !== "undefined" && module.exports) module.exports = KLgrid;
})(typeof window !== "undefined" ? window : this);
