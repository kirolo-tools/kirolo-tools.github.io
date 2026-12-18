/* QR page: the form turns into one text string, the encoder turns that into a
 * grid, and the grid is drawn as SVG for the screen and as a PNG/SVG download.
 * Everything stays in the tab. */
var KLqrui = (function () {
  "use strict";

  var $ = KLui.$, $$ = KLui.$$;
  var state = { mode: "text", result: null, size: 512 };
  var msgDefault = null;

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

  /* Phone / parking: the encoder's telUri keeps digits, hyphens and one
   * leading +, so the code carries a tel: link the scanner hands to the dialer. */
  function phoneText() {
    var el = $("#qrTel");
    return KLqr.telUri(el ? el.value : "");
  }

  function signMessage() {
    var el = $("#qrPhoneMsg");
    var v = el ? el.value.trim() : "";
    return v || t("qr.phone.msg.default", "Temporarily parked — Scan to call");
  }

  function fillDefaultMessage() {
    var el = $("#qrPhoneMsg");
    if (!el) return;
    var def = t("qr.phone.msg.default", "Temporarily parked — Scan to call");
    if (!el.value.trim() || el.value === msgDefault) el.value = def;
    msgDefault = def;
  }

  function payload() {
    if (state.mode === "wifi") return wifiText();
    if (state.mode === "contact") return contactText();
    if (state.mode === "phone") return phoneText();
    return $("#qrText") ? $("#qrText").value : "";
  }

  /* The parking card is one QR code with the sign message underneath. */
  function cardHtml(result) {
    return '<div class="park-card-qr">' + KLqr.svg(result, 4, 720) + "</div>" +
      '<p class="park-card-msg">' + KLui.esc(signMessage()) + "</p>";
  }

  function setView() {
    var hasCard = state.mode === "phone" && !!state.result;
    var wrap = $("#qrCardWrap"), stage = $("#qrStage"), actions = $("#qrCardActions");
    if (wrap) {
      wrap.hidden = !hasCard;
      if (hasCard) $("#qrCard").innerHTML = cardHtml(state.result);
    }
    if (actions) actions.hidden = !hasCard;
    if (stage) stage.hidden = hasCard;
    if ($("#qrDlCard")) $("#qrDlCard").disabled = !hasCard;
    if ($("#qrPrintCard")) $("#qrPrintCard").disabled = !hasCard;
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
    setView();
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
    setView();
  }

  function update() {
    var text = payload();
    var level = $("#qrEc") ? $("#qrEc").value : "M";
    if (!String(text).trim()) {
      showEmpty(state.mode === "phone"
        ? t("qr.phone.empty", "Type a phone number, and the code appears here.")
        : t("qr.empty.state", "Type a link, a network name or your details, and the code appears here."));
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

  /* ---------- parking card (PNG + print) ---------- */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    var out = [], paras = String(text).split(/\r?\n/);
    for (var p = 0; p < paras.length; p++) {
      var words = paras[p].split(/\s+/), line = "";
      for (var i = 0; i < words.length; i++) {
        var word = words[i];
        if (!word) continue;
        if (ctx.measureText(word).width > maxWidth) {
          if (line) { out.push(line); line = ""; }
          var chunk = "";
          for (var c = 0; c < word.length; c++) {
            if (chunk && ctx.measureText(chunk + word.charAt(c)).width > maxWidth) {
              out.push(chunk);
              chunk = "";
            }
            chunk += word.charAt(c);
          }
          line = chunk;
        } else {
          var test = line ? line + " " + word : word;
          if (line && ctx.measureText(test).width > maxWidth) { out.push(line); line = word; }
          else line = test;
        }
      }
      if (line) out.push(line);
    }
    return out;
  }

  /* A 1200 x 1500 px dashboard card: framed, QR large and centred, sign
   * message in bold under it. Drawn on this device, like the plain PNG. */
  function drawCard(result) {
    var W = 1200, H = 1500;
    var canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext ? canvas.getContext("2d") : null;
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 16;
    roundRect(ctx, 34, 34, W - 68, H - 68, 46);
    ctx.stroke();
    var span = result.size + 8;
    var scale = Math.floor(820 / span);
    var side = scale * span;
    var qx = Math.round((W - side) / 2), qy = 86;
    ctx.fillStyle = "#000000";
    for (var r = 0; r < result.size; r++) {
      for (var c = 0; c < result.size; c++) {
        if (result.matrix[r][c]) ctx.fillRect(qx + (c + 4) * scale, qy + (r + 4) * scale, scale, scale);
      }
    }
    var msg = signMessage();
    var maxW = W - 190, px = 78, lines = [], lineH = 0;
    while (px >= 38) {
      ctx.font = "800 " + px + "px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";
      lines = wrapText(ctx, msg, maxW);
      lineH = Math.round(px * 1.28);
      if (lines.length * lineH <= 440) break;
      px -= 4;
    }
    ctx.fillStyle = "#111111";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    var zoneTop = qy + side + 40, zoneBottom = H - 90;
    var blockH = lines.length * lineH;
    var top = zoneTop + Math.max(0, Math.round((zoneBottom - zoneTop - blockH) / 2));
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], W / 2, top + i * lineH);
    return canvas;
  }

  function cardDownload() {
    if (!state.result || state.mode !== "phone") return;
    var status = $("#qrStatus");
    var fail = function () {
      KLui.setStatus(status, t("qr.card.err", "This browser could not export the card image. Try printing it instead."), "err");
    };
    var canvas = drawCard(state.result);
    if (!canvas || !canvas.toBlob) { fail(); return; }
    canvas.toBlob(function (blob) {
      if (!blob) { fail(); return; }
      KLui.download(blob, "kitolo-parking-card.png");
      KLui.setStatus(status, t("qr.card.saved", "Parking card saved to your downloads."), "ok");
    }, "image/png");
  }

  function clearPrint() {
    document.body.classList.remove("printing-card");
    var area = $("#qrPrintArea");
    if (area) area.innerHTML = "";
  }

  function printCard() {
    if (!state.result || state.mode !== "phone") return;
    var area = $("#qrPrintArea");
    if (area) area.innerHTML = '<div class="park-card">' + cardHtml(state.result) + "</div>";
    document.body.classList.add("printing-card");
    window.print();
  }

  function init() {
    fillDefaultMessage();
    $$("[data-qr-tab]").forEach(function (btn) {
      KLui.on(btn, "click", function () { selectMode(btn.getAttribute("data-qr-tab")); });
    });
    $$("#qrText, #qrSsid, #qrPass, #qrSec, #qrHidden, #qrName, #qrOrg, #qrPhone, #qrEmail, #qrTel, #qrPhoneMsg, #qrEc")
      .forEach(function (el) {
        KLui.on(el, el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input",
          function () { later(); });
      });
    KLui.on($("#qrSize"), "change", function () { state.size = Number($("#qrSize").value) || 512; });
    KLui.on($("#qrDlPng"), "click", pngDownload);
    KLui.on($("#qrDlSvg"), "click", svgDownload);
    KLui.on($("#qrDlCard"), "click", cardDownload);
    KLui.on($("#qrPrintCard"), "click", printCard);
    KLui.on(window, "afterprint", clearPrint);
    KLui.on(document, "kl:locale", function () { fillDefaultMessage(); update(); });
    selectMode("text");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  return { update: update, payload: payload, card: cardHtml };
})();
