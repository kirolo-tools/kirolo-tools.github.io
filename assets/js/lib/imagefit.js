/* Pure sizing / quality-search logic for the image compressor.
 * The canvas work stays in image-compressor.js; everything decidable without
 * a canvas lives here so it can be tested on its own. */
var KLimg = (function () {
  "use strict";

  function fitDimensions(w, h, maxW) {
    w = Math.max(1, Math.round(w || 0));
    h = Math.max(1, Math.round(h || 0));
    maxW = Number(maxW) || 0;
    if (!maxW || maxW <= 0 || w <= maxW) return { width: w, height: h, scaled: false, scale: 1 };
    var scale = maxW / w;
    return {
      width: Math.max(1, Math.round(w * scale)),
      height: Math.max(1, Math.round(h * scale)),
      scaled: true,
      scale: scale
    };
  }

  /* Next smaller size when even the lowest quality stays above the target. */
  function downscale(w, h, factor) {
    factor = factor || 0.85;
    return {
      width: Math.max(1, Math.round(w * factor)),
      height: Math.max(1, Math.round(h * factor)),
      scale: factor
    };
  }

  /* Binary search over quality. Usage:
   *   var s = start(targetBytes, {min:0.2, max:0.95, steps:7});
   *   while ((q = next(s)) !== null) { record(s, q, encodedSizeFor(q)); }
   *   s.best -> {q, size} or null (target not reachable at this size) */
  function start(targetBytes, opts) {
    opts = opts || {};
    var min = opts.min == null ? 0.2 : opts.min;
    var max = opts.max == null ? 0.95 : opts.max;
    return {
      target: Math.max(1, Number(targetBytes) || 0),
      min: min, max: max,
      lo: min, hi: max,
      best: null,
      probes: 0,
      maxProbes: opts.steps == null ? 7 : opts.steps,
      done: false
    };
  }

  function next(s) {
    if (s.done) return null;
    if (s.probes >= s.maxProbes || s.hi - s.lo < 0.015) { s.done = true; return null; }
    return (s.lo + s.hi) / 2;
  }

  function record(s, quality, size) {
    s.probes++;
    if (size > 0 && size <= s.target) {
      s.best = { q: quality, size: size };
      s.lo = quality;
    } else {
      s.hi = quality;
    }
    if (s.probes >= s.maxProbes) s.done = true;
    return s;
  }

  function formatBytes(bytes) {
    var b = Number(bytes) || 0;
    if (b < 1024) return Math.round(b) + " B";
    var kb = b / 1024;
    if (kb < 1024) return (kb < 10 ? kb.toFixed(2) : kb < 100 ? kb.toFixed(1) : Math.round(kb)) + " KB";
    var mb = kb / 1024;
    return (mb < 10 ? mb.toFixed(2) : mb.toFixed(1)) + " MB";
  }

  function extFor(mime) {
    if (mime === "image/webp") return "webp";
    if (mime === "image/png") return "png";
    return "jpg";
  }

  function baseName(name) {
    return String(name || "image").replace(/\.[a-z0-9]+$/i, "").replace(/[^\w\-. ]+/g, "").slice(0, 60) || "image";
  }

  return {
    fitDimensions: fitDimensions,
    downscale: downscale,
    start: start,
    next: next,
    record: record,
    formatBytes: formatBytes,
    extFor: extFor,
    baseName: baseName
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = KLimg;
