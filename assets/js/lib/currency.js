/* Currency table for the invoice maker. Kept small and explicit: code, symbol,
 * English name used in the amount-in-words line, and decimal digits. */
var KLCurrency = (function () {
  "use strict";
  var list = [
    { c: "USD", s: "$", n: "US dollars", d: 2 },
    { c: "EUR", s: "€", n: "euros", d: 2 },
    { c: "GBP", s: "£", n: "pounds sterling", d: 2 },
    { c: "PHP", s: "₱", n: "Philippine pesos", d: 2 },
    { c: "IDR", s: "Rp", n: "Indonesian rupiah", d: 0 },
    { c: "INR", s: "₹", n: "Indian rupees", d: 2 },
    { c: "KRW", s: "₩", n: "Korean won", d: 0 },
    { c: "JPY", s: "¥", n: "Japanese yen", d: 0 },
    { c: "CNY", s: "CN¥", n: "Chinese yuan", d: 2 },
    { c: "BRL", s: "R$", n: "Brazilian reais", d: 2 },
    { c: "MXN", s: "MX$", n: "Mexican pesos", d: 2 },
    { c: "NGN", s: "₦", n: "Nigerian naira", d: 2 },
    { c: "ZAR", s: "R", n: "South African rand", d: 2 },
    { c: "KES", s: "KSh", n: "Kenyan shillings", d: 2 },
    { c: "GHS", s: "GH₵", n: "Ghanaian cedis", d: 2 },
    { c: "EGP", s: "E£", n: "Egyptian pounds", d: 2 },
    { c: "PKR", s: "₨", n: "Pakistani rupees", d: 2 },
    { c: "BDT", s: "৳", n: "Bangladeshi taka", d: 2 },
    { c: "THB", s: "฿", n: "Thai baht", d: 2 },
    { c: "VND", s: "₫", n: "Vietnamese dong", d: 0 },
    { c: "MYR", s: "RM", n: "Malaysian ringgit", d: 2 },
    { c: "SGD", s: "S$", n: "Singapore dollars", d: 2 },
    { c: "TRY", s: "₺", n: "Turkish lira", d: 2 },
    { c: "AED", s: "AED", n: "UAE dirhams", d: 2 },
    { c: "SAR", s: "SAR", n: "Saudi riyals", d: 2 },
    { c: "COP", s: "CO$", n: "Colombian pesos", d: 0 },
    { c: "ARS", s: "AR$", n: "Argentine pesos", d: 2 },
    { c: "PEN", s: "S/", n: "Peruvian soles", d: 2 },
    { c: "CLP", s: "CL$", n: "Chilean pesos", d: 0 },
    { c: "AUD", s: "A$", n: "Australian dollars", d: 2 },
    { c: "CAD", s: "C$", n: "Canadian dollars", d: 2 },
    { c: "CHF", s: "CHF", n: "Swiss francs", d: 2 },
    { c: "PLN", s: "zł", n: "Polish zloty", d: 2 },
    { c: "UAH", s: "₴", n: "Ukrainian hryvnia", d: 2 }
  ];
  var byCode = {};
  list.forEach(function (x) { byCode[x.c] = x; });
  return {
    list: list,
    get: function (code) { return byCode[code] || byCode.USD; },
    digits: function (code) { return byCode[code] ? byCode[code].d : 2; },
    symbol: function (code) { return (byCode[code] || byCode.USD).s; }
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = KLCurrency;
