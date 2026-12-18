/* Invoice maker — everything stays in this browser tab (plus a local draft). */
(function () {
  "use strict";

  var $ = KLui.$, $$ = KLui.$$, on = KLui.on;
  var form = $("#invForm"), itemsBox = $("#items"), statusEl = $("#invStatus");
  var STORE = KLui.storage("kl.invoice.v1");
  var fields = ["bizName", "bizAddr", "bizEmail", "bizPhone", "bizTax", "clientName", "clientAddr",
    "clientEmail", "invNumber", "invDate", "dueDate", "currency", "taxRate", "discountType",
    "discountValue", "shipping", "notes", "terms"];

  function t(key, fallback) { return KL && KL.t ? KL.t(key, fallback) : fallback; }

  function money(v) { return KLui.money(v, currencyEl.value); }

  var currencyEl = $("#currency");

  function fillCurrencies() {
    var frag = document.createDocumentFragment();
    KLCurrency.list.forEach(function (c) {
      var o = document.createElement("option");
      o.value = c.c;
      o.textContent = c.c + "  " + c.s + "  ·  " + c.n;
      frag.appendChild(o);
    });
    currencyEl.appendChild(frag);
  }

  function rowEl(desc, qty, unit) {
    var row = document.createElement("div");
    row.className = "inv-item";
    row.setAttribute("data-row", "");
    row.innerHTML =
      '<input type="text" name="desc" placeholder="Description" aria-label="Item description">' +
      '<input type="number" name="qty" inputmode="decimal" min="0" step="any" value="1" aria-label="Quantity" placeholder="Qty">' +
      '<input type="number" name="unit" inputmode="decimal" min="0" step="any" value="0" aria-label="Unit price" placeholder="Price">' +
      '<button class="del" type="button" data-del aria-label="Remove this line">×</button>';
    row.querySelector("[name=desc]").value = desc || "";
    row.querySelector("[name=qty]").value = qty == null ? "1" : qty;
    row.querySelector("[name=unit]").value = unit == null ? "0" : unit;
    return row;
  }

  function readItems() {
    return $$("[data-row]", itemsBox).map(function (row) {
      return {
        desc: row.querySelector("[name=desc]").value,
        qty: row.querySelector("[name=qty]").value,
        unit: row.querySelector("[name=unit]").value
      };
    });
  }

  function readForm() {
    var out = {};
    fields.forEach(function (id) {
      var el = $("#" + id);
      out[id] = el ? el.value : "";
    });
    out.items = readItems();
    return out;
  }

  function render() {
    var f = readForm();
    var code = f.currency || KLui.defaultCurrency();
    var calc = KLinv.compute(f.items, {
      currency: code,
      discountType: f.discountType,
      discountValue: f.discountValue,
      taxRate: f.taxRate,
      shipping: f.shipping
    });
    var dp = calc.dp;

    /* seller */
    $("#pBizName").textContent = f.bizName || t("inv.yourbusiness", "Your business");
    $("#pBizMeta").textContent = [f.bizAddr, f.bizEmail, f.bizPhone].filter(Boolean).join("\n");
    $("#pBizTax").textContent = f.bizTax || "–";

    /* customer */
    $("#pClientName").textContent = f.clientName || t("inv.customer", "Customer");
    $("#pClientMeta").textContent = [f.clientAddr, f.clientEmail].filter(Boolean).join("\n");

    /* meta */
    $("#pInvNo").textContent = f.invNumber || "INV-0001";
    $("#pDate").textContent = KLui.prettyDate(f.invDate);
    $("#pDue").textContent = KLui.prettyDate(f.dueDate);

    /* lines */
    var tbody = $("#pItems");
    tbody.innerHTML = "";
    if (!calc.lines.length) {
      var tr = document.createElement("tr");
      tr.innerHTML = '<td colspan="4" style="color:#8a9099">' + KLui.esc(t("inv.nolines", "Add an item to see it here.")) + "</td>";
      tbody.appendChild(tr);
    } else {
      calc.lines.forEach(function (l) {
        var tr = document.createElement("tr");
        tr.innerHTML =
          "<td>" + KLui.esc(l.desc || "—") + "</td>" +
          '<td class="r">' + KLui.num(l.qty, l.qty % 1 ? 2 : 0) + "</td>" +
          '<td class="r">' + KLui.money(l.unit, code) + "</td>" +
          '<td class="r">' + KLui.money(l.amount, code) + "</td>";
        tbody.appendChild(tr);
      });
    }

    /* totals */
    $("#pSubtotal").textContent = KLui.money(calc.subtotal, code);
    var discLabel = calc.discountType === "percent"
      ? t("inv.discount", "Discount") + " (" + KLui.num(calc.discountValue, calc.discountValue % 1 ? 2 : 0) + "%)"
      : t("inv.discount", "Discount");
    $("#pDiscountLabel").textContent = discLabel;
    $("#pDiscount").textContent = "−" + KLui.money(calc.discount, code);
    $("#pDiscountRow").style.display = calc.discount > 0 ? "" : "none";
    $("#pShipping").textContent = KLui.money(calc.shipping, code);
    $("#pShippingRow").style.display = calc.shipping > 0 ? "" : "none";
    $("#pTaxLabel").textContent = t("inv.tax", "Tax") + (calc.taxRate ? " (" + KLui.num(calc.taxRate, calc.taxRate % 1 ? 2 : 0) + "%)" : "");
    $("#pTax").textContent = KLui.money(calc.tax, code);
    $("#pTaxRow").style.display = calc.tax > 0 ? "" : "none";
    $("#pTotal").textContent = KLui.money(calc.total, code);
    $("#pWords").textContent = calc.total > 0 ? KLinv.amountInWords(calc.total, code) : "";

    $("#pNotes").textContent = f.notes || "";
    $("#pTerms").textContent = f.terms || "";
    $("#pTerms").style.display = f.terms ? "" : "none";

    return calc;
  }

  function saveDraft() {
    STORE.set(readForm());
  }
  var saveSoon = KLui.debounce(saveDraft, 600);
  var renderSoon = KLui.debounce(render, 120);

  function nextNumber(dateStr) {
    var d = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var ym = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0");
    var seq = 1;
    var saved = STORE.get(null);
    if (saved && saved.invNumber) {
      var m = /-(\d+)$/.exec(saved.invNumber);
      if (m) seq = parseInt(m[1], 10) || 1;
    }
    return "INV-" + ym + "-" + String(seq).padStart(3, "0");
  }

  function init() {
    fillCurrencies();
    var today = KLui.todayISO();
    var draft = STORE.get(null);

    if (draft) {
      fields.forEach(function (id) {
        if (draft[id] != null && $("#" + id)) $("#" + id).value = draft[id];
      });
      if (Array.isArray(draft.items) && draft.items.length) {
        itemsBox.innerHTML = "";
        draft.items.forEach(function (it) { itemsBox.appendChild(rowEl(it.desc, it.qty, it.unit)); });
      }
      if (!draft.invDate) $("#invDate").value = today;
      if (!draft.dueDate) $("#dueDate").value = KLui.addDaysISO(today, 14);
      if (!draft.currency) currencyEl.value = KLui.defaultCurrency();
    } else {
      $("#invDate").value = today;
      $("#dueDate").value = KLui.addDaysISO(today, 14);
      $("#invNumber").value = nextNumber(today);
      currencyEl.value = KLui.defaultCurrency();
    }
    if (!$("#invNumber").value) $("#invNumber").value = nextNumber($("#invDate").value);
    render();
  }

  /* --- events --- */
  on(form, "input", function (e) {
    if (e.target && (e.target.name === "desc" || e.target.name === "qty" || e.target.name === "unit")) {
      renderSoon();
    } else {
      renderSoon();
    }
    saveSoon();
  });
  on(form, "change", function (e) {
    render();
    saveSoon();
    if (e.target && e.target.id === "invDate" && !STORE.get(null)) {
      /* keep the number sensible when the month changes */
      $("#invNumber").value = nextNumber($("#invDate").value);
    }
  });
  on(form, "submit", function (e) { e.preventDefault(); });

  on($("#addItem"), "click", function () {
    var row = rowEl("", "1", "0");
    itemsBox.appendChild(row);
    row.querySelector("[name=desc]").focus();
    render();
    saveDraft();
  });

  on(itemsBox, "click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-del]") : null;
    if (!btn) return;
    var rows = $$("[data-row]", itemsBox);
    if (rows.length <= 1) {
      /* keep one empty row instead of an empty table */
      var row = rows[0];
      row.querySelector("[name=desc]").value = "";
      row.querySelector("[name=qty]").value = "1";
      row.querySelector("[name=unit]").value = "0";
    } else {
      btn.closest("[data-row]").remove();
    }
    render();
    saveDraft();
  });

  on($("#printBtn"), "click", function () {
    render();
    setTimeout(function () { window.print(); }, 60);
  });

  on($("#copyBtn"), "click", function () {
    var calc = render();
    var f = readForm();
    var lines = [
      f.bizName || "",
      f.bizAddr || "",
      "",
      t("inv.word", "INVOICE") + " " + (f.invNumber || ""),
      (f.clientName ? (t("inv.billto", "Bill to") + ": " + f.clientName) : ""),
      ""
    ];
    calc.lines.forEach(function (l) {
      lines.push("• " + (l.desc || "-") + " · " + l.qty + " × " + KLui.money(l.unit, calc.currency) + " = " + KLui.money(l.amount, calc.currency));
    });
    lines.push("");
    lines.push(t("inv.subtotal", "Subtotal") + ": " + KLui.money(calc.subtotal, calc.currency));
    if (calc.discount > 0) lines.push(t("inv.discount", "Discount") + ": -" + KLui.money(calc.discount, calc.currency));
    if (calc.shipping > 0) lines.push(t("inv.shipping", "Delivery") + ": " + KLui.money(calc.shipping, calc.currency));
    if (calc.tax > 0) lines.push(t("inv.tax", "Tax") + ": " + KLui.money(calc.tax, calc.currency));
    lines.push(t("inv.total", "Total") + ": " + KLui.money(calc.total, calc.currency));
    if (f.terms) lines.push("", f.terms);
    var text = lines.filter(function (l) { return l !== undefined; }).join("\n");

    function done(ok) {
      KLui.setStatus(statusEl, ok ? t("inv.copied", "Copied. Paste it into a message or email.") : t("inv.copyfail", "Copying was blocked by the browser. Select the preview text instead."), ok ? "ok" : "err");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  });

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    done(ok);
  }

  on($("#clearBtn"), "click", function () {
    if (!window.confirm(t("inv.clearconfirm", "Clear the saved draft and all fields?"))) return;
    STORE.clear();
    form.reset();
    itemsBox.innerHTML = "";
    itemsBox.appendChild(rowEl("", "1", "0"));
    var today = KLui.todayISO();
    $("#invDate").value = today;
    $("#dueDate").value = KLui.addDaysISO(today, 14);
    $("#invNumber").value = nextNumber(today);
    currencyEl.value = KLui.defaultCurrency();
    render();
    KLui.setStatus(statusEl, t("inv.cleared", "Cleared. Nothing is saved on this device."), "ok");
  });

  on(document, "kl:locale", render);

  /* a draft is worth more than a debounce: flush it when the page goes away */
  on(window, "pagehide", saveDraft);
  on(document, "visibilitychange", function () {
    if (document.visibilityState === "hidden") saveDraft();
  });

  init();
})();
