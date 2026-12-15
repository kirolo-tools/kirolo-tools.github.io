/* QR page: the form turns into one text string, the encoder turns that into a
 * grid, and the grid is drawn as SVG for the screen and as a PNG/SVG download.
 * Everything stays in the tab. */
var KLqrui = (function () {
  "use strict";

  var $ = KLui.$, $$ = KLui.$$;
  var state = { mode: "text", result: null, size: 512 };

  function t(key, fallback) {
    return KL.t ? KL.t(key, fallback) : fallback;
  }

  function escReserved(value) {
    /* The Wi-Fi and vCard formats both reserve \ ; , : and " . */
    return String(value == null ? "" : value).replace(/([\\;,":])/g, "\\$1");
  }

  function vcardEscape(value) {
    return String(value == null ? "" : value)
      .replace(/\\/g, "\\\\")
      .replace(/([;,])/g, "\\$1")
      .replace(/\r?\n/g, "\\n");
  }

  function wifiText() {
    var ssid = $("#qrSsid") ? $("#qrSsid").value.trim() : "";
    var pass = $("#qrPass") ? $("#qrPass").value : "";
    var sec = $("#qrSec") ? $("#qrSec").value : "WPA";
    var hidden = $("#qrHidden") && $("#qrHidden").checked;
    if (!ssid) return "";
    var out = "WIFI:T:" + (sec === "nopass" ? "nopass" : sec) + ";S:" + escReserved(ssid) + ";";
    if (sec !== "nopass" && pass) out += "P:" + escReserved(pass) + ";";
    if (hidden) out += "H:true;";
    return out + ";";
  }

  function contactText() {
    var name = $("#qrName") ? $("#qrName").value.trim() : "";
    var org = $("#qrOrg") ? $("#qrOrg").value.trim() : "";
    var phone = $("#qrPhone") ? $("#qrPhone").value.trim() : "";
    var email = $("#qrEmail") ? $("#qrEmail").value.trim() : "";
    if (!name && !org && !phone && !email) return "";
    var lines = ["BEGIN:VCARD", "VERSION:3.0"];
    if (name) lines.push("FN:" + vcardEscape(name));
    if (org) lines.push("ORG:" + vcardEscape(org));
    if (phone) lines.push("TEL;TYPE=CELL:" + phone.replace(/\s+/g, ""));
    if (email) lines.push("EMAIL:" + email);
    lines.push("END:VCARD");
    return lines.join("\n");
  }

  function payload() {
    if (state.mode === "wifi") return wifiText();
    if (state.mode === "contact") return contactText();
    return $("#qrText") ? $("#qrText").value : "";
  }

  function levelLabel(level) {
    var names = { L: t("qr.ec.low", "Low"), M: t("qr.ec.medium", "Medium"),
                  Q: t("qr.ec.quartile", "Quartile"), H: t("qr.ec.high", "High") };
    return names[level] + " (" + KLqr.eccPercent[level] + "%)";
  }

  function showEmpty(message) {
    var box = $("#qrStage"), ph = $("#qrEmpty"), svg = $("#qrPreview");
    state.result = null;
    if (svg) { svg.innerHTML = ""; svg.hidden = true; }
    if (ph) { ph.textContent = message; ph.hidden = false; }
    if (box) box.classList.add("is-empty");
    if ($("#qrMeta")) $("#qrMeta").textContent = "";
    if ($("#qrDlPng")) $("#qrDlPng").disabled = true;
    if ($("#qrDlSvg")) $("#qrDlSvg").disabled = true;
  }

  function draw(result) {
    var svg = $("#qrPreview"), ph = $("#qrEmpty"), box = $("#qrStage");
    var markup = KLqr.svg(result, 4, 720);
    svg.innerHTML = markup;
    svg.hidden = false;
    var node = svg.querySelector("svg");
    if (node) {
      node.setAttribute("role", "img");
      node.setAttribute("aria-label", t("qr.preview.label", "Your QR code"));
    }
    if (ph) ph.hidden = true;
    if (box) box.classList.remove("is-empty");
    if ($("#qrDlPng")) $("#qrDlPng").disabled = false;
    if ($("#qrDlSvg")) $("#qrDlSvg").disabled = false;

    var meta = $("#qrMeta");
    if (meta) {
      meta.textContent = t("qr.meta.version", "Version") + " " + result.version + " · " +
        result.size + " × " + result.size + " " + t("qr.meta.modules", "modules") + " · " +
        levelLabel(result.ec);
    }
    var left = KLqr.capacity(result.ec) - result.bytes;
    var note = $("#qrNote");
    if (note) {
      note.textContent = left > 0
        ? t("qr.note.room", "Room for about {n} more characters at this error level.").replace("{n}", left.toLocaleString(KL.locale ? KL.locale() : "en"))
        : t("qr.note.full", "This text fills the largest code at this error level.");
    }
  }

  function update() {
    var text = payload();
    var level = $("#qrEc") ? $("#qrEc").value : "M";
    if (!String(text).trim()) {
      showEmpty(t("qr.empty.state", "Type a link, a network name or your details, and the code appears here."));
      KLui.setStatus($("#qrStatus"), "");
      return;
    }
    var result = KLqr.encode(text, { ec: level });
    if (result.error === "long") {
      showEmpty(t("qr.empty.long", "That is too long for one code at this error level."));
      KLui.setStatus($("#qrStatus"),
        t("qr.err.long", "Too much text for a single QR code. Shorten it, or choose a lower error correction level."), "err");
      return;
    }
    if (result.error) {
      showEmpty(t("qr.empty.state", "Type a link, a network name or your details, and the code appears here."));
      return;
    }
    state.result = result;
    draw(result);
    var tip = result.version >= 15
      ? t("qr.tip.large", "Large code: shorten the text if you can. Fewer characters mean bigger modules and an easier scan from across a room.")
      : "";
    KLui.setStatus($("#qrStatus"), tip, tip ? "ok" : "");
  }

  var later = KLui.debounce(update, 160);

  function selectMode(mode) {
    state.mode = mode;
    $$("[data-qr-tab]").forEach(function (btn) {
      var on = btn.getAttribute("data-qr-tab") === mode;
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    });
    $$("[data-qr-panel]").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-qr-panel") !== mode;
    });
    update();
  }

  function pngDownload() {
    if (!state.result) return;
    var result = state.result, span = result.size + 8;
    var px = state.size, scale = Math.max(1, Math.floor(px / span));
    var side = scale * span;
    var canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, side, side);
    ctx.fillStyle = "#000000";
    for (var r = 0; r < result.size; r++) {
      for (var c = 0; c < result.size; c++) {
        if (result.matrix[r][c]) ctx.fillRect((c + 4) * scale, (r + 4) * scale, scale, scale);
      }
    }
    var done = function (blob) {
      if (blob) KLui.download(blob, "kitolo-qr-code.png");
      else KLui.setStatus($("#qrStatus"), t("qr.err.png", "This browser could not export the image. Try the SVG download."), "err");
    };
    if (canvas.toBlob) canvas.toBlob(done, "image/png");
    else KLui.setStatus($("#qrStatus"), t("qr.err.png", "This browser could not export the image. Try the SVG download."), "err");
  }

  function svgDownload() {
    if (!state.result) return;
    var svg = KLqr.svg(state.result, 4, state.size);
    KLui.download(new Blob([svg], { type: "image/svg+xml" }), "kitolo-qr-code.svg");
    KLui.setStatus($("#qrStatus"), t("qr.saved", "Saved to your downloads."), "ok");
  }

  function init() {
    $$("[data-qr-tab]").forEach(function (btn) {
      KLui.on(btn, "click", function () { selectMode(btn.getAttribute("data-qr-tab")); });
    });
    $$("#qrText, #qrSsid, #qrPass, #qrSec, #qrHidden, #qrName, #qrOrg, #qrPhone, #qrEmail, #qrEc")
      .forEach(function (el) {
        KLui.on(el, el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input",
          function () { later(); });
      });
    KLui.on($("#qrSize"), "change", function () { state.size = Number($("#qrSize").value) || 512; });
    KLui.on($("#qrDlPng"), "click", pngDownload);
    KLui.on($("#qrDlSvg"), "click", svgDownload);
    KLui.on(document, "kl:locale", function () { update(); });
    selectMode("text");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  return { update: update, payload: payload };
})();
