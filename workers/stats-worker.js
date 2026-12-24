// MSTRDARTCG photo stats: a tiny Cloudflare Worker (free plan).
// Counts how often each stock drop photo is opened, circled, shared and asked
// about. Stores counts only: no IP addresses, cookies or personal details.
//
// Lives in the shop's Cloudflare account as the Worker "mstrdartcg-stats".
// This file is a copy for reference: paste it into the Worker's code editor.
//
// Needs (Worker > Settings):
//   - D1 database binding named DB  (database "mstrdartcg-stats")
//   - Secret STATS_PASSWORD (the password for the private stats page, stats.html)
//   - Secret CF_API_TOKEN (read-only Cloudflare key, "Account Analytics: Read"),
//     used by /site to read the whole site's Web Analytics numbers
//   - Secret GSC_KEY (the JSON key of the Google service account
//     stats-reader@mstrdartcg-website.iam.gserviceaccount.com, a Restricted
//     user in Search Console), used by /gsc to read Google Search numbers
//     and by /gsc-index to check which pages Google has listed
//
// Table (run once in the D1 console):
//   CREATE TABLE IF NOT EXISTS counts (drop_id TEXT NOT NULL, photo_id TEXT NOT NULL,
//     kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (drop_id, photo_id, kind));
// (the "settings" table for the away notice is created on the first save to /away)

const ACCOUNT = "2775f30781e9500c1d05fdc8de167789";
const SITE_TAG = "a6ce9d51d51e432a9ffc3865042981b9";
const GSC_SITE = "sc-domain:mstrdartcg.com";
const b64url = (s) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// sign in to Google as the read-only robot account in the GSC_KEY secret
async function googleToken(env) {
  const k = JSON.parse(env.GSC_KEY);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: k.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(String(k.private_key).replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + body)));
  const jwt = head + "." + body + "." + b64url(String.fromCharCode(...sig));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + jwt,
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error("Google sign-in failed: " + JSON.stringify(j).slice(0, 300));
  return j.access_token;
}

// photo kinds (d = drop id) and item kinds (d = "items", p = eBay item number)
const KINDS = new Set(["open", "circle", "ask", "share", "view", "fav", "cart", "order", "ebay"]);
const SITES = ["https://www.mstrdartcg.com", "https://mstrdartcg.com"];
const allowed = (o) => SITES.includes(o) || /^http:\/\/localhost(:\d+)?$/.test(o);

// Wrong-password lockout for the stats page. After 5 wrong tries within 15 minutes from
// one device, that device is locked out for an hour (even with the right password).
// After 50 wrong tries in an hour from everywhere combined, password checks stop for
// everyone for an hour. The device is stored only as a salted hash, never the IP itself,
// and rows are deleted once they expire.
const LOCK = { tries: 5, window: 15 * 60e3, device: 60 * 60e3, allTries: 50, all: 60 * 60e3 };
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function checkPassword(req, env) {
  if (!env.STATS_PASSWORD) return { ok: false, status: 401, error: "Wrong password" };
  const now = Date.now();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS fails (who TEXT PRIMARY KEY, n INTEGER NOT NULL, first INTEGER NOT NULL, until INTEGER NOT NULL DEFAULT 0)").run();
  await env.DB.prepare("DELETE FROM fails WHERE until < ?1 AND first < ?2").bind(now, now - LOCK.all).run();
  const who = (await sha("mstrdartcg-lock|" + env.STATS_PASSWORD + "|" + (req.headers.get("CF-Connecting-IP") || "unknown"))).slice(0, 32);
  const rows = (await env.DB.prepare("SELECT who, n, first, until FROM fails WHERE who IN (?1, 'all')").bind(who).all()).results;
  const me = rows.find((r) => r.who === who), all = rows.find((r) => r.who === "all");
  const wait = (t) => Math.max(1, Math.ceil((t - now) / 60e3));
  if (all && all.until > now) return { ok: false, status: 429, error: `Too many wrong passwords from different places. Sign-in is paused for ${wait(all.until)} more minutes.` };
  if (me && me.until > now) return { ok: false, status: 429, error: `Too many wrong passwords. Try again in ${wait(me.until)} minutes.` };
  const given = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const same = (await sha("a|" + given)) === (await sha("a|" + env.STATS_PASSWORD));
  if (same) {
    if (me) await env.DB.prepare("DELETE FROM fails WHERE who = ?1").bind(who).run();
    return { ok: true };
  }
  // One database step per wrong try, so many tries sent at the same moment are all counted
  // (reading the count first and then saving it let them overwrite each other's count).
  const bump = async (id, limit, windowMs, lockMs) => {
    const row = await env.DB.prepare(
      "INSERT INTO fails (who, n, first, until) VALUES (?1, 1, ?2, 0) ON CONFLICT (who) DO UPDATE SET " +
      "n = CASE WHEN ?2 - first > ?3 THEN 1 ELSE n + 1 END, " +
      "first = CASE WHEN ?2 - first > ?3 THEN ?2 ELSE first END, " +
      "until = CASE WHEN ?2 - first <= ?3 AND n + 1 >= ?4 THEN ?2 + ?5 ELSE 0 END RETURNING until"
    ).bind(id, now, windowMs, limit, lockMs).first();
    return row ? row.until : 0;
  };
  const myLock = await bump(who, LOCK.tries, LOCK.window, LOCK.device);
  await bump("all", LOCK.allTries, LOCK.all, LOCK.all);
  if (myLock) return { ok: false, status: 429, error: `Too many wrong passwords. Try again in ${wait(myLock)} minutes.` };
  return { ok: false, status: 401, error: "Wrong password" };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get("Origin") || "";
    const cors = { "Access-Control-Allow-Origin": allowed(origin) ? origin : SITES[0], Vary: "Origin" };
    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

    if (req.method === "OPTIONS") {
      return new Response(null, {
        headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" },
      });
    }

    // a visitor did something with a photo: { d: drop id, p: photo id, k: kind }
    if (url.pathname === "/e" && req.method === "POST") {
      if (!allowed(origin)) return new Response(null, { status: 403 });
      let b;
      try { b = JSON.parse((await req.text()).slice(0, 500)) || {}; } catch (e) { return new Response(null, { status: 400 }); }
      const d = String(b.d || ""), p = String(b.p || ""), k = String(b.k || "");
      if (!KINDS.has(k) || !/^[\w-]{5,80}$/.test(d) || !/^[\w-]{5,80}$/.test(p)) return new Response(null, { status: 400 });
      await env.DB.prepare(
        "INSERT INTO counts (drop_id, photo_id, kind, n) VALUES (?1, ?2, ?3, 1) " +
        "ON CONFLICT (drop_id, photo_id, kind) DO UPDATE SET n = n + 1"
      ).bind(d, p, k).run();
      return new Response(null, { status: 204, headers: cors });
    }

    // the private stats page asks for one drop's counts (password required)
    if (url.pathname === "/stats" && req.method === "GET") {
      const pw = await checkPassword(req, env);
      if (!pw.ok) return json({ error: pw.error }, pw.status);
      const d = url.searchParams.get("d") || "";
      const { results } = await env.DB.prepare("SELECT photo_id, kind, n FROM counts WHERE drop_id = ?1").bind(d).all();
      return json({ rows: results });
    }

    // the private stats page asks for whole-site visitor numbers from Cloudflare Web Analytics
    if (url.pathname === "/site" && req.method === "GET") {
      const pw = await checkPassword(req, env);
      if (!pw.ok) return json({ error: pw.error }, pw.status);
      if (!env.CF_API_TOKEN) return json({ error: "The CF_API_TOKEN secret is missing" }, 500);
      const days = Math.min(Math.max(parseInt(url.searchParams.get("days"), 10) || 7, 1), 31);
      const to = new Date();
      const from = new Date(to.getTime() - days * 864e5);
      const f = `{AND:[{datetime_geq:"${from.toISOString()}"},{datetime_leq:"${to.toISOString()}"},{siteTag:"${SITE_TAG}"}]}`;
      const g = (name, limit, dim, order) =>
        `${name}: rumPageloadEventsAdaptiveGroups(limit:${limit}, filter:${f}${order ? `, orderBy:[${order}]` : ""}) { count sum { visits } ${dim ? `dimensions { ${dim} }` : ""} }`;
      const q = `{ viewer { accounts(filter:{accountTag:"${ACCOUNT}"}) { ${g("total", 1, "", "")} ${g("days", 100, "date", "date_ASC")} ${g("pages", 25, "requestPath", "count_DESC")} ${g("refs", 20, "refererHost", "count_DESC")} ${g("countries", 15, "countryName", "count_DESC")} ${g("devices", 10, "deviceType", "count_DESC")} } } }`;
      const r = await fetch("https://api.cloudflare.com/client/v4/graphql", {
        method: "POST",
        headers: { Authorization: "Bearer " + env.CF_API_TOKEN, "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const j = await r.json().catch(() => ({}));
      const acc = j && j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
      if (!acc) return json({ error: "Cloudflare said: " + JSON.stringify(j.errors || j).slice(0, 400) }, 502);
      const m = (rows, key) => (rows || []).map((x) => ({ k: key ? x.dimensions[key] : "", views: x.count, visits: (x.sum || {}).visits || 0 }));
      return json({
        days, from: from.toISOString(), to: to.toISOString(),
        total: m(acc.total)[0] || { views: 0, visits: 0 },
        daily: m(acc.days, "date"), pages: m(acc.pages, "requestPath"), refs: m(acc.refs, "refererHost"),
        countries: m(acc.countries, "countryName"), devices: m(acc.devices, "deviceType"),
      });
    }

    // the private stats page asks for Google Search numbers from Search Console
    if (url.pathname === "/gsc" && req.method === "GET") {
      const pw = await checkPassword(req, env);
      if (!pw.ok) return json({ error: pw.error }, pw.status);
      if (!env.GSC_KEY) return json({ error: "The GSC_KEY secret is missing" }, 500);
      const days = Math.min(Math.max(parseInt(url.searchParams.get("days"), 10) || 28, 1), 480);
      const type = url.searchParams.get("type") === "image" ? "image" : "web";
      const end = new Date();
      const start = new Date(end.getTime() - days * 864e5);
      const ymd = (x) => x.toISOString().slice(0, 10);
      try {
        const tok = await googleToken(env);
        const q = async (dims, rowLimit) => {
          const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`, {
            method: "POST",
            headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
            body: JSON.stringify({ startDate: ymd(start), endDate: ymd(end), dimensions: dims, rowLimit, type, dataState: "all" }),
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error("Google said: " + JSON.stringify(j.error || j).slice(0, 300));
          return (j.rows || []).map((x) => ({ k: (x.keys || []).join(" "), clicks: x.clicks || 0, impressions: x.impressions || 0, ctr: x.ctr || 0, position: x.position || 0 }));
        };
        // countries and devices are left out: the Cloudflare numbers already cover them
        const [total, daily, queries, pages] = await Promise.all([q([], 1), q(["date"], 500), q(["query"], 25), q(["page"], 25)]);
        return json({
          days, type, from: ymd(start), to: ymd(end),
          total: total[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 },
          daily, queries, pages,
        });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 502);
      }
    }

    // which pages of the sitemap Google has listed (URL Inspection API). Results are kept
    // in D1 for a day; each call checks at most 20 pages (the free plan allows 50 outside
    // requests per call), so the stats page calls again while "pending" is above 0.
    if (url.pathname === "/gsc-index" && req.method === "GET") {
      const pw = await checkPassword(req, env);
      if (!pw.ok) return json({ error: pw.error }, pw.status);
      if (!env.GSC_KEY) return json({ error: "The GSC_KEY secret is missing" }, 500);
      try {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS idx (url TEXT PRIMARY KEY, verdict TEXT, state TEXT, crawled TEXT, checked INTEGER)").run();
        const sm = await fetch(SITES[0] + "/sitemap.xml", { cf: { cacheTtl: 300 } });
        const urls = [...(await sm.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]).slice(0, 500);
        if (!urls.length) throw new Error("Couldn't read sitemap.xml");
        const { results } = await env.DB.prepare("SELECT url, verdict, state, crawled, checked FROM idx").all();
        const have = new Map(results.map((r) => [r.url, r]));
        const now = Date.now();
        const stale = urls.filter((u) => !have.has(u) || now - have.get(u).checked > 20 * 3600e3)
          .sort((a, b) => ((have.get(a) || {}).checked || 0) - ((have.get(b) || {}).checked || 0));
        const batch = stale.slice(0, 20);
        let failed = 0, lastError = "";
        if (batch.length) {
          const tok = await googleToken(env);
          // Google sometimes answers one page with an internal error: retry it once, and
          // if it still fails leave it for the next call instead of failing the whole check.
          // 5 at a time, at most 45 Google calls per run (the free plan allows 50 in all).
          let calls = 0;
          const inspect = async (u) => {
            for (let attempt = 0; attempt < 2 && calls < 45; attempt++) {
              calls++;
              const r = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
                method: "POST",
                headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
                body: JSON.stringify({ inspectionUrl: u, siteUrl: GSC_SITE, languageCode: "en-US" }),
              }).catch(() => null);
              const j = r ? await r.json().catch(() => ({})) : {};
              if (r && r.ok) {
                const s = (j.inspectionResult || {}).indexStatusResult || {};
                return { url: u, verdict: s.verdict || "", state: s.coverageState || "", crawled: s.lastCrawlTime || "", checked: now };
              }
              lastError = "Google said: " + JSON.stringify(j.error || j || "no answer").slice(0, 300);
              // only server errors and "slow down" are worth retrying
              if (r && r.status < 500 && r.status !== 429) break;
              await new Promise((ok) => setTimeout(ok, 400));
            }
            failed++;
            return null;
          };
          const got = [];
          for (let i = 0; i < batch.length; i += 5) got.push(...(await Promise.all(batch.slice(i, i + 5).map(inspect))).filter(Boolean));
          if (!got.length && !have.size) throw new Error(lastError || "Google didn't answer");
          if (got.length) await env.DB.batch(got.map((g) => env.DB.prepare("INSERT OR REPLACE INTO idx (url, verdict, state, crawled, checked) VALUES (?1, ?2, ?3, ?4, ?5)").bind(g.url, g.verdict, g.state, g.crawled, g.checked)));
          got.forEach((g) => have.set(g.url, g));
        }
        const gone = [...have.keys()].filter((u) => !urls.includes(u));
        if (gone.length) await env.DB.batch(gone.map((u) => env.DB.prepare("DELETE FROM idx WHERE url = ?1").bind(u)));
        return json({ pending: stale.length - batch.length + failed, failed, total: urls.length, pages: urls.filter((u) => have.has(u)).map((u) => have.get(u)) });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 502);
      }
    }

    // Home-page notices: anyone can read them, only the stats page (password) can set them.
    //  - away:   { from, back }  YYYY-MM-DD; from = first day away, back = the day replies resume.
    //  - notice: { text, from, until }  a custom message; from/until (YYYY-MM-DD, until = last
    //            day shown) are optional. Sent with kind: "notice".
    if (url.pathname === "/away") {
      if (req.method === "GET") {
        const out = { away: null, notice: null };
        try {
          const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('away', 'notice')").all();
          for (const r of results) { try { out[r.key] = JSON.parse(r.value); } catch (e) {} }
        } catch (e) {}
        return new Response(JSON.stringify(out), { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=60" } });
      }
      if (req.method === "POST") {
        const pw = await checkPassword(req, env);
        if (!pw.ok) return json({ error: pw.error }, pw.status);
        let b;
        try { b = JSON.parse((await req.text()).slice(0, 4000)) || {}; } catch (e) { return json({ error: "Bad request" }, 400); }
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)").run();
        const key = b.kind === "notice" ? "notice" : "away";
        if (b.clear) {
          await env.DB.prepare("DELETE FROM settings WHERE key = ?1").bind(key).run();
          return json({ [key]: null });
        }
        const ymd = /^\d{4}-\d{2}-\d{2}$/;
        let val;
        if (key === "notice") {
          const text = String(b.text || "").replace(/\s+/g, " ").trim();
          const from = String(b.from || ""), until = String(b.until || "");
          if (!text) return json({ error: "Type a message first" }, 400);
          if (text.length > 200) return json({ error: "Keep the message to 200 characters or fewer" }, 400);
          if ((from && !ymd.test(from)) || (until && !ymd.test(until)) || (from && until && until < from)) return json({ error: "The end date can't be before the start date" }, 400);
          val = { text, from, until };
        } else {
          const from = String(b.from || ""), back = String(b.back || "");
          if (!ymd.test(from) || !ymd.test(back) || back <= from) return json({ error: "Pick a start date and a later return date" }, 400);
          val = { from, back };
        }
        await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)").bind(key, JSON.stringify(val)).run();
        return json({ [key]: val });
      }
    }

    return new Response("MSTRDARTCG stats counter", { headers: cors });
  },
};
