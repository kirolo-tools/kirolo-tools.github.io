/* Loan maths: the monthly payment, the payment schedule, and the real yearly
 * cost of borrowing once fees are counted. No DOM, no network — the tests load
 * this same file, so the numbers on the page are the numbers under test.
 *
 * Money is rounded to the currency's smallest unit at every step, the way a
 * lender's statement is, so the rows of the schedule add up exactly to the
 * totals the page shows. */
var KLloan = (function () {
  "use strict";

  var MAX_MONTHS = 600;

  function n(v) { v = parseFloat(v); return isFinite(v) && v > 0 ? v : 0; }
  function nn(v) { v = parseFloat(v); return isFinite(v) ? v : 0; }

  /* Term in months, kept inside a sane range (1 month to 50 years). */
  function months(term, unit) {
    var m = Math.round(nn(term) * (unit === "y" ? 12 : 1));
    if (!isFinite(m) || m < 1) m = 1;
    if (m > MAX_MONTHS) m = MAX_MONTHS;
    return m;
  }

  function rate(annualPct) { return Math.max(0, nn(annualPct)) / 1200; }

  /* Round to the currency's smallest unit (2 for dollars, 0 for rupiah). */
  function money(v, digits) {
    var f = Math.pow(10, digits == null ? 2 : digits);
    return Math.round(v * f + (v < 0 ? -1e-9 : 1e-9)) / f;
  }

  /* Fixed payment that clears the loan in `count` months when interest is
   * charged on the balance still owed (the standard annuity formula). */
  function payment(amount, annualPct, count) {
    var p = n(amount), r = rate(annualPct), k = Math.max(1, Math.round(nn(count)));
    if (r === 0) return p / k;
    return p * r / (1 - Math.pow(1 + r, -k));
  }

  /* Flat-rate loans charge interest on the full amount for the whole term,
   * whatever has already been repaid. */
  function flatInterest(amount, annualPct, count) {
    var k = Math.max(1, Math.round(nn(count)));
    return n(amount) * Math.max(0, nn(annualPct)) / 100 * k / 12;
  }

  function flatPayment(amount, annualPct, count) {
    var k = Math.max(1, Math.round(nn(count)));
    return (n(amount) + flatInterest(amount, annualPct, k)) / k;
  }

  /* One object per payment. `extra` is added to every payment and comes
   * straight off the balance, so the loan ends earlier instead. */
  function schedule(amount, annualPct, count, opts) {
    opts = opts || {};
    var d = opts.digits == null ? 2 : opts.digits;
    var p = n(amount), k = Math.max(1, Math.round(nn(count))), r = rate(annualPct);
    var rows = [], bal = p, i, interest, principal, extra, total, flatPart;

    if (opts.flat) {
      flatPart = money(flatInterest(p, annualPct, k) / k, d);
      var flatPay = opts.pay > 0 ? opts.pay : money(flatPayment(p, annualPct, k), d);
      for (i = 1; i <= k && bal > 0; i++) {
        interest = flatPart;
        principal = flatPay - interest;
        if (principal > bal) principal = bal;
        total = principal;
        bal = money(bal - principal, d);
        rows.push({ i: i, interest: interest, principal: principal, extra: 0,
                    paid: money(interest + total, d), balance: bal });
      }
      return rows;
    }

    var pay = opts.pay > 0 ? opts.pay : money(payment(p, annualPct, k), d);
    extra = money(n(opts.extra), d);
    for (i = 1; i <= k && bal > 0; i++) {
      interest = money(bal * r, d);
      principal = money(pay - interest, d);
      if (principal < 0) principal = 0;
      total = money(principal + extra, d);
      if (total >= bal) {                 // the last payment takes the remainder
        total = bal;
        principal = Math.min(principal, total);
        extra = money(total - principal, d);
      }
      bal = money(bal - total, d);
      rows.push({ i: i, interest: interest, principal: principal, extra: extra,
                  paid: money(interest + total, d), balance: bal });
    }
    return rows;
  }

  function totals(rows) {
    var interest = 0, principal = 0, extra = 0, paid = 0;
    rows.forEach(function (row) {
      interest += row.interest;
      principal += row.principal;
      extra += row.extra;
      paid += row.paid;
    });
    return { interest: interest, principal: principal, extra: extra, paid: paid };
  }

  /* Rows folded into years of the loan: "Year 1" is payments 1–12. */
  function years(rows) {
    var out = [], i, bucket;
    for (i = 0; i < rows.length; i += 12) {
      bucket = rows.slice(i, i + 12);
      var t = totals(bucket);
      out.push({ n: out.length + 1, paid: t.paid, interest: t.interest,
                 balance: bucket[bucket.length - 1].balance });
    }
    return out;
  }

  /* The monthly rate that makes the money actually received equal the
   * payments actually made, fees included. Solved by bisection, so it holds
   * for flat rates and for upfront fees alike. */
  function realRate(net, pay, count) {
    var k = Math.max(1, Math.round(nn(count)));
    if (!(net > 0) || !(pay > 0)) return null;
    function pv(r) {
      if (r === 0) return pay * k;
      return pay * (1 - Math.pow(1 + r, -k)) / r;
    }
    if (pv(0) <= net) return 0;
    var lo = 0, hi = 1, mid = 0, guard = 0;     // up to 100% a month
    if (pv(hi) > net) return null;
    while (guard++ < 60) {
      mid = (lo + hi) / 2;
      if (pv(mid) > net) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* Everything the page shows. `count` is in months, `digits` is the number
   * of decimals the currency uses. */
  function compute(o) {
    o = o || {};
    var d = o.digits == null ? 2 : Math.max(0, Math.min(3, Math.round(nn(o.digits))));
    var amount = n(o.amount);
    var k = Math.max(1, Math.min(MAX_MONTHS, Math.round(nn(o.count))));
    var isFlat = !!o.flat;
    var upfront = money(Math.max(0, nn(o.upfront)), d);
    var monthlyFee = money(Math.max(0, nn(o.monthly)), d);
    var extra = isFlat ? 0 : Math.max(0, nn(o.extra));

    var pay = money(isFlat ? flatPayment(amount, o.rate, k) : payment(amount, o.rate, k), d);
    var rows = schedule(amount, o.rate, k, { flat: isFlat, extra: extra, pay: pay, digits: d });
    var t = totals(rows);
    var fees = money(upfront + monthlyFee * rows.length, d);
    var net = money(Math.max(0, amount - upfront), d);
    var r = realRate(net, money(pay + monthlyFee, d), k);

    return {
      payment: pay, payAll: money(pay + monthlyFee, d), count: k, months: rows.length,
      rows: rows, interest: money(t.interest, d), fees: fees, total: money(t.paid + fees, d),
      net: net, monthlyRate: r,
      apr: r === null ? null : r * 1200,
      realAnnual: r === null ? null : (Math.pow(1 + r, 12) - 1) * 100,
      firstInterest: rows.length ? rows[0].interest : 0
    };
  }

  return {
    MONTHS_MAX: MAX_MONTHS,
    months: months,
    money: money,
    rate: rate,
    payment: payment,
    flatInterest: flatInterest,
    flatPayment: flatPayment,
    schedule: schedule,
    totals: totals,
    years: years,
    realRate: realRate,
    compute: compute
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = KLloan;
