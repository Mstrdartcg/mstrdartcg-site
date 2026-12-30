// Latest Stock Drop page: group photos from the newest Google Drive album
// (drop-feed.js, refreshed on GitHub). Visitors tap items to circle them,
// then send the circled photos on Instagram or through the site.
(function () {
  const cfg = window.SITE_CONFIG || {};
  const D = window.DROP && Array.isArray(window.DROP.photos) && window.DROP.photos.length ? window.DROP : null;
  const photos = D ? D.photos : [];
  const $ = (id) => document.getElementById(id);
  const dmUrl = `https://ig.me/m/${cfg.instagramHandle || "mstrdartcg"}`;
  const SVG = "http://www.w3.org/2000/svg";
  const touchScreen = matchMedia("(pointer: coarse)").matches;

  // ---------- small helpers ----------
  let toastTimer;
  function toast(text) {
    const t = $("toast");
    t.textContent = text;
    t.hidden = false;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove("show");
      setTimeout(() => { if (!t.classList.contains("show")) t.hidden = true; }, 250);
    }, 2600);
  }
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  // ---------- popup addresses + the Back button (same idea as the shop) ----------
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function navOpen(hash) {
    if (location.hash === hash) return;
    if (history.state && history.state.popup) history.replaceState({ popup: true }, "", hash);
    else history.pushState({ popup: true }, "", hash);
  }
  function navClose(prefix) {
    if (!location.hash.startsWith(prefix)) return;
    if (history.state && history.state.popup) history.back();
    else history.replaceState(null, "", location.pathname + location.search);
  }

  // ---------- no drop right now ----------
  $("drop-empty-ig").href = `https://www.instagram.com/${cfg.instagramHandle || "mstrdartcg"}/`;
  if (!D) {
    $("drop-empty").hidden = false;
    return;
  }

  // =====================================================================
  //  CIRCLES (saved in the visitor's browser, per drop)
  //  rings[photoId] = [{ x, y, r }]  x, y = centre as a share of the photo's
  //  width / height (0–1); r = radius as a share of the photo's width.
  // =====================================================================
  const KEY = "mstrdartcg-drop-asks";
  let state = { drop: D.id, rings: {}, note: "" };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.drop === D.id) state = { drop: D.id, rings: saved.rings || {}, note: saved.note || "" };
  } catch (e) {}
  // ---------- anonymous photo stats (which photos get opened / circled / asked about) ----------
  // Counts only: no cookies, no names, nothing that identifies the visitor.
  // Sent to the shop's own Cloudflare counter (config.js statsUrl), live site only.
  const statsUrl = String(cfg.statsUrl || "").replace(/\/+$/, "");
  const statsOn = !!statsUrl && (/mstrdartcg\.com$/.test(location.hostname) || cfg.statsTest === true);
  const sentOnce = new Set();
  function track(kind, p, once) {
    if (!statsOn || !p || !p.id) return;
    const k = kind + ":" + p.id;
    if (once && sentOnce.has(k)) return;
    sentOnce.add(k);
    const body = JSON.stringify({ d: D.id, p: p.id, k: kind });
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon(statsUrl + "/e", new Blob([body], { type: "text/plain" }))))
        fetch(statsUrl + "/e", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
    } catch (e) {}
  }

  // the homepage "new drop" banner + menu dot stop once the drop has been seen
  try { localStorage.setItem("mstrdartcg-drop-seen", D.id); } catch (e) {}

  const ids = new Set(photos.map((p) => p.id));
  for (const k of Object.keys(state.rings)) if (!ids.has(k) || !state.rings[k].length) delete state.rings[k];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // circled photos in drop order, with every circle numbered 1, 2, 3… across the whole drop
  function circled() {
    let n = 0;
    const out = [];
    photos.forEach((p, i) => {
      const list = state.rings[p.id];
      if (list && list.length) out.push({ p, i, rings: list.map((r) => ({ ...r, n: ++n })) });
    });
    return out;
  }
  const totalRings = () => circled().reduce((a, c) => a + c.rings.length, 0);
  const numbersOf = (c) => c.rings.map((r) => "#" + r.n).join(", ");

  // draw numbered circles into an <svg> laid over a photo
  function drawRingsInto(svg, list, W, H) {
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", "none");
    for (const r of list) {
      const cx = r.x * W, cy = r.y * H, rad = r.r * W;
      const g = document.createElementNS(SVG, "g");
      const back = document.createElementNS(SVG, "circle");
      back.setAttribute("class", "ring-back");
      const ring = document.createElementNS(SVG, "circle");
      ring.setAttribute("class", "ring");
      for (const c of [back, ring]) { c.setAttribute("cx", cx); c.setAttribute("cy", cy); c.setAttribute("r", rad); }
      // number tag on the circle's upper-right edge
      const br = Math.max(rad * 0.34, W * 0.012);
      const bx = cx + rad * 0.71, by = cy - rad * 0.71;
      const tag = document.createElementNS(SVG, "circle");
      tag.setAttribute("class", "ring-tag");
      tag.setAttribute("cx", bx); tag.setAttribute("cy", by); tag.setAttribute("r", br);
      const num = document.createElementNS(SVG, "text");
      num.setAttribute("class", "ring-num");
      num.setAttribute("x", bx); num.setAttribute("y", by);
      num.setAttribute("font-size", br * 1.25);
      num.textContent = r.n;
      g.append(back, ring, tag, num);
      svg.append(g);
    }
  }
  // ring numbers for one photo (from the drop-wide numbering)
  function numberedFor(p) {
    const c = circled().find((x) => x.p.id === p.id);
    return c ? c.rings : [];
  }

  // =====================================================================
  //  PAGE: title, how-to, photo grid
  // =====================================================================
  // the album's name already holds the date the photos are from, so no upload date here
  $("drop-meta").textContent = [D.title, plural(photos.length, "photo")].filter(Boolean).join(" · ");
  $("drop-how").hidden = false;
  if (D.albumUrl) {
    $("drop-album-link").href = D.albumUrl;
    $("drop-album").hidden = false;
  }

  const grid = $("drop-grid");
  photos.forEach((p, i) => {
    const b = el("button", "drop-tile");
    b.type = "button";
    b.setAttribute("aria-label", `Open photo ${i + 1} of ${photos.length}`);
    const ph = el("div", "drop-ph ph-fill");
    const img = el("img");
    // the blurred fill behind the photo uses the same file, set only once the photo has
    // loaded: a CSS background would otherwise download all thumbnails at once
    img.addEventListener("load", () => ph.style.setProperty("--ph", `url("${String(img.currentSrc || img.src).replace(/["\\\n]/g, encodeURIComponent)}")`), { once: true });
    // loading has to be set before the address, or every photo downloads straight away
    img.loading = i < 6 ? "eager" : "lazy";
    img.src = p.thumb || p.src;
    img.alt = `${D.title || "Stock drop"}, photo ${i + 1}`;
    img.decoding = "async";
    ph.append(img);
    const label = el("span", "drop-num", `Photo ${i + 1}`);
    const badge = el("span", "drop-badge");
    badge.dataset.id = p.id;
    b.append(ph, label, badge);
    b.addEventListener("click", () => openViewer(i));
    grid.append(b);
  });

  // ---------- search: Pokémon seen in each photo (drop-tags.js) ----------
  const TAGS = window.DROP_TAGS || {};
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const tagText = photos.map((p) => " " + norm((TAGS[p.id] || []).join(" ")) + " ");
  const has = (text, w) => text.includes(" " + w) || (w.length > 2 && text.includes(w));
  let searchWords = []; // the current search, used to highlight matches in the viewer
  let hits = null; // photo indexes matching the current search (null = no search); the viewer steps through these
  if (tagText.some((t) => t.trim())) {
    const q = $("drop-q"), count = $("drop-count"), tiles = [...grid.children];
    function runSearch() {
      const words = norm(q.value).split(" ").filter(Boolean);
      searchWords = words;
      let n = 0;
      hits = words.length ? [] : null;
      tiles.forEach((t, i) => {
        const hit = !words.length || words.every((w) => has(tagText[i], w));
        t.hidden = !hit;
        if (hit) { n++; if (hits) hits.push(i); }
      });
      count.hidden = !words.length;
      count.textContent = n
        ? `${plural(n, "photo")} with “${q.value.trim()}”`
        : `No photos with “${q.value.trim()}” in this drop. Try another name, or message me to ask.`;
      const u = new URL(location.href);
      if (words.length) u.searchParams.set("q", q.value.trim()); else u.searchParams.delete("q");
      history.replaceState(history.state, "", u);
    }
    q.addEventListener("input", runSearch);
    q.value = new URLSearchParams(location.search).get("q") || "";
    if (q.value) runSearch();
    $("drop-search").hidden = false;
  }

  function refreshBadges() {
    const byId = new Map(circled().map((c) => [c.p.id, c]));
    grid.querySelectorAll(".drop-badge").forEach((bd) => {
      const c = byId.get(bd.dataset.id);
      bd.textContent = c ? `◯ ${numbersOf(c)}` : "";
      bd.hidden = !c;
      bd.parentElement.classList.toggle("has-rings", !!c);
    });
    const n = totalRings(), m = circled().length;
    $("ask-bar").hidden = n === 0;
    $("ask-bar-text").textContent = `${plural(n, "item")} circled on ${plural(m, "photo")}`;
    $("dv-ask").replaceChildren(n ? `Ask about ${plural(n, "item")}` : "Ask about these", Object.assign(document.createElement("span"), { className: "arr arr-r" }));
    $("dv-ask").disabled = n === 0;
    document.body.classList.toggle("has-ask-bar", n > 0);
  }

  // =====================================================================
  //  PHOTO VIEWER: pinch / scroll to zoom, drag to move, tap to circle
  // =====================================================================
  const dv = $("dv");
  const stage = $("dv-stage");
  const frame = $("dv-frame");
  const img = $("dv-img");
  const ringsSvg = $("dv-rings");
  const BASE_R = touchScreen ? 30 : 26; // new circle's radius on screen (px)
  let cur = 0;
  let sizeMul = 1;
  let s = 1, tx = 0, ty = 0;
  // the photo's on-screen size at zoom 1, and the zoom/offset currently built into the
  // frame's real size and position (see applyZoom)
  let baseW = 1, baseH = 1, laidS = 1, laidX = 0, laidY = 0;
  // how far in you can zoom: until the photo shows about 3 screen pixels per photo
  // pixel (like Google Drive's viewer), at least 6x, at most 24x
  function maxScale() {
    const p = photos[cur] || {};
    const orig = Math.max(p.w || 0, p.h || 0) || 4000;
    return Math.max(6, Math.min(24, (3 * orig) / (Math.max(baseW, baseH) * (window.devicePixelRatio || 1))));
  }

  // size the photo + circle layer to fit the screen
  function fitFrame() {
    const W = img.naturalWidth || photos[cur].w || 4, H = img.naturalHeight || photos[cur].h || 3;
    const cs = getComputedStyle(stage);
    const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const k = Math.min(aw / W, ah / H);
    baseW = Math.max(1, Math.floor(W * k));
    baseH = Math.max(1, Math.floor(H * k));
    laidS = 0; // size it again on the next applyZoom
  }
  function clampMove() {
    const bx = Math.max(0, (baseW * s - stage.clientWidth) / 2 + 40);
    const by = Math.max(0, (baseH * s - stage.clientHeight) / 2 + 80);
    if (s <= 1.01) { tx = ty = 0; return; }
    tx = Math.max(-bx, Math.min(bx, tx));
    ty = Math.max(-by, Math.min(by, ty));
  }
  // Two ways to show the zoom:
  //  - while two fingers pinch (or the mouse wheel turns): a quick stretch (CSS scale)
  //  - the rest of the time: the frame really is that big, so the browser draws the
  //    photo from its full pixels and it stays sharp, the way Google Drive does it.
  function applyZoom() {
    clampMove();
    const zoomed = s > 1.01;
    if (zoomed) loadSharp();
    stage.classList.toggle("zoomed", zoomed);
    if (stage.classList.contains("pinching") && laidS > 0) {
      frame.style.transform = `translate(${tx - laidX}px, ${ty - laidY}px) scale(${s / laidS})`;
    } else {
      laidS = s; laidX = tx; laidY = ty;
      frame.style.width = baseW * s + "px";
      frame.style.height = baseH * s + "px";
      frame.style.left = tx + "px";
      frame.style.top = ty + "px";
      frame.style.transform = "";
    }
    const mine = (state.rings[photos[cur].id] || []).length;
    $("dv-tip").textContent = mine
      ? (touchScreen ? "Tap a circle again to remove it · pinch to zoom" : "Click a circle again to remove it · scroll to zoom")
      : (touchScreen ? "Tap an item to circle it · pinch to zoom in on small items" : "Click an item to circle it · scroll to zoom · drag to move");
    $("dv-undo").disabled = mine === 0;
  }
  function frameCentre() {
    // the middle of the stage area (where the frame is centred before moving it)
    const r = stage.getBoundingClientRect();
    const cs = getComputedStyle(stage);
    return [
      r.left + parseFloat(cs.paddingLeft) + (stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / 2,
      r.top + parseFloat(cs.paddingTop) + (stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / 2,
    ];
  }
  function zoomAt(to, fx, fy) {
    to = Math.max(1, Math.min(maxScale(), to));
    const [cx, cy] = frameCentre();
    const k = to / s;
    tx = (fx - cx) - k * (fx - cx - tx);
    ty = (fy - cy) - k * (fy - cy - ty);
    s = to;
    if (s <= 1.01) { s = 1; tx = ty = 0; }
    applyZoom();
  }
  // Sharper copies straight from Google Drive (the album is shared publicly), so
  // zooming in stays clear. Fetched only when the zoom needs more pixels than the
  // site's own 2000px copy has, in two steps: a 3000px copy first (quick), then the
  // full-size original (~10 MB, like Google Drive shows) only when zoomed in further.
  // Moving to another photo or closing the viewer stops these downloads.
  const STEP_PX = 3000;
  const origPx = (p) => Math.round(Math.min(8000, Math.max(p.w || 0, p.h || 0) || 8000));
  let sharp = null;
  function stopSharp() {
    if (!sharp) return;
    sharp.im.onload = sharp.im.onerror = null;
    sharp.im.src = "";
    sharp = null;
  }
  function loadSharp() {
    const p = photos[cur];
    if (!p || !p.id) return;
    const need = Math.max(baseW, baseH) * (window.devicePixelRatio || 1) * s;
    const have = Math.max(img.naturalWidth || 0, img.naturalHeight || 0);
    if (have >= need * 0.9) return;
    const target = Math.min(need <= STEP_PX * 1.1 ? STEP_PX : 8000, origPx(p));
    if (target <= have || (sharp && sharp.id === p.id && sharp.px >= target)) return;
    stopSharp();
    const im = new Image();
    sharp = { id: p.id, px: target, im };
    im.onload = () => {
      if (sharp && sharp.im === im && photos[cur].id === p.id && im.naturalWidth > (img.naturalWidth || 0)) img.src = im.src;
    };
    im.src = `https://lh3.googleusercontent.com/d/${encodeURIComponent(p.id)}=s${target}`;
  }
  function drawCurrent() {
    const p = photos[cur];
    const W = img.naturalWidth || p.w || 1000, H = img.naturalHeight || p.h || 750;
    drawRingsInto(ringsSvg, numberedFor(p), W, H);
    drawSpots(p, W, H);
  }

  // ---------- highlight the searched Pokémon (positions from drop-spots.js) ----------
  const SPOTS = window.DROP_SPOTS || {};
  let spotLit = false; // did the open photo get an outline for the search? (if not, the counter says so)
  function drawSpots(p, W, H) {
    const spots = SPOTS[p.id];
    spotLit = false;
    if (!spots || !searchWords.length) return;
    const g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "spots");
    const u = Math.min(W, H);
    // soft yellow glow around the outline
    const defs = document.createElementNS(SVG, "defs");
    const f = document.createElementNS(SVG, "filter");
    f.setAttribute("id", "spot-glow");
    f.setAttribute("x", "-20%"); f.setAttribute("y", "-20%");
    f.setAttribute("width", "140%"); f.setAttribute("height", "140%");
    const blur = document.createElementNS(SVG, "feGaussianBlur");
    blur.setAttribute("stdDeviation", u * 0.009);
    blur.setAttribute("result", "b");
    const merge = document.createElementNS(SVG, "feMerge");
    for (const src of ["b", "b", "SourceGraphic"]) {
      const n = document.createElementNS(SVG, "feMergeNode");
      n.setAttribute("in", src);
      merge.append(n);
    }
    f.append(blur, merge);
    defs.append(f);
    g.append(defs);
    const mk = (tag, attrs) => {
      const el = document.createElementNS(SVG, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      return el;
    };
    // A name is highlighted when a search word is one of its words (or the name with spaces removed, so "hooh" finds Ho-Oh).
    // A partly typed word ("pika") also counts, unless another Pokémon in this photo matches that word exactly ("mew" won't light up Mewtwo).
    const names = Object.keys(spots).map((name) => {
      const tokens = norm(name).split(" ");
      return { name, tokens, compact: tokens.join("") };
    });
    const exact = (n, w) => n.tokens.includes(w) || n.compact === w;
    const starts = (n, w) => n.tokens.some((t) => t.startsWith(w)) || n.compact.startsWith(w);
    // If one name covers every search word ("mega rayquaza"), light only those; otherwise go word by word.
    const all = names.filter((n) => searchWords.every((w) => exact(n, w) || starts(n, w)));
    const lit = new Set(searchWords.length > 1 ? all.map((n) => n.name) : []);
    if (!lit.size) {
      for (const w of searchWords) {
        const ex = names.filter((n) => exact(n, w));
        for (const n of ex.length ? ex : names.filter((n) => starts(n, w))) lit.add(n.name);
      }
    }
    spotLit = lit.size > 0;
    for (const [name, boxes] of Object.entries(spots)) {
      if (!lit.has(name)) continue;
      for (const [x, y, w, h] of boxes) {
        const pad = u * 0.012;
        const bx = Math.max(0, x * W - pad), by = Math.max(0, y * H - pad);
        const bw = Math.min(W - bx, w * W + 2 * pad), bh = Math.min(H - by, h * H + 2 * pad);
        const box = { x: bx, y: by, width: bw, height: bh, rx: u * 0.045 };
        g.append(mk("rect", { ...box, class: "spot-back" }), mk("rect", { ...box, class: "spot", filter: "url(#spot-glow)" }));
        // name tag centred above the outline, pointing down at it (inside the top edge if there is no room above)
        const fs = u * 0.032;
        const label = name.replace(/\b\w/g, (c) => c.toUpperCase());
        const lw = fs * 0.66 * label.length + fs * 1.4, lh = fs * 1.8, tip = fs * 0.55;
        const cx = bx + bw / 2;
        const lx = Math.min(Math.max(0, cx - lw / 2), W - lw);
        const above = by - lh - tip >= 0;
        const ly = above ? by - lh - tip : by + tip;
        const tipY = above ? by : by + tip * 0.2;
        const baseY = above ? ly + lh : ly;
        const px = Math.min(Math.max(lx + tip * 2, cx), lx + lw - tip * 2);
        g.append(
          mk("path", { class: "spot-tip", d: `M ${px - tip} ${baseY} L ${px + tip} ${baseY} L ${px} ${above ? tipY : ly - tip + tip * 0.2} Z` }),
          mk("rect", { class: "spot-pill", x: lx, y: ly, width: lw, height: lh, rx: lh * 0.22 }),
          Object.assign(mk("text", { class: "spot-name", x: lx + lw / 2, y: ly + lh / 2, "font-size": fs }), { textContent: label })
        );
      }
    }
    ringsSvg.prepend(g);
  }

  // The photos the viewer moves through: the search results when a search is on
  // and the open photo is one of them, otherwise the whole album (e.g. a shared link).
  const allIdx = photos.map((_, i) => i);
  function navSet() { return hits && hits.includes(cur) ? hits : allIdx; }
  function searchLabel() { const q = $("drop-q"); return q ? q.value.trim() : ""; }
  function step(d) {
    const set = navSet(), k = set.indexOf(cur) + d;
    if (k >= 0 && k < set.length) showPhoto(set[k]);
  }

  function showPhoto(i) {
    cur = Math.max(0, Math.min(photos.length - 1, i));
    const p = photos[cur];
    s = 1; tx = ty = 0;
    stopSharp();
    // show the small grid copy (already downloaded) at once, then the sharper one over it
    frame.style.backgroundImage = p.thumb ? `url("${String(p.thumb).replace(/["\\\n]/g, encodeURIComponent)}")` : "";
    img.style.visibility = "hidden";
    img.removeAttribute("src");
    img.alt = `${D.title || "Stock drop"}, photo ${cur + 1}`;
    fitFrame();
    drawCurrent();
    img.src = p.src;
    track("open", p, true);
    const set = navSet(), k = set.indexOf(cur);
    $("dv-count").textContent = set.length < photos.length
      ? `${k + 1} of ${set.length} with “${searchLabel()}” · Photo ${cur + 1}${spotLit ? "" : " · not outlined, look closely"}`
      : `Photo ${cur + 1} of ${photos.length}`;
    $("dv-prev").disabled = k === 0;
    $("dv-next").disabled = k === set.length - 1;
    $("dv-prev").hidden = $("dv-next").hidden = set.length < 2;
    applyZoom();
    if (dv.open) history.replaceState({ popup: true }, "", "#photo-" + (cur + 1));
  }
  let preloadedFor = -1;
  img.addEventListener("load", () => {
    img.style.visibility = "";
    fitFrame(); drawCurrent(); applyZoom();
    // once this photo is showing, fetch the next two and the previous one so moving on is quick
    if (preloadedFor !== cur) {
      preloadedFor = cur;
      const set = navSet(), k = set.indexOf(cur);
      [k + 1, k - 1, k + 2].forEach((j) => { const p = photos[set[j]]; if (p) new Image().src = p.src; });
    }
  });

  // If the phone's own page zoom is on (e.g. from a double-tap before this
  // fix), snap the page back to normal size: briefly capping the zoom resets it.
  function resetPageZoom() {
    const vv = window.visualViewport;
    const meta = document.querySelector('meta[name="viewport"]');
    if (!vv || !meta || vv.scale <= 1.01) return;
    const orig = meta.getAttribute("content");
    meta.setAttribute("content", orig + ", maximum-scale=1");
    setTimeout(() => meta.setAttribute("content", orig), 400);
  }

  function openViewer(i) {
    resetPageZoom();
    navOpen("#photo-" + (Math.max(0, Math.min(photos.length - 1, i)) + 1));
    showPhoto(i);
    if (!dv.open) dv.showModal();
    if (ask.open) ask.close(); // "Edit circles" from the ask list
    fitFrame();
    applyZoom();
  }
  dv.addEventListener("close", () => { stopSharp(); navClose("#photo-"); resetPageZoom(); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", () => { if (dv.open) resetPageZoom(); });
  $("dv-close").addEventListener("click", () => dv.close());

  // ---------- share a link to this photo ----------
  // ?d= remembers which drop the link was for, so an old link doesn't open a
  // different photo once the next drop replaces this one.
  let shareTimer;
  function shareLabel(text) {
    $("dv-share-text").textContent = text;
    clearTimeout(shareTimer);
    shareTimer = setTimeout(() => ($("dv-share-text").textContent = "Share"), 2200);
  }
  $("dv-share").addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}?d=${encodeURIComponent(D.id.slice(0, 10))}#photo-${cur + 1}`;
    const title = `MSTRDARTCG stock drop${D.title ? " · " + D.title : ""} · photo ${cur + 1}`;
    track("share", photos[cur]);
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); shareLabel("Link copied ✓"); }
    catch (e) { window.prompt("Copy this link:", url); }
  });
  $("dv-prev").addEventListener("click", () => step(-1));
  $("dv-next").addEventListener("click", () => step(1));
  $("dv-zin").addEventListener("click", () => { const [cx, cy] = frameCentre(); zoomAt(s * 1.6, cx + tx, cy + ty); });
  $("dv-zout").addEventListener("click", () => { const [cx, cy] = frameCentre(); zoomAt(s / 1.6, cx + tx, cy + ty); });
  dv.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  window.addEventListener("resize", () => { if (dv.open) { fitFrame(); applyZoom(); } });

  // circle size buttons
  document.querySelectorAll(".dv-size button").forEach((b) => {
    b.addEventListener("click", () => {
      sizeMul = Number(b.dataset.size) || 1;
      document.querySelectorAll(".dv-size button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    });
  });

  // a tap that just misses the round Previous / Next button means that button, not a circle
  function arrowAt(x, y) {
    for (const [id, d] of [["dv-prev", -1], ["dv-next", 1]]) {
      const b = $(id), r = b.getBoundingClientRect();
      if (r.width && !b.disabled && Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) <= r.width / 2 + 22) return d;
    }
    return 0;
  }

  // a tap on the photo: remove the circle there, or add a new one
  function tapAt(x, y) {
    const r = frame.getBoundingClientRect();
    const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
    const p = photos[cur];
    const W = r.width, H = r.height;
    const list = state.rings[p.id] || (state.rings[p.id] = []);
    let hit = -1;
    for (let k = list.length - 1; k >= 0; k--) {
      const g = list[k];
      if (Math.hypot((fx - g.x) * W, (fy - g.y) * H) <= g.r * W * 1.05) { hit = k; break; }
    }
    if (hit >= 0) list.splice(hit, 1);
    else {
      const rr = Math.min(0.35, Math.max(0.006, (BASE_R * sizeMul) / W));
      list.push({ x: +fx.toFixed(4), y: +fy.toFixed(4), r: +rr.toFixed(4) });
      if (navigator.vibrate && touchScreen) navigator.vibrate(8);
      track("circle", p);
    }
    if (!list.length) delete state.rings[p.id];
    save();
    drawCurrent();
    applyZoom();
    refreshBadges();
  }
  $("dv-undo").addEventListener("click", () => {
    const list = state.rings[photos[cur].id];
    if (!list || !list.length) return;
    list.pop();
    if (!list.length) delete state.rings[photos[cur].id];
    save(); drawCurrent(); applyZoom(); refreshBadges();
  });

  // ---- gestures: pinch (2 fingers), drag (1 finger / mouse), tap, swipe, wheel ----
  const pts = new Map();
  let gesture = null;
  const mid = () => { const [a, b] = [...pts.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  function startGesture() {
    if (pts.size >= 2) {
      const [mx, my] = mid();
      gesture = { pinch: true, d: dist(), s, tx, ty, mx, my, moved: true, pinched: true };
    } else {
      const p = [...pts.values()][0];
      gesture = { pinch: false, x: p.x, y: p.y, tx, ty, moved: false, pinched: gesture ? gesture.pinched : false };
    }
  }
  stage.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) gesture = null;
    startGesture();
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !gesture) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.pinch && pts.size >= 2) {
      stage.classList.add("dragging", "pinching");
      const to = Math.max(1, Math.min(maxScale(), gesture.s * dist() / gesture.d));
      const [mx, my] = mid();
      const [cx, cy] = frameCentre();
      const k = to / gesture.s;
      tx = (mx - cx) - k * (gesture.mx - cx - gesture.tx);
      ty = (my - cy) - k * (gesture.my - cy - gesture.ty);
      s = to;
      applyZoom();
      return;
    }
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) gesture.moved = true;
    if (s > 1.01 && gesture.moved) {
      stage.classList.add("dragging");
      tx = gesture.tx + dx;
      ty = gesture.ty + dy;
      applyZoom();
    }
  });
  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!gesture) return;
    if (pts.size >= 1) { stage.classList.remove("pinching"); applyZoom(); startGesture(); return; }
    stage.classList.remove("dragging", "pinching");
    const g = gesture;
    gesture = null;
    if (s < 1.05) { s = 1; tx = ty = 0; }
    applyZoom();
    if (e.type !== "pointerup" || g.pinched || g.pinch) return;
    const dx = p.x - g.x, dy = p.y - g.y;
    if (!g.moved) {
      const turn = arrowAt(p.x, p.y);
      if (turn) step(turn); else tapAt(p.x, p.y);
    }
    else if (s <= 1.01 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
  }
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    stage.classList.add("dragging", "pinching");
    zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
    clearTimeout(stage._wheelEnd);
    stage._wheelEnd = setTimeout(() => { stage.classList.remove("dragging", "pinching"); applyZoom(); }, 150);
  }, { passive: false });
  ["gesturestart", "gesturechange"].forEach((t) => stage.addEventListener(t, (e) => e.preventDefault()));

  // =====================================================================
  //  MARKED-UP PICTURES (the photo with its numbered circles drawn on)
  // =====================================================================
  const loaded = new Map();
  function loadImage(src) {
    if (!loaded.has(src)) {
      loaded.set(src, new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => { loaded.delete(src); rej(new Error("Photo didn't load")); };
        im.src = src;
      }));
    }
    return loaded.get(src);
  }
  // draw one circled photo onto a canvas context at (0, y0), w wide
  function paintMarked(ctx, im, c, y0, w) {
    const h = Math.round(w * im.naturalHeight / im.naturalWidth);
    const foot = Math.max(26, Math.round(w / 26));
    ctx.drawImage(im, 0, y0, w, h);
    const lw = Math.max(4, w / 150);
    for (const r of c.rings) {
      const cx = r.x * w, cy = y0 + r.y * h, rad = r.r * w;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.lineWidth = lw * 2.2; ctx.strokeStyle = "rgba(17,17,19,.85)"; ctx.stroke();
      ctx.lineWidth = lw; ctx.strokeStyle = "#ffe866"; ctx.stroke();
      const br = Math.max(rad * 0.34, w * 0.014);
      const bx = cx + rad * 0.71, by = cy - rad * 0.71;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe866"; ctx.fill();
      ctx.lineWidth = Math.max(2, br * 0.16); ctx.strokeStyle = "#111113"; ctx.stroke();
      ctx.fillStyle = "#111113";
      ctx.font = `800 ${Math.round(br * 1.2)}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(r.n), bx, by + br * 0.05);
    }
    // label strip under the photo
    ctx.fillStyle = "#1b1f1e";
    ctx.fillRect(0, y0 + h, w, foot);
    ctx.fillStyle = "#ffe866";
    ctx.font = `800 ${Math.round(foot * 0.5)}px Inter, Arial, sans-serif`;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const label = `Photo ${c.i + 1}  ·  ${numbersOf(c)}`;
    ctx.fillText(label, foot * 0.45, y0 + h + foot / 2);
    ctx.fillStyle = "#b3b8b4";
    ctx.textAlign = "right";
    ctx.font = `600 ${Math.round(foot * 0.42)}px Inter, Arial, sans-serif`;
    ctx.fillText(`${D.title ? D.title + "  ·  " : ""}mstrdartcg.com`, w - foot * 0.45, y0 + h + foot / 2);
    return h + foot;
  }
  const toBlob = (canvas, q) => new Promise((res) => canvas.toBlob(res, "image/jpeg", q));

  // one picture per circled photo (for Instagram)
  async function markedFiles() {
    const out = [];
    for (const c of circled()) {
      const im = await loadImage(c.p.src);
      const w = Math.min(1600, im.naturalWidth);
      const h = Math.round(w * im.naturalHeight / im.naturalWidth);
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h + Math.max(26, Math.round(w / 26));
      paintMarked(cv.getContext("2d"), im, c, 0, w);
      const blob = await toBlob(cv, 0.88);
      out.push(new File([blob], `mstrdartcg-drop-photo-${c.i + 1}.jpg`, { type: "image/jpeg" }));
    }
    return out;
  }
  // the part of a photo around one circle, as shares of the photo's width:
  // left, top and side of a square with the item in the middle
  function closeUp(r, ratio) { // ratio = photo height / width
    const half = Math.min(0.5, ratio / 2, Math.max(r.r * 1.9, 0.055));
    const keep = (v, max) => Math.max(half, Math.min(max - half, v));
    return { left: keep(r.x, 1) - half, top: keep(r.y * ratio, ratio) - half, side: half * 2 };
  }
  // one picture for the email with a close-up of every circled item, kept under 5 MB.
  // (The email also links to the full photos: circlesLink.)
  async function closeUpsFile() {
    const list = circled(), n = totalRings();
    const cols = n === 1 ? 1 : n < 5 ? 2 : 3, rows = Math.ceil(n / cols);
    let cell = n === 1 ? 1200 : n < 5 ? 700 : 480;
    // phones can't make very large pictures; shrink if needed
    cell = Math.floor(Math.min(cell, Math.sqrt(14e6 / (cols * rows * 1.1)), 15000 / (rows * 1.1)));
    const foot = Math.round(cell * 0.09), gap = 6;
    const cv = document.createElement("canvas");
    cv.width = cols * (cell + gap) - gap;
    cv.height = rows * (cell + foot + gap) - gap;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#111113"; ctx.fillRect(0, 0, cv.width, cv.height);
    let k = 0;
    for (const c of list) {
      const im = await loadImage(c.p.src);
      const W = im.naturalWidth;
      for (const r of c.rings) {
        const x = (k % cols) * (cell + gap), y = Math.floor(k / cols) * (cell + foot + gap);
        const v = closeUp(r, im.naturalHeight / W), z = cell / v.side;
        ctx.drawImage(im, v.left * W, v.top * W, v.side * W, v.side * W, x, y, cell, cell);
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, cell, cell); ctx.clip();
        const lw = Math.max(3, cell / 110);
        ctx.beginPath(); ctx.arc(x + (r.x - v.left) * z, y + (r.y * im.naturalHeight / W - v.top) * z, r.r * z, 0, Math.PI * 2);
        ctx.lineWidth = lw * 2; ctx.strokeStyle = "rgba(17,17,19,.85)"; ctx.stroke();
        ctx.lineWidth = lw; ctx.strokeStyle = "#ffe866"; ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "#1b1f1e"; ctx.fillRect(x, y + cell, cell, foot);
        ctx.fillStyle = "#ffe866"; ctx.font = `800 ${Math.round(foot * 0.6)}px Inter, Arial, sans-serif`;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(`#${r.n}  ·  Photo ${c.i + 1}`, x + foot * 0.4, y + cell + foot / 2);
        k++;
      }
      loaded.delete(c.p.src); // dozens of big photos kept open can be too much for a phone
    }
    for (const q of [0.85, 0.75, 0.6, 0.45]) {
      const blob = await toBlob(cv, q);
      if (blob && blob.size < 4.7 * 1024 * 1024) return new File([blob], "mstrdartcg-drop-close-ups.jpg", { type: "image/jpeg" });
    }
    throw new Error("Too big");
  }

  // ---------- a link that shows circled photos one by one (goes in the shop's email) ----------
  // #circles=<photo>.<photo>…  photo = first 8 characters of its id, then 9 characters
  // per circle: x, y and radius as shares × 10000, each 3 characters in base 36
  const ID = 8;
  const pack = (v) => Math.round(v * 10000).toString(36).padStart(3, "0");
  function circlesLink() {
    return location.origin + location.pathname + "#circles=" +
      circled().map((c) => c.p.id.slice(0, ID) + c.rings.map((r) => pack(r.x) + pack(r.y) + pack(r.r)).join("")).join(".");
  }
  function showCircles(code) {
    let n = 0, gone = 0;
    const list = [];
    for (const part of code.split(".")) {
      const nums = part.slice(ID).match(/[0-9a-z]{9}/g);
      if (!nums) continue;
      const rings = nums.map((s) => {
        const [x, y, r] = [0, 3, 6].map((k) => Math.min(1, parseInt(s.substr(k, 3), 36) / 10000));
        return { x, y, r, n: ++n };
      });
      const i = photos.findIndex((p) => p.id.slice(0, ID) === part.slice(0, ID));
      if (i < 0) gone += rings.length;
      else list.push({ p: photos[i], i, rings });
    }
    const view = el("div", "circles-view");
    view.append(el("p", "drop-meta", list.length
      ? `${plural(n - gone, "item")} circled on ${plural(list.length, "photo")}. Tap a photo to open it full size.`
      : "These photos were from an earlier drop and are no longer on the site. The close-ups in the email still show the items."));
    if (gone && list.length) view.append(el("p", "drop-meta", `${plural(gone, "item")} can't be shown because the photo was taken down.`));
    const picture = (c, rings, v) => { // v = close-up, or the whole photo without it
      const W = c.p.w || 4000, H = c.p.h || 3000;
      const a = el("a", "circles-pic");
      a.href = `https://lh3.googleusercontent.com/d/${encodeURIComponent(c.p.id)}=s8000`;
      a.target = "_blank"; a.rel = "noopener";
      a.style.aspectRatio = v ? "1" : `${W} / ${H}`;
      const box = el("div", "circles-in");
      if (v) {
        box.style.width = 100 / v.side + "%";
        box.style.left = -100 * v.left / v.side + "%";
        box.style.top = -100 * v.top / v.side + "%";
        box.style.aspectRatio = `${W} / ${H}`;
      }
      const im = el("img");
      im.loading = "lazy";
      im.alt = `Photo ${c.i + 1}, ${rings.map((r) => "#" + r.n).join(", ")}`;
      im.src = c.p.src;
      // a close-up shows the site's copy first, then swaps in a sharper one once it has arrived
      if (v) im.addEventListener("load", () => {
        const big = new Image();
        big.onload = () => { im.src = big.src; };
        big.src = `https://lh3.googleusercontent.com/d/${encodeURIComponent(c.p.id)}=s4000`;
      }, { once: true });
      const svg = document.createElementNS(SVG, "svg");
      svg.setAttribute("class", "ask-rings");
      drawRingsInto(svg, rings, W, H);
      box.append(im, svg);
      a.append(box);
      if (v) { // the number goes in the corner, so it can't cover the item
        svg.querySelectorAll(".ring-tag, .ring-num").forEach((e) => e.remove());
        a.append(el("span", "circles-num", "#" + rings[0].n));
      }
      return a;
    };
    for (const c of list) {
      const sec = el("section", "circles-photo");
      sec.append(el("h2", null, `Photo ${c.i + 1}  ·  ${numbersOf(c)}`));
      const row = el("div", "circles-row");
      for (const r of c.rings) row.append(picture(c, [r], closeUp(r, (c.p.h || 3000) / (c.p.w || 4000))));
      row.append(picture(c, c.rings));
      sec.append(row);
      view.append(sec);
    }
    const back = el("a", "btn ghost", "See the whole stock drop");
    back.href = location.pathname;
    view.append(back);
    document.querySelector(".drop-h1").textContent = "Circled items";
    document.querySelectorAll(".drop-page > :not(.drop-h1)").forEach((e) => e.remove());
    document.querySelector(".drop-page").append(view);
    $("ask-bar").remove();
    document.title = "Circled items · MSTRDARTCG";
  }

  // =====================================================================
  //  ASK: review the circled photos, then send on Instagram or the site
  // =====================================================================
  const ask = $("ask");
  function messageText() {
    const list = circled();
    const lines = list.map((c) => `• Photo ${c.i + 1}: ${numbersOf(c)}`);
    const note = state.note.trim();
    return `Hi! I'm interested in these items from your stock drop${D.title ? ` "${D.title}"` : ""}:\n` +
      lines.join("\n") +
      (note ? `\n\n${note}` : "") +
      `\n\nCould you send me prices? Thanks!`;
  }
  function fillAsk() {
    const list = circled();
    const n = totalRings();
    $("ask-intro").textContent = n
      ? `You circled ${plural(n, "item")} on ${plural(list.length, "photo")}. I'll reply with prices and availability.`
      : "Nothing is circled yet. Open a photo and tap the items you like.";
    const ul = $("ask-list");
    ul.replaceChildren();
    for (const c of list) {
      const li = el("li", "ask-item");
      const pic = el("div", "ask-pic");
      const im = el("img");
      im.src = c.p.thumb || c.p.src;
      im.alt = `Photo ${c.i + 1}`;
      const svg = document.createElementNS(SVG, "svg");
      svg.setAttribute("class", "ask-rings");
      const draw = () => {
        pic.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`;
        drawRingsInto(svg, c.rings, im.naturalWidth, im.naturalHeight);
      };
      im.addEventListener("load", draw);
      if (c.p.w && c.p.h) { pic.style.aspectRatio = `${c.p.w} / ${c.p.h}`; drawRingsInto(svg, c.rings, c.p.w, c.p.h); }
      pic.append(im, svg);
      const txt = el("div", "ask-item-text");
      txt.append(el("strong", null, `Photo ${c.i + 1}`), el("span", null, numbersOf(c)));
      const edit = el("button", "link-btn", "Edit circles");
      edit.type = "button";
      edit.addEventListener("click", () => openViewer(c.i));
      const rm = el("button", "link-btn ask-rm", "Remove");
      rm.type = "button";
      rm.addEventListener("click", () => {
        delete state.rings[c.p.id];
        save(); refreshBadges(); fillAsk();
        if (!totalRings()) toast("All circles cleared");
      });
      txt.append(edit, rm);
      li.append(pic, txt);
      ul.append(li);
    }
    $("ask-note").value = state.note;
    $("ask-msg").value = messageText();
    setCopied(false);
    const off = n === 0;
    ["ask-copy", "ask-share", "ask-submit"].forEach((id) => ($(id).disabled = off));
    $("ask-open-ig").classList.toggle("is-off", off);
  }
  function openAsk() {
    fillAsk();
    navOpen("#ask");
    if (!ask.open) ask.showModal();
    if (dv.open) dv.close(); // open the new one first, then close the old one
    ask.querySelector(".order-body").scrollTop = 0;
  }
  $("ask-bar-btn").addEventListener("click", openAsk);
  $("dv-ask").addEventListener("click", openAsk);
  $("ask-close").addEventListener("click", () => ask.close());
  ask.addEventListener("click", (e) => { if (e.target === ask) ask.close(); });
  ask.addEventListener("close", () => navClose("#ask"));
  $("ask-note").addEventListener("input", () => {
    state.note = $("ask-note").value;
    save();
    $("ask-msg").value = messageText();
    setCopied(false);
  });

  // tabs: Instagram / through the site
  function pickTab(site) {
    $("tab-ig").setAttribute("aria-selected", String(!site));
    $("tab-site").setAttribute("aria-selected", String(site));
    $("pane-ig").hidden = site;
    $("pane-site").hidden = !site;
  }
  $("tab-ig").addEventListener("click", () => pickTab(false));
  $("tab-site").addEventListener("click", () => pickTab(true));

  // --- Instagram, step 1: copy the message ---
  function setCopied(on) {
    $("ask-copied").textContent = on ? "Copied ✓ Now save the photos and open the chat." : "";
    $("ask-copy").textContent = on ? "Copied ✓" : "Copy message";
  }
  const trackAsk = () => circled().forEach((c) => track("ask", c.p, true));
  $("ask-copy").addEventListener("click", trackAsk);
  $("ask-share").addEventListener("click", trackAsk);
  $("ask-copy").addEventListener("click", async () => {
    const text = $("ask-msg").value;
    try { await navigator.clipboard.writeText(text); setCopied(true); }
    catch (e) {
      $("ask-msg").focus(); $("ask-msg").select();
      try { document.execCommand("copy"); setCopied(true); } catch (err) { $("ask-copied").textContent = "Select the message and copy it."; }
    }
  });

  // --- Instagram, step 2: save the circled photos to the device ---
  // (download only: the phone share menu often hides Instagram's chat option)
  $("ask-share-help").textContent = touchScreen
    ? "They'll save to your phone, ready to attach in the Instagram chat."
    : "They'll download to your computer, ready to attach in the chat.";
  // download each circled photo straight to the device
  async function downloadFiles(files) {
    for (const f of files) {
      const a = el("a");
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      await new Promise((r) => setTimeout(r, 300));
    }
    toast(files.length > 1 ? `${files.length} photos saved ✓` : "Photo saved ✓");
  }
  $("ask-share").addEventListener("click", async () => {
    const btn = $("ask-share");
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Getting photos ready…";
    try {
      await downloadFiles(await markedFiles());
    } catch (e) {
      toast("Sorry, the photos couldn't be prepared. Please try again.");
    }
    btn.disabled = false;
    btn.textContent = label;
  });

  // --- Instagram, step 3 ---
  $("ask-open-ig").href = dmUrl;

  // --- through the site (send-request.js, with the circled photos attached; FormSubmit is the backup) ---
  const form = $("pane-site");
  form.action = `https://formsubmit.co/${cfg.requestEmail}`;
  $("ask-next").value = location.origin + location.pathname + "?ask=sent";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("ask-error");
    err.hidden = true;
    const btn = $("ask-submit");
    if (btn.disabled || !form.reportValidity() || !totalRings()) return;
    btn.disabled = true;
    btn.textContent = "Getting photos ready…";
    try {
      const file = await closeUpsFile();
      const dt = new DataTransfer();
      dt.items.add(file);
      $("ask-file").files = dt.files;
      $("ask-items").value = circled().map((c) => `Photo ${c.i + 1}: ${numbersOf(c)}`).join("\n");
      $("ask-link").value = circlesLink();
      $("ask-message-field").value = state.note.trim() || "(none)";
      $("ask-subject").value = `Stock drop question: ${plural(totalRings(), "item")}${D.title ? " from " + D.title : ""}`;
      btn.textContent = "Sending…";
      trackAsk();
      const out = await MSTR_SEND.sendRequest(form, "drop", file);
      btn.textContent = "Send to MSTRDARTCG";
      btn.disabled = false;
      if (out.ok) {
        askSent();
        refreshBadges();
        if (ask.open) ask.close();
      } else {
        err.textContent = out.error;
        err.hidden = false;
      }
    } catch (ex) {
      err.textContent = "Sorry, this browser couldn't attach the photos. Please use the Instagram option instead.";
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = "Send to MSTRDARTCG";
    }
  });
  window.addEventListener("pageshow", () => {
    $("ask-submit").disabled = !totalRings();
    $("ask-submit").textContent = "Send to MSTRDARTCG";
  });
  // the question went through: clear the circles and say so
  function askSent() {
    state.rings = {};
    state.note = "";
    save();
    setTimeout(() => toast("Sent ✓ I'll get back to you with prices soon"), 400);
  }
  if (new URLSearchParams(location.search).get("ask") === "sent") { // back from the backup way
    history.replaceState(null, "", location.pathname);
    askSent();
  }

  // ---------- keep popups in step with the address (links, Back / Forward) ----------
  function syncPopups() {
    const h = location.hash;
    const m = h.match(/^#photo-(\d+)$/);
    if (!m && dv.open) dv.close();
    if (h !== "#ask" && ask.open) ask.close();
    if (m) {
      const i = Number(m[1]) - 1;
      if (photos[i]) { if (!dv.open) openViewer(i); else if (i !== cur) showPhoto(i); }
      else history.replaceState(null, "", location.pathname);
    } else if (h === "#ask") openAsk();
  }
  window.addEventListener("popstate", syncPopups);

  if (location.hash.startsWith("#circles=")) { // the shop's link to a shopper's circled photos
    showCircles(location.hash.slice(9));
    return;
  }

  refreshBadges();
  const linkDrop = new URLSearchParams(location.search).get("d");
  if (linkDrop && !D.id.startsWith(linkDrop)) {
    // a shared link from an earlier drop: show the current drop instead
    history.replaceState(null, "", location.pathname);
    setTimeout(() => toast("That photo was from an earlier drop. Here's the newest one!"), 400);
  } else if (location.hash) syncPopups();
})();
