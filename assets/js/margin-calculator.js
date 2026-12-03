/* Margin / discount / VAT / tip calculator. Pure maths in lib/margin.js. */
(function () {
  "use strict";

  var $ = KLui.$, $$ = KLui.$$, on = KLui.on;
  var tabs = $$("[role=tab]");

  function val(id) {
    var el = $("#" + id);
    var v = parseFloat(el.value);
    return isFinite(v) ? v : 0;
  }
  function fmt(v, dp) { return KLui.num(v, dp == null ? 2 : dp); }
  function pct(v) { return isFinite(v) ? fmt(v, 2) + "%" : "–"; }

  /* ---- margin ---- */
  function marginTab() {
    var cost = val("mCost"), price = val("mPrice");
    var r = KLcalc.margin(cost, price);
    $("#mProfit").textContent = fmt(r.profit);
    $("#mMargin").textContent = price > 0 ? pct(r.marginPct) : "–";
    $("#mMarkup").textContent = cost > 0 ? pct(r.markupPct) : "–";
    $("#mTen").textContent = fmt(r.profit * 10);

    var target = val("mTarget");
    var t = KLcalc.priceForMargin(cost, target);
    if (t === null) {
      $("#mTargetPrice").textContent = "–";
      $("#mTargetProfit").textContent = "–";
    } else {
      $("#mTargetPrice").textContent = fmt(t.price);
      $("#mTargetProfit").textContent = fmt(t.profit);
    }

    var fixed = val("mFixed");
    var row = $("#mBreakRow");
    if (fixed > 0 && r.profit > 0) {
      var units = KLcalc.breakEven(fixed, r.profit);
      $("#mBreak").textContent = units === null ? "–" : fmt(units, 0);
      row.style.display = "";
    } else {
      row.style.display = "none";
    }
  }

  /* ---- discount ---- */
  function discountTab() {
    var price = val("dPrice"), p1 = val("dPct"), p2 = val("dPct2");
    var r = KLcalc.discount(price, p1, p2 > 0 ? p2 : null);
    $("#dSave").textContent = fmt(r.savings);
    $("#dOff").textContent = pct(r.totalPct);
    $("#dFinal").textContent = fmt(r.final);

    var paid = val("rFinal"), rp = val("rPct");
    var back = KLcalc.originalFromDiscount(paid, rp);
    $("#rOrig").textContent = back === null ? "–" : fmt(back.original);
  }

  /* ---- vat ---- */
  function vatTab() {
    var mode = $("#vMode").value;
    var amount = val("vAmount"), rate = val("vRate");
    var r = mode === "remove" ? KLcalc.removeTax(amount, rate) : KLcalc.addTax(amount, rate);
    $("#vNet").textContent = fmt(r.net);
    $("#vTax").textContent = fmt(r.tax);
    $("#vGross").textContent = fmt(r.gross);
    var label = $("#vAmountLabel");
    var en = mode === "remove" ? "Amount including tax" : "Amount before tax";
    label.setAttribute("data-i18n", mode === "remove" ? "mc.vamount.gross" : "mc.vamount.net");
    label.setAttribute("data-en", en);
    label.textContent = KL.t(mode === "remove" ? "mc.vamount.gross" : "mc.vamount.net", en);
  }

  /* ---- tip ---- */
  function tipTab() {
    var r = KLcalc.tip(val("tBill"), val("tPct"), val("tPeople"));
    $("#tTip").textContent = fmt(r.tip);
    $("#tTotal").textContent = fmt(r.total);
    $("#tEach").textContent = fmt(r.perPerson);
  }

  function all() { marginTab(); discountTab(); vatTab(); tipTab(); }

  /* ---- tabs ---- */
  function select(id) {
    tabs.forEach(function (t) {
      var on_ = t.id === id;
      t.setAttribute("aria-selected", on_ ? "true" : "false");
      t.tabIndex = on_ ? 0 : -1;
      var panel = $("#" + t.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on_;
    });
  }
  tabs.forEach(function (t, i) {
    on(t, "click", function () { select(t.id); if (history.replaceState) history.replaceState(null, "", "#" + t.getAttribute("aria-controls").replace("panel-", "")); });
    on(t, "keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === "Home") next = tabs[0];
      if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); next.focus(); select(next.id); }
    });
  });

  var hash = (location.hash || "").replace("#", "");
  var known = { margin: "tab-margin", discount: "tab-discount", vat: "tab-vat", tax: "tab-vat", tip: "tab-tip" };
  if (known[hash]) select(known[hash]);

  on(document, "input", all);
  on(document, "change", all);
  on(document, "kl:locale", all);
  all();
})();
