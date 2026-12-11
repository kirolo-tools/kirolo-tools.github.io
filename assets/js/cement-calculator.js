/* Cement calculator page: the job form, the order figures and the copy button.
 * The maths lives in lib/cement.js so the tests can run it without a browser. */
(function () {
  "use strict";

  var $ = KLui.$, $$ = KLui.$$, on = KLui.on;
  var tabs = $$("[role=tab]");

  var WORDS = {
    metric: { len: "m", thick: "mm", area: "m\u00b2", vol: "m\u00b3" },
    imperial: { len: "ft", thick: "in", area: "ft\u00b2", vol: "ft\u00b3" }
  };

  var HINTS = {
    m5: "Lean blinding under a slab. Not a structural mix.",
    m7: "Blinding, kerbs and light footings.",
    m10: "Light footings and garden walls.",
    m15: "Footings, steps and low walls.",
    m20: "The usual mix for house slabs, columns and beams.",
    m25: "Richer than a nominal mix is meant to be. For structural work, use a design mix.",
    r3: "Strong mortar for load-bearing block walls.",
    r4: "The common plaster mix for walls and ceilings.",
    r5: "External plaster and lightly loaded walls.",
    r6: "Internal plaster where strength is not the issue.",
    custom: "Your own site ratio, in the same order: cement : sand : gravel."
  };

  var tab = "slab";

  function t(key, fallback) { return KL && KL.t ? KL.t(key, fallback) : fallback; }
  function val(id) {
    var el = $("#" + id);
    var v = el ? parseFloat(el.value) : NaN;
    return isFinite(v) ? v : 0;
  }
  function sys() { return $("#ccUnit").value === "ft" ? "imperial" : "metric"; }

  /* lengths to metres: metric lengths are metres, metric thickness is mm */
  function metres(id, kind) {
    var v = val(id);
    if (sys() === "metric") return kind === "thick" ? v / 1000 : v;
    return kind === "thick" ? KLcement.inToM(v) : KLcement.ftToM(v);
  }

  function areaM2() {
    return sys() === "metric" ? val("ccArea") : KLcement.sqftToM2(val("ccArea"));
  }
  function volumeM3() {
    return sys() === "metric" ? val("ccVol") : KLcement.cuftToM3(val("ccVol"));
  }

  function isPlaster() { return tab === "plaster"; }

  function wetVolume() {
    if (tab === "slab") return KLcement.slabVolume(metres("ccLen", "len"), metres("ccWid", "len"), metres("ccDepth", "thick"));
    if (tab === "column") {
      var shape = $("#ccShape").value;
      if (shape === "round") {
        return KLcement.columnVolume("round", metres("ccDia", "len"), 0, metres("ccHeight", "len"), val("ccCount"));
      }
      return KLcement.columnVolume("square", metres("ccWidth", "len"), metres("ccDepth2", "len"),
        metres("ccHeight", "len"), val("ccCount"));
    }
    if (tab === "plaster") return KLcement.areaVolume(areaM2(), metres("ccPlasterThick", "thick"));
    return volumeM3();
  }

  function currentRatio() {
    var id = $("#ccMix").value;
    if (id === "custom") {
      var r = [val("ccR1"), val("ccR2")];
      if (!isPlaster()) r.push(val("ccR3"));
      return r;
    }
    var mix = isPlaster() ? KLcement.findMortar(id) : KLcement.findMix(id);
    return mix ? mix.ratio : [1, 2, 4];
  }

  function mixLabel() {
    var id = $("#ccMix").value;
    if (id === "custom") return KLcement.ratioLabel(currentRatio());
    if (isPlaster()) return KLcement.ratioLabel(currentRatio());
    var mix = KLcement.findMix(id);
    return mix ? mix.grade + " (" + KLcement.ratioLabel(mix.ratio) + ")" : "";
  }

  function fillMixes() {
    var box = $("#ccMix"), list = isPlaster() ? KLcement.MORTARS : KLcement.MIXES;
    var pick = isPlaster() ? "r4" : "m20";
    var html = "";
    list.forEach(function (m) {
      var label = isPlaster() ? m.label : m.grade + " \u00b7 " + KLcement.ratioLabel(m.ratio);
      html += '<option value="' + m.id + '">' + label + "</option>";
    });
    html += '<option value="custom">' + t("cc.mix.custom", "Custom ratio") + "</option>";
    box.innerHTML = html;
    box.value = pick;
  }

  function mixHint() {
    var id = $("#ccMix").value;
    $("#ccMixHint").textContent = HINTS[id] ? t("cc.hint." + id, HINTS[id]) : "";
  }

  function bagNote() { return (Number($("#ccBag").value) || 50) + " kg"; }

  function render() {
    var r = KLcement.compute({
      wetM3: wetVolume(),
      ratio: currentRatio(),
      bagKg: Number($("#ccBag").value) || 50,
      wastePct: val("ccWaste"),
      dryFactor: val("ccDry")
    });

    $("#ccBags").textContent = r.ok ? KLui.num(r.bags, 0) : "\u2014";
    $("#ccBagKgNote").textContent = bagNote();
    $("#ccCement").textContent = r.ok ? KLui.num(Math.round(r.cementKg), 0) + " kg" : "\u2014";
    $("#ccSand").textContent = r.ok ? KLui.num(r.sandM3, 2) + " m\u00b3" : "\u2014";
    $("#ccAgg").textContent = r.ok && r.hasAgg ? KLui.num(r.aggM3, 2) + " m\u00b3" : "\u2014";
    $("#ccWater").textContent = r.ok ? KLui.num(Math.round(r.waterL), 0) + " L" : "\u2014";

    $("#ccVolNote").textContent = r.ok
      ? t("cc.volnote", "Wet volume {w} m\u00b3 \u00b7 dry material {d} m\u00b3 (dry factor {f})")
        .replace("{w}", KLui.num(r.wetM3, 2))
        .replace("{d}", KLui.num(r.dryM3, 2))
        .replace("{f}", KLui.num(r.dryFactor, 2))
      : t("cc.volzero", "Enter the size of the work to see the order.");

    $("#ccAggStat").hidden = !r.hasAgg;
    $("#ccCopy").disabled = !r.ok;
    return r;
  }

  var renderSoon = KLui.debounce(render, 80);

  function orderText() {
    var r = render();
    if (!r.ok) return "";
    var label = isPlaster() ? t("cc.job.plaster.short", "Plaster") : t("cc.job.concrete.short", "Concrete");
    var parts = [
      label + " \u2014 " + mixLabel() + ", " + KLui.num(r.wetM3, 2) + " m\u00b3",
      r.bags + " " + t("cc.copy.cement", "bags of {bag} kg cement").replace("{bag}", String(r.bagKg)) +
        " (" + KLui.num(Math.round(r.cementKg), 0) + " kg)",
      t("cc.copy.sand", "sand") + " " + KLui.num(r.sandM3, 2) + " m\u00b3"
    ];
    if (r.hasAgg) parts.push(t("cc.copy.gravel", "gravel") + " " + KLui.num(r.aggM3, 2) + " m\u00b3");
    parts.push(t("cc.copy.water", "water") + " \u2248 " + KLui.num(Math.round(r.waterL), 0) + " L");
    var spare = val("ccWaste");
    if (spare > 0) parts.push("+" + KLui.num(spare, 0) + "% " + t("cc.copy.spare", "spare"));
    return parts.join(" \u00b7 ") + "\n" + "https://kirolo-tools.github.io/cement-calculator.html";
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(true); } catch (e) { done(false); }
    ta.remove();
  }

  function copyOrder() {
    var text = orderText();
    var btn = $("#ccCopy");
    var status = $("#ccStatus");
    if (!text) return;
    function done(okDone) {
      btn.textContent = okDone ? t("cc.copied", "Copied") : t("cc.copy.fail", "Select the figures and copy them");
      KLui.setStatus(status, okDone ? t("cc.copy.ok", "The order is on your clipboard. Send it to the shop or the mason.") : "", okDone ? "ok" : "err");
      setTimeout(function () { btn.textContent = t("cc.copy", "Copy the order"); }, 2200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  /* ---- unit labels ---- */
  function paintUnits() {
    var w = WORDS[sys()];
    $$("[data-unit]").forEach(function (el) {
      var kind = el.getAttribute("data-unit");
      if (w[kind]) el.textContent = w[kind];
    });
  }

  /* ---- tabs ---- */
  function select(id) {
    tab = id;
    tabs.forEach(function (btn) {
      var selected = btn.id === "tab-cc-" + id;
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.tabIndex = selected ? 0 : -1;
      var panel = $("#" + btn.getAttribute("aria-controls"));
      if (panel) panel.hidden = !selected;
    });
    fillMixes();
    mixHint();
    $("#ccCustomWrap").hidden = true;
    $("#ccDry").value = isPlaster() ? KLcement.DRY_MORTAR : KLcement.DRY_CONCRETE;
    render();
  }

  tabs.forEach(function (btn, i) {
    on(btn, "click", function () {
      var id = btn.getAttribute("aria-controls").replace("panel-cc-", "");
      select(id);
      if (history.replaceState) history.replaceState(null, "", "#" + id);
    });
    on(btn, "keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === "Home") next = tabs[0];
      if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); next.focus(); next.click(); }
    });
  });

  /* ---- events ---- */
  on($("#ccUnit"), "change", function () { paintUnits(); render(); });
  on($("#ccShape"), "change", function () {
    var round = $("#ccShape").value === "round";
    $("#ccRoundWrap").hidden = !round;
    $("#ccSquareWrap").hidden = round;
    render();
  });
  on($("#ccMix"), "change", function () {
    $("#ccCustomWrap").hidden = $("#ccMix").value !== "custom";
    mixHint();
    render();
  });
  on($("#ccBag"), "change", render);
  on(document, "input", function (e) {
    if (e.target && e.target.id === "ccCopy") return;
    KLui.setStatus($("#ccStatus"), "", "");
    renderSoon();
  });
  on($("#ccCopy"), "click", copyOrder);
  on(document, "kl:locale", function () {
    fillMixes();
    mixHint();
    paintUnits();
    $("#ccCopy").textContent = t("cc.copy", "Copy the order");
    render();
  });

  /* ---- start ---- */
  var start = (location.hash || "").replace("#", "");
  fillMixes();
  paintUnits();
  select(["slab", "column", "plaster", "volume"].indexOf(start) >= 0 ? start : "slab");
  on(window, "hashchange", function () {
    var h = (location.hash || "").replace("#", "");
    if (["slab", "column", "plaster", "volume"].indexOf(h) >= 0) select(h);
  });
})();
