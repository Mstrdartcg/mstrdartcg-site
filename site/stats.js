// Private shop stats (stats.html), behind the Worker's STATS_PASSWORD:
//  - Whole site: visits, page views, top pages, referrers, countries and devices
//    from Cloudflare Web Analytics (the Worker's /site endpoint).
//  - Google Search: clicks, times shown, searches, pages, countries and devices
//    from Google Search Console (the Worker's /gsc endpoint).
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
  let days = 7; // whole-site period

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

  // one bar per day from `from` to `to`; `field` sets the bar height, `tip` the hover text
  const fmtDay = (k) => new Date(k + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  function chart(id, daily, from, to, field, tip) {
    const box = $(id);
    box.replaceChildren();
    const got = new Map((daily || []).map((r) => [r.k, r]));
    const out = [];
    const d = new Date(from.slice(0, 10) + "T00:00:00Z");
    const end = to.slice(0, 10);
    for (let i = 0; i < 120; i++) {
      const k = d.toISOString().slice(0, 10);
      out.push({ ...(got.get(k) || {}), k });
      if (k >= end) break;
      d.setUTCDate(d.getUTCDate() + 1);
    }
    const max = Math.max(1, ...out.map((r) => r[field] || 0));
    const every = out.length > 60 ? 15 : out.length > 10 ? 5 : 1;
    box.classList.toggle("dense", out.length > 10);
    box.classList.toggle("xdense", out.length > 40);
    out.forEach((r, i) => {
      const v = r[field] || 0;
      const col = el("div", "stats-bar");
      col.title = `${fmtDay(r.k)}: ${tip(r)}`;
      const bar = el("span");
      bar.style.height = Math.round((v / max) * 100) + "%";
      const n = el("em", null, v && out.length <= 40 ? nf(v) : "");
      const lab = el("small", null, i % every && i !== out.length - 1 ? "" : fmtDay(r.k));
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
    chart("site-chart", j.daily, j.from, j.to, "visits", (r) => `${nf(r.visits)} visits, ${nf(r.views)} page views`);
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

  // ---------- Google Search ----------
  // Search Console gives countries as lowercase 3-letter codes; Intl wants 2-letter ones
  const A3 = { usa: "US", can: "CA", mex: "MX", gbr: "GB", irl: "IE", aus: "AU", nzl: "NZ", deu: "DE", fra: "FR", ita: "IT", esp: "ES", prt: "PT", nld: "NL", bel: "BE", che: "CH", aut: "AT", swe: "SE", nor: "NO", dnk: "DK", fin: "FI", isl: "IS", pol: "PL", cze: "CZ", hun: "HU", rou: "RO", bgr: "BG", grc: "GR", tur: "TR", ukr: "UA", rus: "RU", isr: "IL", are: "AE", sau: "SA", ind: "IN", pak: "PK", bgd: "BD", chn: "CN", hkg: "HK", twn: "TW", jpn: "JP", kor: "KR", sgp: "SG", mys: "MY", tha: "TH", vnm: "VN", phl: "PH", idn: "ID", bra: "BR", arg: "AR", chl: "CL", col: "CO", per: "PE", ven: "VE", pri: "PR", dom: "DO", jam: "JM", zaf: "ZA", nga: "NG", egy: "EG", ken: "KE", mar: "MA", hrv: "HR", srb: "RS", svk: "SK", svn: "SI", ltu: "LT", lva: "LV", est: "EE", lux: "LU", mlt: "MT", cyp: "CY" };
  const gscCountry = (c) => (!c || c === "zzz" ? "Unknown" : A3[c] ? countryName(A3[c]) : c.toUpperCase());
  const gscDevice = (d) => ({ DESKTOP: "Computer", MOBILE: "Phone", TABLET: "Tablet" })[d] || deviceName(String(d || "").toLowerCase());
  const gscPath = (u) => { try { const x = new URL(u); return x.pathname + (x.hash || ""); } catch (e) { return u; } };
  let gscDays = 28;

  function renderGsc(j) {
    const t = j.total || {};
    totals("gsc-totals", [
      [nf(t.clicks), "clicks to the site"],
      [nf(t.impressions), "times shown in Google"],
      [t.impressions ? ((t.clicks / t.impressions) * 100).toFixed(1) + "%" : "–", "of views clicked"],
      [t.impressions ? t.position.toFixed(1) : "–", "average spot in results"],
    ]);
    chart("gsc-chart", j.daily, j.from, j.to, "impressions", (r) => `shown ${nf(r.impressions)} times, ${nf(r.clicks)} clicks`);
    // searches and pages are sorted by times shown, since clicks are often 0 for a new site
    const rows = (src, name) => (src || []).map((r) => ({ label: name(r.k), path: r.k, n: r.impressions, c: r.clicks })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n || b.c - a.c);
    list("gsc-queries", rows(j.queries, (q) => q), "times shown");
    list("gsc-pages", rows((j.pages || []).map((r) => ({ ...r, k: gscPath(r.k) })), pageName), "times shown", true);
    list("gsc-countries", rows(j.countries, gscCountry), "times shown");
    list("gsc-devices", rows(j.devices, gscDevice), "times shown");
  }

  async function loadGsc(pw) {
    const err = $("gsc-error");
    err.hidden = true;
    $("gsc-out").classList.add("loading");
    let res, j;
    try {
      res = await get(`/gsc?days=${gscDays}`, pw);
      j = await res.json().catch(() => ({}));
    } catch (e) {
      res = null;
    }
    $("gsc-out").classList.remove("loading");
    if (res && res.status === 401) return "auth";
    if (!res || !res.ok) {
      err.textContent = "Couldn't load the Google numbers" + (j && j.error ? `: ${j.error}` : ". Try again in a minute.");
      err.hidden = false;
      return "error";
    }
    renderGsc(j);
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
    loadGsc(pw);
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
  function periods(groupId, pick, reload) {
    const btns = document.querySelectorAll(`#${groupId} button`);
    btns.forEach((b) => {
      b.addEventListener("click", async () => {
        pick(Number(b.dataset.days));
        btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        if ((await reload(saved())) === "auth") { forget(); showLogin("That password didn't work."); }
      });
    });
  }
  periods("site-period", (n) => { days = n || 7; }, loadSite);
  periods("gsc-period", (n) => { gscDays = n || 28; }, loadGsc);

  const pw = saved();
  if (pw) load(pw); else $("st-login").hidden = false;
})();
