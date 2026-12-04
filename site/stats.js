// Private shop stats (stats.html), behind the Worker's STATS_PASSWORD:
//  - Whole site: visits, page views, top pages, referrers, countries and devices
//    from Cloudflare Web Analytics (the Worker's /site endpoint).
//  - Stock Drop: which photos of the current drop get opened, circled, asked
//    about and shared (the Worker's /stats endpoint).
(function () {
  const cfg = window.SITE_CONFIG || {};
  const D = window.DROP && Array.isArray(window.DROP.photos) && window.DROP.photos.length ? window.DROP : null;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const statsUrl = String(cfg.statsUrl || "").replace(/\/+$/, "");
  const PW = "mstrdartcg-stats-pw";
  const KINDS = ["open", "circle", "ask", "share"];
  const nf = (n) => Number(n || 0).toLocaleString();
  let data = null;
  let days = 7;

  if (!statsUrl) { $("st-error").textContent = "Stats aren't set up yet (config.js statsUrl)."; $("st-error").hidden = false; $("st-login").hidden = false; return; }

  const saved = () => { try { return localStorage.getItem(PW) || sessionStorage.getItem(PW) || ""; } catch (e) { return ""; } };
  const forget = () => { try { localStorage.removeItem(PW); sessionStorage.removeItem(PW); } catch (e) {} };
  const get = (path, pw) => fetch(statsUrl + path, { headers: { Authorization: "Bearer " + pw }, cache: "no-store" });

  function showLogin(msg) {
    const err = $("st-error");
    err.textContent = msg || "";
    err.hidden = !msg;
    $("st-login").hidden = false;
    $("st-out").hidden = true;
  }

  // ---------- whole site ----------
  const items = new Map(((window.LISTINGS || {}).items || []).map((it) => [String(it.id), it.title]));
  const PAGES = { "/": "Home", "/index.html": "Home", "/drop.html": "Stock Drop", "/about.html": "About", "/privacy.html": "Privacy notice", "/stats.html": "Stats (this page)", "/404.html": "Page not found" };
  function pageName(path) {
    if (PAGES[path]) return PAGES[path];
    const m = /^\/item\/([^/]+?)(?:\.html)?$/.exec(path || "");
    if (m) { const id = decodeURIComponent(m[1]); return items.has(id) ? items.get(id) : `Item ${id} (no longer listed)`; }
    return path || "(unknown)";
  }
  function refName(host) {
    const h = String(host || "").toLowerCase().replace(/^www\./, "");
    if (!h) return "Direct (typed in, bookmark or app)";
    if (/(^|\.)instagram\.com$/.test(h)) return "Instagram";
    if (/(^|\.)facebook\.com$|^fb\.me$/.test(h)) return "Facebook";
    if (/(^|\.)google\.[a-z.]+$/.test(h)) return "Google";
    if (/(^|\.)bing\.com$/.test(h)) return "Bing";
    if (/(^|\.)ebay\.[a-z.]+$/.test(h)) return "eBay";
    if (/(^|\.)t\.co$|(^|\.)x\.com$|(^|\.)twitter\.com$/.test(h)) return "X (Twitter)";
    if (/(^|\.)tiktok\.com$/.test(h)) return "TikTok";
    if (/(^|\.)reddit\.com$/.test(h)) return "Reddit";
    return h;
  }
  let regions = null;
  try { regions = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) {}
  const countryName = (c) => { if (!c) return "Unknown"; try { return (regions && regions.of(c)) || c; } catch (e) { return c; } };
  const deviceName = (d) => (d ? d.charAt(0).toUpperCase() + d.slice(1) : "Unknown");

  // merge rows that map to the same label (e.g. "/" and "/index.html")
  function group(rows, name, field, skip) {
    const by = new Map();
    for (const r of rows || []) {
      if (skip && skip(r.k)) continue;
      const label = name(r.k);
      const o = by.get(label) || { label, n: 0, path: r.k };
      o.n += r[field] || 0;
      by.set(label, o);
    }
    return [...by.values()].filter((o) => o.n > 0).sort((a, b) => b.n - a.n);
  }

  function list(id, rows, unit, link) {
    const ol = $(id);
    ol.replaceChildren();
    if (!rows.length) { ol.append(el("li", "stats-li-empty", "Nothing yet")); return; }
    const max = rows[0].n;
    rows.slice(0, 10).forEach((r) => {
      const li = el("li");
      li.style.setProperty("--w", Math.max(2, Math.round((r.n / max) * 100)) + "%");
      let name;
      if (link && r.path && r.path.startsWith("/")) {
        name = el("a", "stats-li-name", r.label);
        name.href = r.path.slice(1) || "./";
        name.target = "_blank";
        name.rel = "noopener";
      } else name = el("span", "stats-li-name", r.label);
      name.title = r.label;
      li.append(name, el("span", "stats-li-n", nf(r.n)));
      li.title = `${r.label}: ${nf(r.n)} ${unit}`;
      ol.append(li);
    });
  }

  function chart(daily, from, to) {
    const box = $("site-chart");
    box.replaceChildren();
    const got = new Map((daily || []).map((r) => [r.k, r]));
    const out = [];
    const d = new Date(from.slice(0, 10) + "T00:00:00Z");
    const end = to.slice(0, 10);
    for (let i = 0; i < 40; i++) {
      const k = d.toISOString().slice(0, 10);
      out.push({ k, visits: (got.get(k) || {}).visits || 0, views: (got.get(k) || {}).views || 0 });
      if (k >= end) break;
      d.setUTCDate(d.getUTCDate() + 1);
    }
    const max = Math.max(1, ...out.map((r) => r.visits));
    const fmt = (k) => new Date(k + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
    box.classList.toggle("dense", out.length > 10);
    out.forEach((r, i) => {
      const col = el("div", "stats-bar");
      col.title = `${fmt(r.k)}: ${nf(r.visits)} visits, ${nf(r.views)} page views`;
      const bar = el("span");
      bar.style.height = Math.round((r.visits / max) * 100) + "%";
      const n = el("em", null, r.visits ? nf(r.visits) : "");
      const lab = el("small", null, out.length > 10 && i % 5 && i !== out.length - 1 ? "" : fmt(r.k));
      col.append(n, bar, lab);
      box.append(col);
    });
  }

  function totals(id, items) {
    const box = $(id);
    box.replaceChildren();
    items.forEach(([n, label]) => {
      const d = el("div");
      d.append(el("strong", null, n), " " + label);
      box.append(d);
    });
  }

  function renderSite(j) {
    const t = j.total || {};
    totals("site-totals", [
      [nf(t.visits), "visits"],
      [nf(t.views), "page views"],
      [t.visits ? (t.views / t.visits).toFixed(1) : "0", "pages per visit"],
      [nf(group(j.refs, refName, "visits", (h) => /(^|\.)mstrdartcg\.com$/i.test(h || "")).filter((r) => r.label === "Instagram").reduce((a, r) => a + r.n, 0)), "visits from Instagram"],
    ]);
    chart(j.daily, j.from, j.to);
    list("site-pages", group(j.pages, pageName, "views"), "page views", true);
    list("site-refs", group(j.refs, refName, "visits", (h) => /(^|\.)mstrdartcg\.com$/i.test(h || "")), "visits");
    list("site-countries", group(j.countries, countryName, "visits"), "visits");
    list("site-devices", group(j.devices, deviceName, "visits"), "visits");
  }

  // returns "ok", "auth" (wrong password) or "error"
  async function loadSite(pw) {
    const err = $("site-error");
    err.hidden = true;
    $("site-out").classList.add("loading");
    let res, j;
    try {
      res = await get(`/site?days=${days}`, pw);
      j = await res.json().catch(() => ({}));
    } catch (e) {
      res = null;
    }
    $("site-out").classList.remove("loading");
    if (res && res.status === 401) return "auth";
    if (!res || !res.ok) {
      err.textContent = "Couldn't load the site numbers" + (j && j.error ? `: ${j.error}` : ". Try again in a minute.");
      err.hidden = false;
      return res ? "ok" : "error";
    }
    renderSite(j);
    return "ok";
  }

  // ---------- stock drop ----------
  async function loadDrop(pw) {
    if (!D) { $("st-none").hidden = false; $("drop-out").hidden = true; return; }
    $("st-meta").textContent = `${D.title || "Current drop"} · ${D.photos.length} photos`;
    let j;
    try {
      const res = await get(`/stats?d=${encodeURIComponent(D.id)}`, pw);
      if (!res.ok) throw new Error(res.status);
      j = await res.json();
    } catch (e) {
      $("st-meta").textContent += " · couldn't load the photo counts, try Refresh";
      return;
    }
    const by = new Map();
    for (const r of j.rows || []) {
      const o = by.get(r.photo_id) || {};
      o[r.kind] = r.n;
      by.set(r.photo_id, o);
    }
    data = D.photos.map((p, i) => ({ p, i, ...Object.fromEntries(KINDS.map((k) => [k, (by.get(p.id) || {})[k] || 0])) }));
    renderDrop();
  }

  function renderDrop() {
    if (!data) return;
    const tot = Object.fromEntries(KINDS.map((k) => [k, data.reduce((a, r) => a + r[k], 0)]));
    totals("st-totals", [[nf(tot.open), "photo views"], [nf(tot.circle), "items circled"], [nf(tot.ask), "photos asked about"], [nf(tot.share), "shares"]]);
    const sort = $("st-sort").value;
    const rows = [...data].sort((a, b) => sort === "order" ? a.i - b.i : (b[sort] - a[sort]) || (b.circle - a.circle) || (b.open - a.open) || a.i - b.i);
    const tbody = $("st-rows");
    tbody.replaceChildren();
    rows.forEach((r, n) => {
      const tr = el("tr");
      const rank = el("td", null, sort === "order" ? "" : String(n + 1));
      const ph = el("td");
      const a = el("a");
      a.href = `drop.html#photo-${r.i + 1}`;
      a.target = "_blank";
      a.rel = "noopener";
      const im = el("img");
      im.src = r.p.thumb || r.p.src;
      im.alt = "";
      im.loading = "lazy";
      a.append(im, document.createTextNode(`Photo ${r.i + 1}`));
      ph.append(a);
      tr.append(rank, ph);
      KINDS.forEach((k) => {
        const td = el("td", k === sort && r[k] ? "hot" : null, r[k] ? nf(r[k]) : "–");
        tr.append(td);
      });
      tbody.append(tr);
    });
  }

  // ---------- login and controls ----------
  async function load(pw) {
    if (!pw) { showLogin(""); return false; }
    const s = await loadSite(pw);
    if (s === "auth") { forget(); showLogin("That password didn't work."); return false; }
    if (s === "error") { showLogin("Couldn't reach the stats counter. Try again in a minute."); return false; }
    $("st-login").hidden = true;
    $("st-out").hidden = false;
    await loadDrop(pw);
    return true;
  }

  $("st-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pw = $("st-pw").value;
    if (await load(pw)) {
      try { ($("st-remember").checked ? localStorage : sessionStorage).setItem(PW, pw); } catch (e) {}
      $("st-pw").value = "";
    }
  });
  $("st-sort").addEventListener("change", renderDrop);
  $("st-refresh").addEventListener("click", () => load(saved()));
  $("st-logout").addEventListener("click", () => { forget(); showLogin(""); });
  document.querySelectorAll(".stats-period button").forEach((b) => {
    b.addEventListener("click", async () => {
      days = Number(b.dataset.days) || 7;
      document.querySelectorAll(".stats-period button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if ((await loadSite(saved())) === "auth") { forget(); showLogin("That password didn't work."); }
    });
  });

  const pw = saved();
  if (pw) load(pw); else $("st-login").hidden = false;
})();
