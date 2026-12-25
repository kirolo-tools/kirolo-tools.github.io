/* Kitolo i18n runtime — tiny, dependency-free, English by default.
 * Adding a language: drop assets/i18n/<code>.js next to this file that does
 *   KL.addDict("<code>", { "key": "translated text", ... });
 * then add the code to LOCALES below. Nothing else changes: pages fall back to
 * the English text already in the HTML whenever a key is missing. */
(function (w, d) {
  "use strict";
  var LOCALES = { en: "English", es: "Español", pt: "Português", id: "Bahasa Indonesia", vi: "Tiếng Việt" };
  var COMING = {};
  var DEFAULT = "en";
  var STORE = "kl.lang";
  var dicts = {};
  var current = DEFAULT;

  var KL = (w.KL = w.KL || {});

  KL.addDict = function (code, obj) { dicts[code] = obj || {}; };

  function stored() {
    try { return localStorage.getItem(STORE) || ""; } catch (e) { return ""; }
  }
  function save(code) {
    try { localStorage.setItem(STORE, code); } catch (e) {}
  }
  function detect() {
    if (w.KL_LOCALE && (w.KL_LOCALE === "en" || dicts[w.KL_LOCALE])) return w.KL_LOCALE;
    var s = stored();
    if (s && (s === "en" || dicts[s])) return s;
    var nav = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    var code = nav.slice(0, 2).toLowerCase();
    return dicts[code] ? code : DEFAULT;
  }

  KL.t = function (key, fallback) {
    var d = dicts[current];
    if (d && typeof d[key] === "string") return d[key];
    return fallback !== undefined ? fallback : key;
  };

  KL.number = function (v, opts) {
    try { return new Intl.NumberFormat(current === "en" ? undefined : current, opts).format(v); }
    catch (e) { return String(v); }
  };

  KL.money = function (v, currency) {
    var digits = (currency === "IDR" || currency === "KRW" || currency === "VND" ||
      currency === "CLP" || currency === "NGN" || currency === "COP" ||
      currency === "PYG" || currency === "UGX" || currency === "RWF") ? 0 : 2;
    try {
      return new Intl.NumberFormat(current === "en" ? undefined : current, {
        style: "currency", currency: currency, minimumFractionDigits: digits,
        maximumFractionDigits: digits
      }).format(v);
    } catch (e) {
      return currency + " " + (Math.round(v * 100) / 100).toFixed(digits);
    }
  };

  function apply() {
    d.documentElement.lang = current;
    var nodes = d.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i], key = el.getAttribute("data-i18n");
      var en = el.getAttribute("data-en");
      if (en === null) { el.setAttribute("data-en", el.textContent.trim()); en = el.getAttribute("data-en"); }
      el.textContent = KL.t(key, en);
    }
    var phs = d.querySelectorAll("[data-i18n-ph]");
    for (var j = 0; j < phs.length; j++) {
      var p = phs[j], pk = p.getAttribute("data-i18n-ph");
      var pen = p.getAttribute("data-ph-en");
      if (pen === null) { p.setAttribute("data-ph-en", p.getAttribute("placeholder") || ""); pen = p.getAttribute("data-ph-en"); }
      p.setAttribute("placeholder", KL.t(pk, pen));
    }
    var ar = d.querySelectorAll("[data-i18n-aria]");
    for (var k = 0; k < ar.length; k++) {
      var a = ar[k], ak = a.getAttribute("data-i18n-aria");
      var aen = a.getAttribute("data-aria-en");
      if (aen === null) { a.setAttribute("data-aria-en", a.getAttribute("aria-label") || ""); aen = a.getAttribute("data-aria-en"); }
      a.setAttribute("aria-label", KL.t(ak, aen));
    }
    try { d.dispatchEvent(new CustomEvent("kl:locale", { detail: { locale: current } })); } catch (e) {}
  }

  function switchTo(code) {
    if (code === current) return;
    if (code === "en" || dicts[code]) {
      current = code; save(code); apply(); return;
    }
    var s = d.createElement("script");
    s.src = "assets/i18n/" + code + ".js";
    s.onload = function () { current = code; save(code); apply(); };
    s.onerror = function () { current = DEFAULT; save(DEFAULT); apply(); };
    d.head.appendChild(s);
  }

  function buildSelector() {
    var box = d.querySelector("[data-lang-select]");
    if (!box) return;
    box.innerHTML = "";
    var codes = Object.keys(LOCALES);
    Object.keys(COMING).forEach(function (c) { if (codes.indexOf(c) < 0) codes.push(c); });
    codes.forEach(function (code) {
      var o = d.createElement("option");
      o.value = code;
      o.textContent = code === "en" ? "English" : (LOCALES[code] || COMING[code]) + " (soon)";
      o.disabled = !(code === "en" || dicts[code]);
      if (code === current) o.selected = true;
      box.appendChild(o);
    });
    box.setAttribute("aria-label", "Language");
    var usable = codes.filter(function (c) { return c === "en" || dicts[c]; });
    if (usable.length <= 1 && box.parentNode) box.parentNode.classList.add("single");
    box.addEventListener("change", function () { switchTo(box.value); });
  }

  KL.apply = apply;
  KL.locale = function () { return current; };
  KL.setLocale = switchTo;

  function boot() {
    current = detect();
    buildSelector();
    if (current !== DEFAULT) apply();
    else if (!w.KL_LOCALE) d.documentElement.lang = DEFAULT;
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window, document);
