/* Pure money math for the margin / discount / tax / tip calculator.
 * No DOM, no globals besides KLcalc, so the same file runs in tests. */
var KLcalc = (function () {
  "use strict";

  function n(v) {
    var x = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, ""));
    return isFinite(x) ? x : 0;
  }
  function round(v, dp) {
    var f = Math.pow(10, dp == null ? 2 : dp);
    return Math.round((v + Number.EPSILON) * f) / f;
  }

  /* cost + selling price -> profit and both rate conventions */
  function margin(cost, price) {
    cost = n(cost); price = n(price);
    var profit = price - cost;
    return {
      cost: cost,
      price: price,
      profit: profit,
      marginPct: price > 0 ? (profit / price) * 100 : 0,
      markupPct: cost > 0 ? (profit / cost) * 100 : 0,
      /* how many units must be sold to cover a fixed cost, when given */
      breakEvenUnits: null
    };
  }

  function breakEven(fixedCost, unitProfit) {
    fixedCost = n(fixedCost); unitProfit = n(unitProfit);
    if (unitProfit <= 0) return null;
    return Math.ceil(fixedCost / unitProfit);
  }

  /* cost + wanted margin % -> price */
  function priceForMargin(cost, marginPct) {
    cost = n(cost); marginPct = n(marginPct);
    if (marginPct >= 100) return null;
    var price = cost / (1 - marginPct / 100);
    return { price: price, profit: price - cost, markupPct: cost > 0 ? ((price - cost) / cost) * 100 : 0 };
  }

  /* cost + wanted markup % -> price */
  function priceForMarkup(cost, markupPct) {
    cost = n(cost); markupPct = n(markupPct);
    var price = cost * (1 + markupPct / 100);
    return { price: price, profit: price - cost, marginPct: price > 0 ? ((price - cost) / price) * 100 : 0 };
  }

  function marginFromMarkup(markupPct) {
    var m = n(markupPct) / 100;
    return m === -1 ? 0 : (m / (1 + m)) * 100;
  }
  function markupFromMargin(marginPct) {
    var m = n(marginPct) / 100;
    return m >= 1 ? Infinity : (m / (1 - m)) * 100;
  }

  /* one or two stacked discounts */
  function discount(price, pct, extraPct) {
    price = n(price); pct = n(pct);
    var afterFirst = price * (1 - pct / 100);
    var final = extraPct == null ? afterFirst : afterFirst * (1 - n(extraPct) / 100);
    return {
      original: price,
      final: final,
      savings: price - final,
      totalPct: price > 0 ? ((price - final) / price) * 100 : 0,
      afterFirst: afterFirst
    };
  }

  /* final price + discount % -> what the price was */
  function originalFromDiscount(final, pct) {
    final = n(final); pct = n(pct);
    if (pct >= 100) return null;
    var original = final / (1 - pct / 100);
    return { original: original, savings: original - final };
  }

  /* tax / VAT: net -> gross and gross -> net */
  function addTax(net, rate) {
    net = n(net); rate = n(rate);
    var tax = net * rate / 100;
    return { net: net, tax: tax, gross: net + tax, rate: rate };
  }
  function removeTax(gross, rate) {
    gross = n(gross); rate = n(rate);
    var net = gross / (1 + rate / 100);
    return { net: net, tax: gross - net, gross: gross, rate: rate };
  }

  function tip(bill, pct, people) {
    bill = n(bill); pct = n(pct); people = Math.max(1, Math.floor(n(people) || 1));
    var tipAmount = bill * pct / 100;
    var total = bill + tipAmount;
    return {
      bill: bill, pct: pct, tip: tipAmount, total: total,
      people: people, perPerson: total / people, tipPerPerson: tipAmount / people
    };
  }

  function percentOf(part, whole) {
    part = n(part); whole = n(whole);
    return whole === 0 ? 0 : (part / whole) * 100;
  }

  return {
    num: n, round: round,
    margin: margin, breakEven: breakEven,
    priceForMargin: priceForMargin, priceForMarkup: priceForMarkup,
    marginFromMarkup: marginFromMarkup, markupFromMargin: markupFromMargin,
    discount: discount, originalFromDiscount: originalFromDiscount,
    addTax: addTax, removeTax: removeTax, tip: tip, percentOf: percentOf
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = KLcalc;
