// Private stock drop stats: which photos of the current drop get opened,
// circled, asked about and shared. Counts come from the shop's Cloudflare
// counter (config.js statsUrl); the password is the Worker's STATS_PASSWORD.
(function () {
  const cfg = window.SITE_CONFIG || {};
  const D = window.DROP && Array.isArray(window.DROP.photos) && window.DROP.photos.length ? window.DROP : null;
  const $ = (id) => document.getElementById(id);
  const statsUrl = String(cfg.statsUrl || "").replace(/\/+$/, "");
  const PW = "mstrdartcg-stats-pw";
  const KINDS = ["open", "circle", "ask", "share"];
  let data = null;

  if (!D) { $("st-none").hidden = false; return; }
  $("st-meta").textContent = `${D.title || "Current drop"} · ${D.photos.length} photos`;
  if (!statsUrl) { $("st-meta").textContent += " · stats aren't set up yet (config.js statsUrl)"; return; }

  const saved = () => { try { return localStorage.getItem(PW) || sessionStorage.getItem(PW) || ""; } catch (e) { return ""; } };

  async function load(pw) {
    const err = $("st-error");
    err.hidden = true;
    let res;
    try {
      res = await fetch(`${statsUrl}/stats?d=${encodeURIComponent(D.id)}`, { headers: { Authorization: "Bearer " + pw }, cache: "no-store" });
    } catch (e) {
      err.textContent = "Couldn't reach the stats counter. Try again in a minute.";
      err.hidden = false; $("st-login").hidden = false; return false;
    }
    if (res.status === 401) {
      try { localStorage.removeItem(PW); sessionStorage.removeItem(PW); } catch (e) {}
      err.textContent = "That password didn't work.";
      err.hidden = false; $("st-login").hidden = false; $("st-out").hidden = true; return false;
    }
    const j = await res.json();
    const by = new Map();
    for (const r of j.rows || []) {
      const o = by.get(r.photo_id) || {};
      o[r.kind] = r.n;
      by.set(r.photo_id, o);
    }
    data = D.photos.map((p, i) => ({ p, i, ...Object.fromEntries(KINDS.map((k) => [k, (by.get(p.id) || {})[k] || 0])) }));
    $("st-login").hidden = true;
    $("st-out").hidden = false;
    render();
    return true;
  }

  function render() {
    const tot = Object.fromEntries(KINDS.map((k) => [k, data.reduce((a, r) => a + r[k], 0)]));
    const box = $("st-totals");
    box.replaceChildren();
    [["open", "photo views"], ["circle", "items circled"], ["ask", "photos asked about"], ["share", "shares"]].forEach(([k, label]) => {
      const d = document.createElement("div");
      const b = document.createElement("strong");
      b.textContent = tot[k].toLocaleString();
      d.append(b, " " + label);
      box.append(d);
    });
    const sort = $("st-sort").value;
    const rows = [...data].sort((a, b) => sort === "order" ? a.i - b.i : (b[sort] - a[sort]) || (b.circle - a.circle) || (b.open - a.open) || a.i - b.i);
    const tbody = $("st-rows");
    tbody.replaceChildren();
    rows.forEach((r, n) => {
      const tr = document.createElement("tr");
      const rank = document.createElement("td");
      rank.textContent = sort === "order" ? "" : String(n + 1);
      const ph = document.createElement("td");
      const a = document.createElement("a");
      a.href = `drop.html#photo-${r.i + 1}`;
      a.target = "_blank";
      a.rel = "noopener";
      const im = document.createElement("img");
      im.src = r.p.thumb || r.p.src;
      im.alt = "";
      im.loading = "lazy";
      a.append(im, document.createTextNode(`Photo ${r.i + 1}`));
      ph.append(a);
      tr.append(rank, ph);
      KINDS.forEach((k) => {
        const td = document.createElement("td");
        td.textContent = r[k] ? r[k].toLocaleString() : "–";
        if (k === sort && r[k]) td.className = "hot";
        tr.append(td);
      });
      tbody.append(tr);
    });
  }

  $("st-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pw = $("st-pw").value;
    if (await load(pw)) {
      try { ($("st-remember").checked ? localStorage : sessionStorage).setItem(PW, pw); } catch (e) {}
      $("st-pw").value = "";
    }
  });
  $("st-sort").addEventListener("change", render);
  $("st-refresh").addEventListener("click", () => load(saved()));
  $("st-logout").addEventListener("click", () => {
    try { localStorage.removeItem(PW); sessionStorage.removeItem(PW); } catch (e) {}
    $("st-out").hidden = true;
    $("st-login").hidden = false;
  });

  const pw = saved();
  if (pw) load(pw); else $("st-login").hidden = false;
})();
