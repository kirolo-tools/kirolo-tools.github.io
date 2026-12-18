/* Loan calculator page: inputs, the summary figures and the two schedule
 * tables. The maths lives in lib/loan.js; the currency table in lib/currency.js. */
(function () {
  "use strict";

  var $ = KLui.$, $$ = KLui.$$, on = KLui.on;
  var tabs = $$("[role=tab]");
  var last = null;

  function val(id) {
    var v = parseFloat($("#" + id).value);
    return isFinite(v) ? v : 0;
  }
  function cur() { return $("#lcCurrency").value || "USD"; }
  function money(v) { return KLui.money(v, cur()); }
  function num(v) { return KLui.num(v, 0); }
  function pct1(v) { return KL.t("lc.pct", "{v}%").replace("{v}", KLui.num(v, 1)); }
  function isFlat() { return $("#lcType").value === "flat"; }
  function termMonths() { return KLloan.months(val("lcTerm"), $("#lcUnit").value); }

  function opts(extra) {
    return {
      amount: val("lcAmount"), rate: val("lcRate"), count: termMonths(),
      flat: isFlat(), upfront: val("lcFee"), monthly: val("lcFeeM"), extra: extra || 0,
      digits: KLCurrency.digits(cur())
    };
  }

  /* "1 year 6 months", "8 months" */
  function termText(m) {
    var y = Math.floor(m / 12), mo = m % 12, out = [];
    if (y) out.push(y + " " + KL.t(y === 1 ? "lc.year1" : "lc.years", y === 1 ? "year" : "years"));
    if (mo) out.push(mo + " " + KL.t(mo === 1 ? "lc.month1" : "lc.months", mo === 1 ? "month" : "months"));
    return out.join(" ") || ("0 " + KL.t("lc.months", "months"));
  }

  function fillCurrencies() {
    var box = $("#lcCurrency"), html = "";
    KLCurrency.list.forEach(function (c) {
      html += '<option value="' + c.c + '"' + (c.c === KLui.defaultCurrency() ? " selected" : "") + ">" +
        c.c + " " + KLui.esc(c.s) + "</option>";
    });
    box.innerHTML = html;
  }

  function renderYears(r) {
    var html = "";
    KLloan.years(r.rows).forEach(function (y) {
      html += "<tr><td>" + KL.t("lc.year", "Year") + " " + y.n + "</td><td>" + money(y.paid) +
        "</td><td>" + money(y.interest) + "</td><td>" + money(y.balance) + "</td></tr>";
    });
    $("#lcYearBody").innerHTML = html;
    $("#lcYearNote").textContent = r.months + " " + KL.t("lc.payments", "payments") +
      " · " + termText(r.months);
    var share = r.total > 0 ? (r.interest / r.total) * 100 : 0;
    $("#lcInsight").textContent = r.payment > 0
      ? KL.t("lc.insight", "Interest makes up {v} of everything you repay.").replace("{v}", pct1(share))
      : "";
  }

  function renderAll(r) {
    var html = "";
    r.rows.forEach(function (row) {
      html += "<tr><td>" + row.i + "</td><td>" + money(row.paid) + "</td><td>" +
        money(row.interest) + "</td><td>" + money(row.balance) + "</td></tr>";
    });
    $("#lcAllBody").innerHTML = html;
  }

  function renderEarly(base) {
    var box = $("#lcExtra"), note = $("#lcEarlyFlat");
    box.disabled = isFlat();
    note.hidden = !isFlat();
    if (isFlat()) {
      $("#lcEarlyTerm").textContent = "—";
      $("#lcEarlyMonths").textContent = "—";
      $("#lcEarlySave").textContent = "—";
      return;
    }
    var extra = Math.max(0, val("lcExtra"));
    var r = extra > 0 ? KLloan.compute(opts(extra)) : base;
    $("#lcEarlyTerm").textContent = termText(r.months);
    $("#lcEarlyMonths").textContent = String(Math.max(0, base.months - r.months));
    $("#lcEarlySave").textContent = money(Math.max(0, base.total - r.total));
  }

  function render() {
    var r = KLloan.compute(opts(0));
    last = r;
    $("#lcPay").textContent = r.payment > 0 ? money(r.payment) : "—";
    $("#lcPayAll").textContent = r.payment > 0 ? money(r.payAll) : "—";
    $("#lcInterest").textContent = r.payment > 0 ? money(r.interest) : "—";
    $("#lcFees").textContent = r.payment > 0 ? money(r.fees) : "—";
    $("#lcTotal").textContent = r.payment > 0 ? money(r.total) : "—";
    $("#lcReal").textContent = r.realAnnual === null ? "—" : pct1(r.realAnnual);
    $("#lcPayTerm").textContent = termText(r.months);
    renderYears(r);
    if (!$("#panel-lc-all").hidden) renderAll(r);
    renderEarly(r);
  }
  var renderSoon = KLui.debounce(render, 60);

  /* The hint under "How interest is charged" follows the choice. */
  function renderTypeHint() {
    var el = $("#lcTypeHint"), flat = isFlat();
    var key = flat ? "lc.type.hint.f" : "lc.type.hint.r";
    var en = flat
      ? "Interest is charged on the full amount for the whole term and split across the payments, so it costs more than the same rate on a reducing balance."
      : "Interest is charged on the unpaid balance, so the interest portion of each payment falls as you repay.";
    el.setAttribute("data-i18n", key);
    el.setAttribute("data-en", en);
    el.textContent = KL.t(key, en);
  }

  /* ---- tabs ---- */
  function select(id) {
    tabs.forEach(function (t) {
      var on_ = t.id === id;
      t.setAttribute("aria-selected", on_ ? "true" : "false");
      t.tabIndex = on_ ? 0 : -1;
      var panel = $("#" + t.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on_;
    });
    if (id === "tab-lc-all" && last) renderAll(last);
  }
  tabs.forEach(function (t, i) {
    on(t, "click", function () {
      select(t.id);
      if (history.replaceState) history.replaceState(null, "", "#" + t.getAttribute("aria-controls").replace("panel-lc-", ""));
    });
    on(t, "keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === "Home") next = tabs[0];
      if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); next.focus(); select(next.id); }
    });
  });

  fillCurrencies();

  var hash = (location.hash || "").replace("#", "");
  var known = { year: "tab-lc-year", all: "tab-lc-all", early: "tab-lc-early" };
  function fromHash() {
    var h = (location.hash || "").replace("#", "");
    if (known[h]) select(known[h]);
  }
  fromHash();
  on(window, "hashchange", fromHash);

  on(document, "input", function (e) {
    if (e.target && e.target.id === "lcType") return;
    if (e.target && e.target.id === "lcExtra") renderEarly(last);
    else renderSoon();
  });
  on(document, "change", function (e) {
    if (e.target && e.target.id === "lcType") { renderTypeHint(); render(); }
    else if (e.target && e.target.id === "lcCurrency") render();
    else if (e.target && e.target.id === "lcUnit") render();
    else if (e.target && e.target.id === "lcExtra") renderEarly(last);
  });
  on(document, "kl:locale", function () { renderTypeHint(); render(); });

  render();
})();
