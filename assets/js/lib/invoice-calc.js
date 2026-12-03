/* Pure invoice math + English amount-in-words. No DOM: shared with the tests. */
var KLinv = (function () {
  "use strict";

  function n(v) {
    var x = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, ""));
    return isFinite(x) ? x : 0;
  }
  function round(v, dp) {
    var f = Math.pow(10, dp == null ? 2 : dp);
    return Math.round((v + (v >= 0 ? Number.EPSILON : -Number.EPSILON)) * f) / f;
  }
  function digitsFor(currency) {
    return typeof KLCurrency !== "undefined" ? KLCurrency.digits(currency) : 2;
  }

  /* items: [{desc, qty, unit}]  opts: {discountType:"percent"|"amount", discountValue, taxRate, shipping, currency} */
  function compute(items, opts) {
    opts = opts || {};
    var dp = digitsFor(opts.currency);
    var lines = [], subtotal = 0, qtyTotal = 0;
    (items || []).forEach(function (it) {
      var qty = n(it.qty), unit = n(it.unit);
      var amount = round(qty * unit, dp);
      if (!String(it.desc || "").trim() && !unit) return; /* blank row */
      subtotal += amount;
      qtyTotal += qty;
      lines.push({ desc: String(it.desc || ""), qty: qty, unit: unit, amount: amount });
    });
    subtotal = round(subtotal, dp);

    var dtype = opts.discountType === "amount" ? "amount" : "percent";
    var dval = n(opts.discountValue);
    var disc = dtype === "amount" ? Math.min(dval, subtotal) : subtotal * dval / 100;
    disc = round(Math.max(0, disc), dp);

    var shipping = round(Math.max(0, n(opts.shipping)), dp);
    var taxable = round(subtotal - disc + shipping, dp);
    var taxRate = n(opts.taxRate);
    var tax = round(taxable * taxRate / 100, dp);
    var total = round(taxable + tax, dp);

    return {
      lines: lines,
      count: lines.length,
      qtyTotal: round(qtyTotal, 3),
      subtotal: subtotal,
      discountType: dtype,
      discountValue: dval,
      discount: disc,
      shipping: shipping,
      taxable: taxable,
      taxRate: taxRate,
      tax: tax,
      total: total,
      currency: opts.currency || "USD",
      dp: dp
    };
  }

  var ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
    "eighteen", "nineteen"];
  var TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  var SCALE = ["", "thousand", "million", "billion", "trillion"];

  function under1000(x) {
    var out = [];
    if (x >= 100) {
      out.push(ONES[Math.floor(x / 100)] + " hundred");
      x = x % 100;
    }
    if (x >= 20) {
      var t = TENS[Math.floor(x / 10)];
      var r = x % 10;
      out.push(r ? t + "-" + ONES[r] : t);
    } else if (x > 0) {
      out.push(ONES[x]);
    }
    return out.join(" ");
  }

  /* 1234 -> "one thousand two hundred thirty-four" */
  function words(value) {
    var num = Math.floor(Math.abs(round(n(value), 0)));
    if (!isFinite(num)) return "zero";
    if (num === 0) return "zero";
    var parts = [], scale = 0;
    while (num > 0 && scale < SCALE.length) {
      var chunk = num % 1000;
      if (chunk) {
        var w = under1000(chunk);
        parts.unshift(SCALE[scale] ? w + " " + SCALE[scale] : w);
      }
      num = Math.floor(num / 1000);
      scale++;
    }
    return parts.join(" ");
  }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /* 1234.56, "USD" -> "US dollars one thousand two hundred thirty-four and 56/100 only" */
  function amountInWords(amount, currency) {
    var dp = digitsFor(currency);
    var value = round(n(amount), dp);
    var whole = Math.floor(Math.abs(value));
    var frac = Math.round((Math.abs(value) - whole) * Math.pow(10, dp));
    if (frac >= Math.pow(10, dp)) { whole += 1; frac = 0; }
    var name = (typeof KLCurrency !== "undefined" ? KLCurrency.get(currency).n : "US dollars");
    var tail = dp === 0 ? "" : " and " + String(frac).padStart(dp, "0") + "/" + "1" + "0".repeat(dp);
    return cap(name) + " " + words(whole) + tail + " only";
  }

  return {
    num: n, round: round, compute: compute,
    words: words, amountInWords: amountInWords, cap: cap, digitsFor: digitsFor
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = KLinv;
