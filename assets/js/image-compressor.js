/* Image compressor — HTML5 canvas, no uploads, no dependencies. */
(function () {
  "use strict";

  var $ = KLui.$, on = KLui.on;
  var drop = $("#drop"), input = $("#fileInput"), editor = $("#editor"),
    controls = $("#controls"), resultPanel = $("#resultPanel"),
    preview = $("#preview"), origSize = $("#origSize"), origDims = $("#origDims"),
    fileNameEl = $("#fileName"), statusEl = $("#status"),
    modeSel = $("#mode"), targetField = $("#targetField"), targetKb = $("#targetKb"),
    presetSel = $("#preset"), qualityField = $("#qualityField"), quality = $("#quality"),
    qualityVal = $("#qualityVal"), maxWidthSel = $("#maxWidth"), formatSel = $("#format"),
    outImg = $("#outImg"), outBefore = $("#outBefore"), outAfter = $("#outAfter"),
    savedBar = $("#savedBar"), savedText = $("#savedText"), outDims = $("#outDims"),
    outFormat = $("#outFormat"), outQuality = $("#outQuality"), downloadBtn = $("#downloadBtn");

  var MAX_BYTES = 40 * 1024 * 1024;
  var MAX_PIXELS = 60 * 1000 * 1000;
  var MIN_QUALITY = 0.28, MAX_QUALITY = 0.94, PROBES = 6, MAX_SHRINKS = 4;

  var state = { file: null, bitmap: null, width: 0, height: 0, blob: null, name: "", job: 0, webp: null };

  function t(key, fallback) { return KL && KL.t ? KL.t(key, fallback) : fallback; }
  function status(text, kind) { KLui.setStatus(statusEl, text, kind); }

  function webpSupported() {
    if (state.webp !== null) return state.webp;
    try {
      var c = document.createElement("canvas");
      c.width = c.height = 1;
      state.webp = c.toDataURL("image/webp").indexOf("data:image/webp") === 0;
    } catch (e) { state.webp = false; }
    return state.webp;
  }

  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () {
        return createImageBitmap(file);
      });
    }
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }

  function canvasFor(w, h) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    var ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
    return { canvas: c, ctx: ctx };
  }

  function encode(canvas, mime, q) {
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) { resolve(blob); }, mime, q);
    });
  }

  function draw(w, h) {
    var made = canvasFor(w, h);
    if (formatSel.value === "image/jpeg") {
      made.ctx.fillStyle = "#ffffff";
      made.ctx.fillRect(0, 0, w, h);
    }
    made.ctx.drawImage(state.bitmap, 0, 0, w, h);
    return made.canvas;
  }

  function currentMime() {
    return formatSel.value === "image/webp" && !webpSupported() ? "image/jpeg" : formatSel.value;
  }

  function paint(blob, w, h, q, mime) {
    state.blob = blob;
    var before = state.file.size;
    var after = blob.size;
    var saved = before > 0 ? (1 - after / before) * 100 : 0;
    outBefore.textContent = KLimg.formatBytes(before);
    outAfter.textContent = KLimg.formatBytes(after);
    outDims.textContent = w + " × " + h;
    outFormat.textContent = mime === "image/webp" ? "WebP" : "JPG";
    outQuality.textContent = Math.round(q * 100) + "%";
    savedBar.style.width = Math.max(0, Math.min(100, saved)).toFixed(1) + "%";
    savedText.textContent = saved >= 0
      ? t("ic.saved", "Saved {pct}% · {kb} KB lighter").replace("{pct}", saved.toFixed(0)).replace("{kb}", KLui.num(Math.round((before - after) / 1024), 0))
      : t("ic.grew", "This file came out slightly larger — try a lower max width.");
    if (outImg.dataset.url) URL.revokeObjectURL(outImg.dataset.url);
    var url = URL.createObjectURL(blob);
    outImg.dataset.url = url;
    outImg.src = url;
    state.name = KLimg.baseName(state.file.name) + "-" + w + "x" + h + "." + KLimg.extFor(mime);
    downloadBtn.disabled = false;
    resultPanel.hidden = false;
  }

  async function compress() {
    if (!state.bitmap) return;
    var job = ++state.job;
    var mime = currentMime();
    var targetW = Number(maxWidthSel.value) || 0;
    var fit = KLimg.fitDimensions(state.width, state.height, targetW);
    var w = fit.width, h = fit.height;
    var mode = modeSel.value;

    downloadBtn.disabled = true;
    status(t("ic.working", "Compressing on your device…"));

    try {
      if (mode === "quality") {
        var q = Number(quality.value) / 100;
        var blob = await encode(draw(w, h), mime, q);
        if (job !== state.job) return;
        if (!blob) throw new Error("encode");
        paint(blob, w, h, q, mime);
        status(t("ic.done", "Done. Check the preview, then download."), "ok");
        return;
      }

      var targetBytes = Math.max(5, Number(targetKb.value) || 200) * 1024;
      var tries = 0, result = null;

      for (var shrink = 0; shrink <= MAX_SHRINKS; shrink++) {
        var s = KLimg.start(targetBytes, { min: MIN_QUALITY, max: MAX_QUALITY, steps: PROBES });
        var q2;
        while ((q2 = KLimg.next(s)) !== null) {
          var candidate = await encode(draw(w, h), mime, q2);
          tries++;
          if (job !== state.job) return;
          KLimg.record(s, q2, candidate ? candidate.size : Infinity);
        }
        if (s.best) {
          /* re-encode once at the best quality found and verify the real size */
          var check = await encode(draw(w, h), mime, s.best.q);
          if (job !== state.job) return;
          if (check && check.size <= targetBytes) { result = { blob: check, q: s.best.q, w: w, h: h }; break; }
        }
        if (w <= 240) break;
        var smaller = KLimg.downscale(w, h, 0.82);
        w = smaller.width; h = smaller.height;
      }

      if (!result) {
        status(t("ic.tooSmall", "This photo cannot reach that size. Try a smaller maximum width or a larger target."), "err");
        return;
      }
      paint(result.blob, result.w, result.h, result.q, mime);
      status(t("ic.doneTarget", "Fits under {kb} KB after {n} attempts.").replace("{kb}", Math.round(targetBytes / 1024)).replace("{n}", tries), "ok");
    } catch (err) {
      if (job !== state.job) return;
      status(t("ic.error", "Something went wrong reading that file. Try another photo."), "err");
    }
  }

  function open(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      status(t("ic.badType", "That is not an image file. Choose a JPG, PNG or WebP."), "err");
      return;
    }
    if (file.size > MAX_BYTES) {
      status(t("ic.badSize", "That file is larger than 40 MB. Resize it on your phone first."), "err");
      return;
    }
    status(t("ic.reading", "Reading the photo…"));
    decode(file).then(function (bmp) {
      var w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
      if (w * h > MAX_PIXELS) {
        status(t("ic.badPixels", "That image has too many pixels to open safely on a phone. Try a smaller copy."), "err");
        return;
      }
      state.bitmap = bmp;
      state.file = file;
      state.width = w; state.height = h;
      preview.src = URL.createObjectURL(file);
      origSize.textContent = KLimg.formatBytes(file.size);
      origDims.textContent = w + " × " + h;
      fileNameEl.textContent = file.name + " · " + (file.type || "image");
      editor.hidden = false;
      controls.hidden = false;
      drop.hidden = true;
      compress();
    }).catch(function () {
      status(t("ic.decodeFail", "Your browser could not open this file. iPhone HEIC photos need to be shared as JPG first."), "err");
    });
  }

  function reset() {
    state.job++;
    if (state.bitmap && state.bitmap.close) state.bitmap.close();
    state = { file: null, bitmap: null, width: 0, height: 0, blob: null, name: "", job: state.job, webp: state.webp };
    input.value = "";
    editor.hidden = true;
    controls.hidden = true;
    resultPanel.hidden = true;
    drop.hidden = false;
    downloadBtn.disabled = true;
    status("");
  }

  /* --- events --- */
  on(drop, "click", function () { input.click(); });
  on(drop, "keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
  });
  on(input, "change", function () { open(input.files && input.files[0]); });
  ["dragenter", "dragover"].forEach(function (ev) {
    on(drop, ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    on(drop, ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
  });
  on(drop, "drop", function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) open(e.dataTransfer.files[0]);
  });
  /* the page can also receive a file dropped outside the box */
  on(document, "dragover", function (e) { e.preventDefault(); });
  on(document, "drop", function (e) {
    e.preventDefault();
    if (input.files && input.files.length) return;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) open(e.dataTransfer.files[0]);
  });

  on(modeSel, "change", function () {
    var target = modeSel.value === "target";
    targetField.hidden = !target;
    qualityField.hidden = target;
    compress();
  });
  on(quality, "input", function () {
    qualityVal.textContent = quality.value;
    debounced();
  });
  on(targetKb, "input", function () {
    var kb = Number(targetKb.value);
    if (kb >= 5) presetSel.value = String(kb);
    debounced();
  });
  on(presetSel, "change", function () {
    targetKb.value = presetSel.value;
    debounced();
  });
  on(maxWidthSel, "change", debounced);
  on(formatSel, "change", function () {
    if (formatSel.value === "image/webp" && !webpSupported()) {
      formatSel.value = "image/jpeg";
      status(t("ic.noWebp", "This browser cannot write WebP, so the result stays JPG."), "err");
    }
    debounced();
  });
  var debounced = KLui.debounce(compress, 260);

  on(downloadBtn, "click", function () {
    if (state.blob) KLui.download(state.blob, state.name || "image.jpg");
  });
  var resetBtn = $("#resetBtn");
  if (resetBtn) on(resetBtn, "click", reset);

  /* keep dynamic text in the page's language */
  on(document, "kl:locale", function () {
    if (statusEl.textContent) status(t("ic.done", "Done."), "");
  });
})();
