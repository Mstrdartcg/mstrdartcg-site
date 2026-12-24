// Private shop stats (stats.html), behind the Worker's STATS_PASSWORD:
//  - Items: what shoppers do with each listed item (the Worker's /stats?d=items).
//  - Visitors: visits, page views, top pages, referrers, countries and devices
//    from Cloudflare Web Analytics (the Worker's /site endpoint).
//  - Google Search: clicks, times shown, searches and pages (web or images) from Google
//    Search Console (the Worker's /gsc), and which pages Google has listed (/gsc-index).
//  - Stock Drop photos: which photos of the current drop get opened, circled, asked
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

  let typed = ""; // the password that worked on this visit (also covers browsers that block storage)
  const saved = () => { if (typed) return typed; try { return localStorage.getItem(PW) || sessionStorage.getItem(PW) || ""; } catch (e) { return ""; } };
  const forget = () => { typed = ""; try { localStorage.removeItem(PW); sessionStorage.removeItem(PW); } catch (e) {} };
  const get = (path, pw) => fetch(statsUrl + path, { headers: { Authorization: "Bearer " + pw }, cache: "no-store" });

  let lockMsg = "";
  function showLogin(msg) {
    const err = $("st-error");
    err.textContent = msg || "";
    err.hidden = !msg;
    $("st-login").hidden = false;
    $("st-out").hidden = true;
  }

  // ---------- whole site ----------
  const items = new Map(((window.LISTINGS || {}).items || []).map((it) => [String(it.id), it.title]));
  const PAGES = { "/": "Home", "/index.html": "Home", "/items.html": "Individual Items", "/drop.html": "Stock Drop", "/archive/": "Media Archive", "/about.html": "About", "/faq.html": "FAQ", "/privacy.html": "Privacy notice", "/terms.html": "Terms of sale","/stats.html": "Stats (this page)", "/404.html": "Page not found" };
  function pageName(path) {
    if (PAGES[path] || PAGES[path + ".html"]) return PAGES[path] || PAGES[path + ".html"];
    const m = /^\/item\/([^/]+?)(?:\.html)?$/.exec(path || "");
    if (m) { let id = m[1]; try { id = decodeURIComponent(id); } catch (e) {} return items.has(id) ? items.get(id) : `Item ${id} (no longer listed)`; }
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
        name.href = location.origin + r.path;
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
    ]);
    chart("site-chart", j.daily, j.from, j.to, "visits", (r) => `${nf(r.visits)} visits, ${nf(r.views)} page views`);
    // single item pages are one row here: each item's own numbers are in the Items section
    const ITEM_PAGES = "Single item pages (all)";
    const pages = group(j.pages, (p) => (/^\/item\//.test(p || "") ? ITEM_PAGES : pageName(p)), "views");
    pages.forEach((r) => { if (r.label === ITEM_PAGES) r.path = ""; });
    list("site-pages", pages, "page views", true);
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
    if (res && res.status === 429) { lockMsg = (j && j.error) || "Too many wrong passwords. Try again later."; return "locked"; }
    if (!res || !res.ok) {
      err.textContent = "Couldn't load the site numbers" + (j && j.error ? `: ${j.error}` : ". Try again in a minute.");
      err.hidden = false;
      return res ? "ok" : "error";
    }
    renderSite(j);
    return "ok";
  }

  // ---------- Google Search ----------
  const gscPath = (u) => { try { const x = new URL(u); return x.pathname + (x.hash || ""); } catch (e) { return u; } };
  let gscDays = 28;
  let gscType = "web";

  function renderGsc(j) {
    const t = j.total || {};
    const where = gscType === "image" ? "Google Images" : "Google";
    totals("gsc-totals", [
      [nf(t.clicks), "clicks to the site"],
      [nf(t.impressions), "times shown in " + where],
      [t.impressions ? ((t.clicks / t.impressions) * 100).toFixed(1) + "%" : "–", "of views clicked"],
      [t.impressions && gscType === "web" ? t.position.toFixed(1) : "–", "average spot in results"],
    ]);
    chart("gsc-chart", j.daily, j.from, j.to, "impressions", (r) => `shown ${nf(r.impressions)} times, ${nf(r.clicks)} clicks`);
    // searches and pages are sorted by times shown, since clicks are often 0 for a new site
    const rows = (src, name) => (src || []).map((r) => ({ label: name(r.k), path: r.k, n: r.impressions, c: r.clicks })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n || b.c - a.c);
    list("gsc-queries", rows(j.queries, (q) => q), "times shown");
    list("gsc-pages", rows((j.pages || []).map((r) => ({ ...r, k: gscPath(r.k) })), pageName), "times shown", true);
  }

  async function loadGsc(pw) {
    const err = $("gsc-error");
    err.hidden = true;
    $("gsc-out").classList.add("loading");
    let res, j;
    try {
      res = await get(`/gsc?days=${gscDays}&type=${gscType}`, pw);
      j = await res.json().catch(() => ({}));
    } catch (e) {
      res = null;
    }
    $("gsc-out").classList.remove("loading");
    if (res && res.status === 401) return "auth";
    if (res && res.status === 429) { lockMsg = (j && j.error) || "Too many wrong passwords. Try again later."; return "locked"; }
    if (!res || !res.ok) {
      err.textContent = "Couldn't load the Google numbers" + (j && j.error ? `: ${j.error}` : ". Try again in a minute.");
      err.hidden = false;
      return "error";
    }
    renderGsc(j);
    return "ok";
  }

  // which pages Google has listed; the Worker checks up to 20 pages per call, so call
  // again (a few times) while some are still waiting for their first check
  const IDX_STATES = {
    "URL is unknown to Google": "Not found by Google yet",
    "Discovered - currently not indexed": "Found, not visited yet",
    "Crawled - currently not indexed": "Visited, not added yet",
  };
  function renderIndex(j) {
    const pages = j.pages || [];
    const listed = pages.filter((r) => r.verdict === "PASS").length;
    const waiting = (j.total || 0) - pages.length;
    $("idx-sum").textContent = `Google has listed ${nf(listed)} of ${nf(j.total)} pages.` + (waiting > 0 ? ` Still checking ${nf(waiting)} more…` : "");
    if (j.final && waiting > 0) $("idx-sum").textContent = `Google has listed ${nf(listed)} of ${nf(j.total - waiting)} pages checked so far. Google couldn't check ${nf(waiting)} right now; they'll be tried again next time you open this page.`;
    const ol = $("idx-rows");
    ol.replaceChildren();
    const out = pages.filter((r) => r.verdict !== "PASS");
    if (!out.length) { if (!waiting) ol.append(el("li", "stats-li-empty", "Every page is listed")); return; }
    out.slice(0, 15).forEach((r) => {
      const path = gscPath(r.url);
      const li = el("li");
      const a = el("a", "stats-li-name", pageName(path));
      a.href = location.origin + path;
      a.target = "_blank";
      a.rel = "noopener";
      a.title = pageName(path);
      const why = IDX_STATES[r.state] || r.state || "Not listed";
      li.append(a, el("span", "stats-li-n stats-li-why", why));
      li.title = `${pageName(path)}: ${r.state || "not listed"}` + (r.crawled ? `, last visited by Google ${new Date(r.crawled).toLocaleDateString()}` : "");
      ol.append(li);
    });
    if (out.length > 15) ol.append(el("li", "stats-li-empty", `and ${nf(out.length - 15)} more`));
  }
  async function loadIndex(pw) {
    const err = $("idx-error");
    err.hidden = true;
    for (let i = 0; i < 6; i++) {
      let res, j;
      try {
        res = await get("/gsc-index", pw);
        j = await res.json().catch(() => ({}));
      } catch (e) {
        res = null;
      }
      if (!res || !res.ok) {
        $("idx-sum").textContent = "";
        err.textContent = "Couldn't check which pages Google has listed" + (j && j.error ? `: ${j.error}` : ". Try again in a minute.");
        err.hidden = false;
        return;
      }
      j.final = !j.pending || i === 5;
      renderIndex(j);
      if (!j.pending) return;
    }
  }

  // ---------- items ----------
  const IKINDS = ["view", "fav", "cart", "order", "ask", "ebay"];
  const WEIGHT = { order: 5, ask: 4, cart: 3, fav: 2, ebay: 1, view: 0.1 };
  const listed = ((window.LISTINGS || {}).items || []);
  let itemData = null;
  let itemsAll = false;

  async function loadItems(pw) {
    $("it-meta").textContent = `${listed.length} items listed now`;
    $("it-error").hidden = true;
    let j;
    try {
      const res = await get("/stats?d=items", pw);
      if (!res.ok) throw new Error(res.status);
      j = await res.json();
    } catch (e) {
      $("it-error").textContent = "Couldn't load the item counts. Try Refresh.";
      $("it-error").hidden = false;
      return;
    }
    const by = new Map();
    for (const r of j.rows || []) {
      const o = by.get(r.photo_id) || {};
      o[r.kind] = r.n;
      by.set(r.photo_id, o);
    }
    itemData = listed.map((it, i) => {
      const c = by.get(String(it.id)) || {};
      const r = { it, i, ...Object.fromEntries(IKINDS.map((k) => [k, c[k] || 0])) };
      r.score = IKINDS.reduce((a, k) => a + r[k] * WEIGHT[k], 0);
      return r;
    });
    renderItems();
  }

  function renderItems() {
    if (!itemData) return;
    const tot = Object.fromEntries(IKINDS.map((k) => [k, itemData.reduce((a, r) => a + r[k], 0)]));
    totals("it-totals", [
      [nf(tot.order), "ordered"], [nf(tot.ask), "asked about"], [nf(tot.cart), "added to cart"],
      [nf(tot.fav), "favorited"], [nf(tot.view), "item views"], [nf(tot.ebay), "opened on eBay"],
    ]);
    const sort = $("it-sort").value;
    const rows = [...itemData].sort((a, b) => (b[sort] - a[sort]) || (b.score - a.score) || a.i - b.i);
    const show = itemsAll ? rows : rows.slice(0, 15);
    const tbody = $("it-rows");
    tbody.replaceChildren();
    show.forEach((r, n) => {
      const tr = el("tr");
      const td = el("td");
      const a = el("a");
      a.href = `item/${encodeURIComponent(r.it.id)}.html`;
      a.target = "_blank";
      a.rel = "noopener";
      a.title = r.it.title;
      const im = el("img");
      im.src = r.it.image || "";
      im.alt = "";
      im.loading = "lazy";
      a.append(im, el("span", null, r.it.title));
      td.append(a);
      tr.append(el("td", null, String(n + 1)), td);
      ["view", "fav", "cart", "order", "ask", "ebay"].forEach((k) => tr.append(el("td", k === sort && r[k] ? "hot" : null, r[k] ? nf(r[k]) : "–")));
      tbody.append(tr);
    });
    const more = $("it-more");
    more.hidden = rows.length <= 15;
    more.textContent = itemsAll ? "Show top 15" : `Show all ${rows.length} items`;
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

  // ---------- away notice (the Worker's /away) ----------
  const longDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }); };
  const localYmd = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  function showAwayStatus(a) {
    const st = $("away-status");
    if (!a) { st.textContent = "Off: no away notice is set."; return; }
    $("away-from").value = a.from;
    $("away-back").value = a.back;
    const today = localYmd();
    const when = today >= a.back ? "Ended (no longer shown)" : today >= a.from ? "Showing now" : "Scheduled";
    st.textContent = `${when}: away from ${longDate(a.from)}, back on ${longDate(a.back)}.`;
  }
  function awayError(msg) { $("away-error").textContent = msg || ""; $("away-error").hidden = !msg; }
  async function loadAway() {
    try {
      const r = await fetch(statsUrl + "/away", { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      if (!j) throw new Error();
      showAwayStatus(j.away);
      awayError("");
      if ("notice" in j) { showNoticeStatus(j.notice); noticeError(""); }
      else { $("notice-status").textContent = ""; noticeError("The stats Worker needs updating before messages can be saved."); }
    } catch (e) {
      $("away-status").textContent = ""; awayError("Couldn't read the away notice. The stats Worker may need updating.");
      $("notice-status").textContent = ""; noticeError("Couldn't read the home page message.");
    }
  }

  // ---------- custom home page message (also the Worker's /away, kind "notice") ----------
  function noticeError(msg) { $("notice-error").textContent = msg || ""; $("notice-error").hidden = !msg; }
  const noticeCount = () => { $("notice-count").textContent = `${$("notice-text-in").value.length} / 200`; };
  function showNoticeStatus(n) {
    const st = $("notice-status");
    if (!n) { st.textContent = "Off: no message is set."; return; }
    $("notice-text-in").value = n.text;
    $("notice-from").value = n.from || "";
    $("notice-until").value = n.until || "";
    noticeCount();
    const today = localYmd();
    const when = n.until && today > n.until ? "Ended (no longer shown)" : n.from && today < n.from ? "Scheduled" : "Showing now";
    const range = n.from && n.until ? `, ${longDate(n.from)} through ${longDate(n.until)}` : n.from ? `, from ${longDate(n.from)} until you turn it off` : n.until ? `, through ${longDate(n.until)}` : ", until you turn it off";
    st.textContent = `${when}${range}.`;
  }
  async function saveNotice(body) {
    noticeError("");
    try {
      const r = await fetch(statsUrl + "/away", { method: "POST", headers: { Authorization: "Bearer " + saved(), "Content-Type": "application/json" }, body: JSON.stringify({ kind: "notice", ...body }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { forget(); showLogin("That password didn't work."); return; }
      if (r.status === 429) { showLogin(j.error || "Too many wrong passwords. Try again later."); return; }
      if (!r.ok) { noticeError(j.error || "Couldn't save. Try again in a minute."); return; }
      showNoticeStatus(j.notice);
      if (!j.notice) { $("notice-text-in").value = ""; $("notice-from").value = ""; $("notice-until").value = ""; noticeCount(); }
    } catch (e) { noticeError("Couldn't reach the stats Worker. Try again in a minute."); }
  }
  $("notice-text-in").addEventListener("input", noticeCount);
  $("notice-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("notice-text-in").value.trim(), from = $("notice-from").value, until = $("notice-until").value;
    if (!text) { noticeError("Type a message first."); return; }
    if (from && until && until < from) { noticeError("The \"show through\" date can't be before the start date."); return; }
    saveNotice({ text, from, until });
  });
  $("notice-clear").addEventListener("click", () => saveNotice({ clear: true }));
  async function saveAway(body) {
    awayError("");
    try {
      const r = await fetch(statsUrl + "/away", { method: "POST", headers: { Authorization: "Bearer " + saved(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { forget(); showLogin("That password didn't work."); return; }
      if (r.status === 429) { showLogin(j.error || "Too many wrong passwords. Try again later."); return; }
      if (!r.ok) { awayError(j.error || "Couldn't save. Try again in a minute."); return; }
      showAwayStatus(j.away);
      if (!j.away) { $("away-from").value = ""; $("away-back").value = ""; }
    } catch (e) { awayError("Couldn't reach the stats Worker. Try again in a minute."); }
  }
  $("away-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const from = $("away-from").value, back = $("away-back").value;
    if (back <= from) { awayError("The return date has to be after the start date."); return; }
    saveAway({ from, back });
  });
  $("away-clear").addEventListener("click", () => saveAway({ clear: true }));

  // ---------- login and controls ----------
  async function load(pw) {
    if (!pw) { showLogin(""); return false; }
    const s = await loadSite(pw);
    if (s === "auth") { forget(); showLogin("That password didn't work."); return false; }
    if (s === "locked") { showLogin(lockMsg); return false; }
    if (s === "error") { showLogin("Couldn't reach the stats counter. Try again in a minute."); return false; }
    typed = pw;
    $("st-login").hidden = true;
    $("st-out").hidden = false;
    loadAway();
    loadGsc(pw);
    loadIndex(pw);
    loadItems(pw);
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
  $("it-sort").addEventListener("change", renderItems);
  $("it-more").addEventListener("click", () => { itemsAll = !itemsAll; renderItems(); });
  $("st-refresh").addEventListener("click", () => load(saved()));
  $("st-logout").addEventListener("click", () => { forget(); showLogin(""); });
  function periods(groupId, pick, reload) {
    const btns = document.querySelectorAll(`#${groupId} button`);
    btns.forEach((b) => {
      b.addEventListener("click", async () => {
        pick(b.dataset.type || Number(b.dataset.days));
        btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        const rs = await reload(saved());
        if (rs === "auth") { forget(); showLogin("That password didn't work."); }
        else if (rs === "locked") showLogin(lockMsg);
      });
    });
  }
  periods("site-period", (n) => { days = n || 7; }, loadSite);
  periods("gsc-period", (n) => { gscDays = n || 28; }, loadGsc);
  periods("gsc-type", (t) => { gscType = t === "image" ? "image" : "web"; }, loadGsc);

  const pw = saved();
  if (pw) load(pw); else $("st-login").hidden = false;
})();
