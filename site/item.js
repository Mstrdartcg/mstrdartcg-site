// Item pages: tap a thumbnail to show that photo.
document.querySelectorAll(".ip-thumb").forEach((b) => {
  b.addEventListener("click", () => {
    const main = document.getElementById("ip-photo");
    if (main) {
      main.srcset = b.dataset.srcset || "";
      main.src = b.dataset.src;
    }
    // the soft blurred fill uses the small copy
    const wrap = document.getElementById("ip-main");
    const fill = b.querySelector("img");
    if (wrap && fill) wrap.style.setProperty("--ph", `url("${fill.src.replace(/["\\\n]/g, encodeURIComponent)}")`);
    document.querySelectorAll(".ip-thumb").forEach((x) => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-pressed", String(x === b));
    });
  });
});

// Item stats: counts views, "Ask about it" and "View on eBay" taps for this item on the
// shop's own Cloudflare counter (config.js statsUrl). Counts only: no visitor details.
(function () {
  const cfg = window.SITE_CONFIG || {};
  const statsUrl = String(cfg.statsUrl || "").replace(/\/+$/, "");
  const m = /\/item\/(\d+)(?:\.html)?$/.exec(location.pathname);
  if (!statsUrl || !m || !(/mstrdartcg\.com$/.test(location.hostname) || cfg.statsTest === true)) return;
  const sent = new Set();
  const track = (kind) => {
    if (sent.has(kind)) return;
    sent.add(kind);
    const body = JSON.stringify({ d: "items", p: m[1], k: kind });
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon(statsUrl + "/e", new Blob([body], { type: "text/plain" }))))
        fetch(statsUrl + "/e", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
    } catch (e) {}
  };
  track("view");
  document.querySelectorAll(".ip-actions a").forEach((a) => {
    if (/ig\.me|instagram\.com/.test(a.href)) a.addEventListener("click", () => track("ask"));
    else if (/ebay\./.test(a.href)) a.addEventListener("click", () => track("ebay"));
  });
})();