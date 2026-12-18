/* Small shared helpers. No network, no dependencies. */
var KLui = (function () {
  "use strict";

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts); }

  function debounce(fn, ms) {
    var t;
    return function () {
      var self = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
  }

  function storage(key) {
    return {
      get: function (fallback) {
        try {
          var raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : fallback;
        } catch (e) { return fallback; }
      },
      set: function (value) {
        try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
      },
      clear: function () { try { localStorage.removeItem(key); } catch (e) {} }
    };
  }

  function setStatus(el, text, kind) {
    if (!el) return;
    el.textContent = text || "";
    el.className = "status" + (kind ? " " + kind : "");
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function addDaysISO(iso, days) {
    var d = iso ? new Date(iso + "T00:00:00") : new Date();
    if (isNaN(d.getTime())) d = new Date();
    d.setDate(d.getDate() + (Number(days) || 0));
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function prettyDate(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T00:00:00");
    if (isNaN(d.getTime())) return iso;
    try {
      return new Intl.DateTimeFormat(KL.locale ? KL.locale() : "en", {
        year: "numeric", month: "short", day: "numeric"
      }).format(d);
    } catch (e) { return iso; }
  }

  function num(v, dp) {
    if (v == null || isNaN(v)) return "";
    var d = dp == null ? 2 : dp;
    try {
      return new Intl.NumberFormat(KL.locale ? KL.locale() : "en", {
        minimumFractionDigits: d, maximumFractionDigits: d
      }).format(v);
    } catch (e) { return Number(v).toFixed(d); }
  }

  function money(v, code) {
    if (KL.money) return KL.money(Number(v) || 0, code || defaultCurrency());
    return (code || defaultCurrency()) + " " + num(v, 2);
  }

  // A translated page may open a money tool in the currency its readers use
  // (window.KL_CURRENCY is set by the page, see build_locale.py).
  function defaultCurrency() {
    var code = window.KL_CURRENCY;
    return typeof code === "string" && /^[A-Z]{3}$/.test(code) ? code : "USD";
  }

  function year() {
    var el = $("#year");
    if (el) el.textContent = String(new Date().getFullYear());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", year);
  else year();

  return {
    $: $, $$: $$, on: on, debounce: debounce, esc: esc, download: download,
    storage: storage, setStatus: setStatus, todayISO: todayISO, addDaysISO: addDaysISO,
    prettyDate: prettyDate, num: num, money: money, defaultCurrency: defaultCurrency
  };
})();
