// FAQ and Terms of Sale: keep the discount and payment list in sync with config.js.
// Kept in its own file so the Content Security Policy needs no inline scripts.
(function () {
  var c = window.SITE_CONFIG || {};
  var p = c.paymentMethods;
  var list = p && p.length ? (p.length > 1 ? p.slice(0, -1).join(", ") + " and " + p[p.length - 1] : p[0]) : "";
  if (c.discountPercent) document.querySelectorAll(".faq-pct, .t-pct").forEach(function (el) { el.textContent = c.discountPercent + "%"; });
  if (list) ["faq-pay", "t-pay"].forEach(function (id) { var el = document.getElementById(id); if (el) el.textContent = list; });
})();
