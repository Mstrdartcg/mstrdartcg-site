// Privacy-friendly visitor stats (Cloudflare Web Analytics).
// No cookies, no fingerprinting, nothing stored on the visitor's device.
// Only runs on the live site, and only once a token is set in config.js.
(function () {
  const cfg = window.SITE_CONFIG || {};
  const token = cfg.analyticsToken;
  if (!token || !/mstrdartcg\.com$/.test(location.hostname)) return;
  const s = document.createElement("script");
  s.defer = true;
  s.src = "https://static.cloudflareinsights.com/beacon.min.js";
  s.setAttribute("data-cf-beacon", JSON.stringify({ token }));
  document.head.appendChild(s);
})();
