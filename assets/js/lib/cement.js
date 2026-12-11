/* Cement, sand and gravel quantities — the site maths, no DOM, no canvas.
 *
 * Site convention (metric, as used on building sites in most of the world):
 *   1 m3 of finished concrete needs 1.54 m3 of dry material, because loose
 *   cement, sand and gravel carry air that water and compaction squeeze out.
 *   Cement-sand mortar uses 1.33 for the same reason.
 *   Loose cement is taken at 1440 kg/m3, so a 50 kg bag is 0.0347 m3.
 *
 * Volumes arrive here in cubic metres; the page converts feet and inches. */
var KLcement = (function () {
  "use strict";

  var DENSITY = 1440;            // kg per m3 of loose cement
  var DRY_CONCRETE = 1.54;
  var DRY_MORTAR = 1.33;

  var MIXES = [
    { id: "m5", grade: "M5", ratio: [1, 5, 10] },
    { id: "m7", grade: "M7.5", ratio: [1, 4, 8] },
    { id: "m10", grade: "M10", ratio: [1, 3, 6] },
    { id: "m15", grade: "M15", ratio: [1, 2, 4] },
    { id: "m20", grade: "M20", ratio: [1, 1.5, 3] },
    { id: "m25", grade: "M25", ratio: [1, 1, 2] }
  ];

  var MORTARS = [
    { id: "r3", label: "1 : 3", ratio: [1, 3] },
    { id: "r4", label: "1 : 4", ratio: [1, 4] },
    { id: "r5", label: "1 : 5", ratio: [1, 5] },
    { id: "r6", label: "1 : 6", ratio: [1, 6] }
  ];

  var BAGS = [50, 40, 25];

  function num(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function partsOf(ratio) {
    if (!ratio || ratio.length < 2) return 0;
    var total = 0;
    for (var i = 0; i < ratio.length; i++) {
      var p = num(ratio[i]);
      if (!p) return 0;
      total += p;
    }
    return total;
  }

  /* Whole bags only: half a bag on site is a bag you buy. */
  function bagsFor(kg, bagKg) {
    var bag = num(bagKg) || 50;
    var weight = num(kg);
    if (!weight) return 0;
    return Math.max(0, Math.ceil(weight / bag - 1e-9));
  }

  function compute(input) {
    input = input || {};
    var ratio = input.ratio || [];
    var total = partsOf(ratio);
    var bagKg = num(input.bagKg) || 50;
    var wet = num(input.wetM3);
    var wastage = Math.max(0, Math.min(50, Number(input.wastePct) || 0)) / 100;
    var dryFactor = num(input.dryFactor) || (ratio.length > 2 ? DRY_CONCRETE : DRY_MORTAR);
    var waterRatio = input.waterRatio == null ? 0.5 : Math.max(0, Number(input.waterRatio) || 0);

    var dry = wet * dryFactor * (1 + wastage);
    var cementM3 = total ? dry * ratio[0] / total : 0;
    var cementKg = cementM3 * DENSITY;
    var hasAgg = ratio.length > 2;

    return {
      ok: wet > 0 && total > 0,
      wetM3: wet,
      dryM3: dry,
      dryFactor: dryFactor,
      parts: total,
      ratio: ratio.slice(),
      bagKg: bagKg,
      cementM3: cementM3,
      cementKg: cementKg,
      bags: bagsFor(cementKg, bagKg),
      sandM3: total ? dry * ratio[1] / total : 0,
      aggM3: hasAgg ? dry * ratio[2] / total : 0,
      hasAgg: hasAgg,
      waterL: cementKg * waterRatio,
      waterRatio: waterRatio
    };
  }

  /* ---------- shapes ---------- */
  function slabVolume(length, width, thicknessM) {
    return num(length) * num(width) * num(thicknessM);
  }

  function columnVolume(shape, a, b, heightM, count) {
    var n = Math.max(1, Math.floor(Number(count) || 1));
    var h = num(heightM);
    if (shape === "round") {
      var r = num(a) / 2;
      return Math.PI * r * r * h * n;
    }
    return num(a) * num(b) * h * n;
  }

  function areaVolume(areaM2, thicknessM) {
    return num(areaM2) * num(thicknessM);
  }

  /* ---------- units ---------- */
  var FT = 0.3048, IN = 0.0254, SQFT = 0.09290304, CUFT = 0.028316846592;

  function ftToM(v) { return num(v) * FT; }
  function inToM(v) { return num(v) * IN; }
  function sqftToM2(v) { return num(v) * SQFT; }
  function cuftToM3(v) { return num(v) * CUFT; }

  /* ---------- reference figures ---------- */
  /* One cubic metre of each nominal mix, before any spare is added. */
  function table(bagKg) {
    var bag = num(bagKg) || 50;
    return MIXES.map(function (mix) {
      var r = compute({ wetM3: 1, ratio: mix.ratio, bagKg: bag, wastePct: 0 });
      return {
        id: mix.id, grade: mix.grade, ratio: mix.ratio,
        cementKg: r.cementKg, bags: r.bags,
        sandM3: r.sandM3, aggM3: r.aggM3
      };
    });
  }

  function ratioLabel(ratio) {
    if (!ratio || !ratio.length) return "";
    return ratio.join(" : ");
  }

  function findMix(id) {
    for (var i = 0; i < MIXES.length; i++) if (MIXES[i].id === id) return MIXES[i];
    return null;
  }

  function findMortar(id) {
    for (var i = 0; i < MORTARS.length; i++) if (MORTARS[i].id === id) return MORTARS[i];
    return null;
  }

  return {
    DENSITY: DENSITY,
    DRY_CONCRETE: DRY_CONCRETE,
    DRY_MORTAR: DRY_MORTAR,
    MIXES: MIXES,
    MORTARS: MORTARS,
    BAGS: BAGS,
    compute: compute,
    bagsFor: bagsFor,
    partsOf: partsOf,
    slabVolume: slabVolume,
    columnVolume: columnVolume,
    areaVolume: areaVolume,
    ftToM: ftToM,
    inToM: inToM,
    sqftToM2: sqftToM2,
    cuftToM3: cuftToM3,
    table: table,
    ratioLabel: ratioLabel,
    findMix: findMix,
    findMortar: findMortar
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = KLcement;
