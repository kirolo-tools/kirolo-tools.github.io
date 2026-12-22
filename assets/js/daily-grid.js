/* Daily Grid — the page around lib/grid.js.
 *
 * Holds the game state (picks, checks, solved), draws the board, and keeps the
 * day's progress in local storage so a refresh does not lose a game in flight.
 */
(function () {
  "use strict";

  var $ = KLui.$, $$ = KLui.$$, on = KLui.on;
  var G = window.KLgrid;

  function t(key, fallback) { return (window.KL && KL.t) ? KL.t(key, fallback) : fallback; }
  var N = 4;
  var DAY_STORE = KLui.storage("kl.grid.v1");
  var STATS_STORE = KLui.storage("kl.grid.stats.v1");
  var COLUMNS = "ABCD";

  var day = G.dayIndex();
  var puzzle = G.puzzle(day);

  var state = {
    picks: [-1, -1, -1, -1],
    marks: [null, null, null, null],   /* "right" | "wrong", from the last check */
    checks: [],
    solved: false,
    revealed: false
  };

  /* ---------- drawing ---------- */

  function buildBoard() {
    var html = "";
    for (var r = 0; r < N; r++) {
      html += '<div class="board-row">';
      html += '<span class="rowlab" aria-hidden="true">' + (r + 1) + "</span>";
      for (var c = 0; c < N; c++) {
        var cellLabel = t("dg.cell", "Row {r}, column {c}, {n}")
          .replace("{r}", r + 1).replace("{c}", COLUMNS.charAt(c)).replace("{n}", puzzle.grid[r][c]);
        html += '<button type="button" class="cell" data-r="' + r + '" data-c="' + c + '"' +
          ' aria-pressed="false" aria-label="' + cellLabel + '">' + puzzle.grid[r][c] + "</button>";
      }
      html += "</div>";
    }
    $("#board").innerHTML = html;
  }

  function paint() {
    $$(".cell").forEach(function (btn) {
      var r = +btn.getAttribute("data-r"), c = +btn.getAttribute("data-c");
      var chosen = state.picks[r] === c;
      btn.classList.toggle("on", chosen);
      btn.classList.toggle("hit", chosen && state.marks[r] === "right");
      btn.classList.toggle("miss", chosen && state.marks[r] === "wrong");
      btn.classList.toggle("answer", state.revealed && puzzle.cols[r] === c);
      btn.setAttribute("aria-pressed", chosen ? "true" : "false");
      btn.disabled = state.solved || state.revealed;
    });
  }

  function pickedCount() {
    var n = 0;
    for (var i = 0; i < N; i++) if (state.picks[i] >= 0) n++;
    return n;
  }

  function paintTotal() {
    var picked = pickedCount();
    var sum = G.picksSum(puzzle, state.picks);
    var el = $("#gridTotal");
    if (!picked) {
      el.textContent = t("dg.one", "Pick one number in each row.");
    } else if (picked < N) {
      el.textContent = t("dg.picked", "{p} of 4 rows picked \u00b7 running total {s}")
        .replace("{p}", picked).replace("{s}", sum);
    } else {
      var gap = Math.abs(sum - puzzle.target);
      el.textContent = gap === 0
        ? t("dg.total.exact", "Your total: {s} \u2014 that is the target.").replace("{s}", sum)
        : (sum < puzzle.target
          ? t("dg.total.short", "Your total: {s} \u2014 {g} short of {t}.")
            .replace("{s}", sum).replace("{g}", gap).replace("{t}", puzzle.target)
          : t("dg.total.over", "Your total: {s} \u2014 {g} over {t}.")
            .replace("{s}", sum).replace("{g}", gap).replace("{t}", puzzle.target));
    }
  }

  function paintCheck() {
    var left = G.ATTEMPTS - state.checks.length;
    var over = state.solved || state.revealed;
    $("#checkBtn").disabled = pickedCount() < N || left <= 0 || over;
    $("#clearBtn").disabled = over;
    var label = $("#gridTries");
    if (state.solved) label.textContent = t("dg.solved", "Solved");
    else if (state.revealed || left <= 0) label.textContent = t("dg.nochecks", "No checks left");
    else label.textContent = left === 1
      ? t("dg.check1", "{n} check left").replace("{n}", left)
      : t("dg.checks", "{n} checks left").replace("{n}", left);
  }

  function say(text, kind) {
    var el = $("#gridMsg");
    el.textContent = text || "";
    el.className = "grid-msg" + (kind ? " " + kind : "");
  }

  /* ---------- result ---------- */

  function answerText() {
    var vals = [];
    for (var r = 0; r < N; r++) vals.push(puzzle.grid[r][puzzle.cols[r]]);
    return vals.join(", ") + " \u2014 a total of " + puzzle.target;
  }

  function wrongMessage(grade) {
    var left = G.ATTEMPTS - state.checks.length;
    return grade.right + " of 4 rows right \u00b7 your total is " + Math.abs(grade.delta) +
      (grade.delta < 0 ? " short" : " over") + " \u00b7 " + left +
      (left === 1 ? " check left." : " checks left.");
  }

  function finish(win) {
    $("#resultLine").textContent = win
      ? "Daily Grid #" + day + " solved in " + state.checks.length + " of " + G.ATTEMPTS +
        " checks. The next grid opens at 00:00 UTC."
      : "Daily Grid #" + day + " got away \u2014 no checks left. A new grid opens at 00:00 UTC.";
    $("#shareBlock").textContent = G.shareText(puzzle, state.checks, win);
    $("#copyNote").textContent = "";
    $("#resultPanel").hidden = false;
    record(win);
  }

  function record(win) {
    var st = STATS_STORE.get({ played: 0, won: 0, streak: 0, best: 0, day: 0 });
    if (st.day === day) return;
    st.played += 1;
    if (win) {
      st.won += 1;
      st.streak = st.day === day - 1 ? st.streak + 1 : 1;
      if (st.streak > st.best) st.best = st.streak;
    } else {
      st.streak = 0;
    }
    st.day = day;
    STATS_STORE.set(st);
    paintStats(st);
  }

  function paintStats(st) {
    st = st || STATS_STORE.get(null);
    var el = $("#gridStats");
    if (!st || !st.played) { el.hidden = true; return; }
    var pct = Math.round((st.won / st.played) * 100);
    el.textContent = t("dg.stats", "Played {p} \u00b7 won {w} ({pct}%) \u00b7 streak {s} \u00b7 best {b}")
      .replace("{p}", st.played).replace("{w}", st.won).replace("{pct}", pct)
      .replace("{s}", st.streak).replace("{b}", st.best);
    el.hidden = false;
  }

  /* ---------- play ---------- */

  function onCellClick(e) {
    var btn = e.target.closest ? e.target.closest(".cell") : null;
    if (!btn || state.solved || state.revealed) return;
    var r = +btn.getAttribute("data-r"), c = +btn.getAttribute("data-c");
    if (state.picks[r] === c) {
      state.picks[r] = -1;
    } else {
      for (var i = 0; i < N; i++) {
        if (i !== r && state.picks[i] === c) { state.picks[i] = -1; state.marks[i] = null; }
      }
      state.picks[r] = c;
    }
    state.marks[r] = null;
    say("", "");
    paint();
    paintTotal();
    paintCheck();
    save();
  }

  function clearPicks() {
    if (state.solved || state.revealed) return;
    state.picks = [-1, -1, -1, -1];
    state.marks = [null, null, null, null];
    say("", "");
    paint();
    paintTotal();
    paintCheck();
    save();
  }

  function check() {
    if (state.solved || state.revealed || state.checks.length >= G.ATTEMPTS) return;
    if (!G.validPicks(state.picks)) return;
    var grade = G.grade(puzzle, state.picks.slice());
    state.checks.push(grade);
    state.marks = grade.hits.map(function (h) { return h ? "right" : "wrong"; });
    if (grade.solved) {
      state.solved = true;
      say("Solved in " + state.checks.length + " of " + G.ATTEMPTS + " checks.", "ok");
      finish(true);
    } else if (state.checks.length >= G.ATTEMPTS) {
      state.revealed = true;
      say("Out of checks. The answer was " + answerText() + ".", "err");
      finish(false);
    } else {
      say(wrongMessage(grade), "warn");
    }
    paint();
    paintTotal();
    paintCheck();
    save();
  }

  /* ---------- copy ---------- */

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function copyResult() {
    var text = $("#shareBlock").textContent;
    var note = $("#copyNote");
    if (!text) return;
    function done(ok) {
      note.textContent = ok ? "Copied \u2014 paste it in a chat or a post."
        : "Copy blocked by the browser. Select the block above and copy it.";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); },
        function () { done(fallbackCopy(text)); });
    } else {
      done(fallbackCopy(text));
    }
  }

  /* ---------- remember the day ---------- */

  function save() {
    DAY_STORE.set({
      day: day, picks: state.picks, marks: state.marks,
      checks: state.checks, solved: state.solved, revealed: state.revealed
    });
  }

  function load() {
    var saved = DAY_STORE.get(null);
    if (!saved || saved.day !== day) return;
    if (!saved.picks || saved.picks.length !== N) return;
    if (saved.checks && saved.checks.length > G.ATTEMPTS) return;
    state.picks = saved.picks;
    state.marks = saved.marks || [null, null, null, null];
    state.checks = saved.checks || [];
    state.solved = !!saved.solved;
    state.revealed = !!saved.revealed;
  }

  function replay() {
    var last = state.checks[state.checks.length - 1];
    if (state.solved) {
      say("Solved in " + state.checks.length + " of " + G.ATTEMPTS + " checks.", "ok");
      finish(true);
    } else if (state.revealed) {
      say("Out of checks. The answer was " + answerText() + ".", "err");
      finish(false);
    } else if (last) {
      say(wrongMessage(last), "warn");
    }
  }

  /* ---------- start ---------- */

  function boot() {
    $("#gridDay").textContent = "Daily Grid #" + day;
    $("#gridDate").textContent = G.dateLabel(day);
    $("#gridTarget").textContent = String(puzzle.target);
    buildBoard();
    load();
    paintStats();
    paint();
    paintTotal();
    paintCheck();
    replay();
    on($("#board"), "click", onCellClick);
    on($("#checkBtn"), "click", check);
    on($("#clearBtn"), "click", clearPicks);
    on($("#copyBtn"), "click", copyResult);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
