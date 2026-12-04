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
//
// Table (run once in the D1 console):
//   CREATE TABLE IF NOT EXISTS counts (drop_id TEXT NOT NULL, photo_id TEXT NOT NULL,
//     kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (drop_id, photo_id, kind));

const KINDS = new Set(["open", "circle", "ask", "share"]);
const SITES = ["https://www.mstrdartcg.com", "https://mstrdartcg.com"];
const allowed = (o) => SITES.includes(o) || /^http:\/\/localhost(:\d+)?$/.test(o);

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
      try { b = JSON.parse((await req.text()).slice(0, 500)); } catch (e) { return new Response(null, { status: 400 }); }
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
      const given = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!env.STATS_PASSWORD || given !== env.STATS_PASSWORD) return json({ error: "Wrong password" }, 401);
      const d = url.searchParams.get("d") || "";
      const { results } = await env.DB.prepare("SELECT photo_id, kind, n FROM counts WHERE drop_id = ?1").bind(d).all();
      return json({ rows: results });
    }

    return new Response("MSTRDARTCG stats counter", { headers: cors });
  },
};
