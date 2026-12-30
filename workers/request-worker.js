// MSTRDARTCG request forms: a small Cloudflare Worker (free plan).
// Receives "Request an item" and stock drop questions, saves them, answers the
// shopper right away, then emails the request to the shop.
//
// Lives in the shop's Cloudflare account as the Worker "mstrdartcg-requests".
// This file is a copy for reference: paste it into the Worker's code editor.
//
// Needs (Worker > Settings):
//   - Route www.mstrdartcg.com/api/request (same address as the site, so the pages'
//     security policy needs no change)
//   - D1 database binding named DB  (its own database, "mstrdartcg-requests")
//   - Send Email binding named EMAIL (mstrdartcg.com onboarded to Email Sending)
//   - Secret SHOP_EMAIL: the shop's inbox, a verified destination address
//   - Cron trigger every 15 minutes: re-sends emails that failed, deletes old requests
//   - Optional rate limit binding named LIMIT (by device, a few per minute)
//
// Tables (run once in the D1 console):
//   CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL,
//     contact TEXT NOT NULL, fields TEXT NOT NULL, photo_name TEXT, photo_type TEXT, sent INTEGER NOT NULL DEFAULT 0);
//   CREATE TABLE IF NOT EXISTS photos (id TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, part));

const SITES = ["https://www.mstrdartcg.com", "https://mstrdartcg.com"];
const FROM = { email: "requests@mstrdartcg.com", name: "MSTRDARTCG website" };
const MAX_PHOTO = 5 * 1024 * 1024;
const MAX_BODY = MAX_PHOTO + 100 * 1024;
const PART = 1500 * 1024;            // one database value holds at most 2 MB
const MAX_PER_DAY = 200;             // stops a spam flood from filling the inbox
const KEEP_DAYS = 30;                // emailed requests are deleted after this
const RETRY_AFTER = 5 * 60e3;        // leaves the first try time to finish

// what each form may send: [field, longest text, required]
const FORMS = {
  item: [["Item name", 150, true], ["Description", 2000, true], ["Desired price (USD)", 20, true]],
  drop: [["Subject", 200, false], ["Items", 5000, true], ["See the photos", 9000, false], ["Message", 1000, false]],
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const isEmail = (s) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(s);

function buildEmail(env, r, photo) {
  const f = r.fields;
  const subject = (r.kind === "item" ? `Item request: ${f["Item name"]}` : f.Subject || "Stock drop question").replace(/\s+/g, " ").slice(0, 200);
  // the link to the shopper's circled photos becomes a button; only the shop's own page is allowed
  const seen = f["See the photos"] || "";
  const photos = /^https:\/\/www\.mstrdartcg\.com\/drop(\.html)?#circles=[\w.-]+$/.test(seen) ? seen : "";
  const rows = Object.entries(f).filter(([k, v]) => k !== "Subject" && k !== "See the photos" && v);
  rows.push(["Reply to", r.contact]);
  const handle = r.contact.replace(/^@/, "");
  const chat = !isEmail(r.contact) && /^[\w.]{1,30}$/.test(handle) ? `https://ig.me/m/${handle}` : "";
  const mail = {
    to: env.SHOP_EMAIL,
    from: FROM,
    subject,
    text: rows.map(([k, v]) => `${k}: ${v}`).join("\n\n") + (photos ? `\n\nSee the circled photos: ${photos}` : "") + (chat ? `\n\nInstagram chat: ${chat}` : ""),
    html: (photos ? `<p><a href="${photos}" style="display:inline-block;padding:12px 18px;background:#ffe866;color:#111113;font-family:sans-serif;font-weight:bold;text-decoration:none;border-radius:8px">See the circled photos</a></p>` : "") +
      '<table cellpadding="8" style="border-collapse:collapse;font-family:sans-serif">' +
      rows.map(([k, v]) => `<tr><th align="left" valign="top" style="border:1px solid #ccc">${esc(k)}</th><td style="border:1px solid #ccc;white-space:pre-wrap">${esc(v)}</td></tr>`).join("") +
      "</table>" + (chat ? `<p><a href="${chat}">Open Instagram chat</a></p>` : ""),
  };
  if (isEmail(r.contact)) mail.replyTo = r.contact; // pressing Reply answers the shopper
  if (photo) mail.attachments = [{ content: photo, filename: r.photoName, type: r.photoType, disposition: "attachment" }];
  return mail;
}

// Email a saved request, then drop its photo (the email has it).
async function deliver(env, r, photo) {
  await env.EMAIL.send(buildEmail(env, r, photo));
  await env.DB.batch([
    env.DB.prepare("UPDATE requests SET sent = 1 WHERE id = ?1").bind(r.id),
    env.DB.prepare("DELETE FROM photos WHERE id = ?1").bind(r.id),
  ]);
}

async function save(env, r, photo) {
  const steps = [env.DB.prepare(
    "INSERT INTO requests (id, at, kind, contact, fields, photo_name, photo_type) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
  ).bind(r.id, r.at, r.kind, r.contact, JSON.stringify(r.fields), r.photoName, r.photoType)];
  for (let i = 0; photo && i * PART < photo.byteLength; i++) {
    steps.push(env.DB.prepare("INSERT INTO photos (id, part, data) VALUES (?1, ?2, ?3)").bind(r.id, i, photo.slice(i * PART, (i + 1) * PART)));
  }
  await env.DB.batch(steps); // all or nothing
}

async function loadPhoto(env, id) {
  const { results } = await env.DB.prepare("SELECT data FROM photos WHERE id = ?1 ORDER BY part").bind(id).all();
  if (!results.length) return null;
  const parts = results.map((x) => new Uint8Array(x.data));
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all.buffer;
}

export default {
  async fetch(req, env, ctx) {
    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    const refuse = (error, status = 400) => json({ ok: false, error }, status);

    if (new URL(req.url).pathname !== "/api/request") return refuse("Not found", 404);
    if (req.method !== "POST") return refuse("Not allowed", 405);
    if (!SITES.includes(req.headers.get("Origin") || "")) return refuse("Not allowed", 403);
    if (Number(req.headers.get("Content-Length")) > MAX_BODY) return refuse("That photo is too big. Please choose a smaller one.", 413);
    if (env.LIMIT) {
      const { success } = await env.LIMIT.limit({ key: req.headers.get("CF-Connecting-IP") || "unknown" });
      if (!success) return refuse("That's a lot of requests at once. Please wait a minute and try again.", 429);
    }

    let form;
    try { form = await req.formData(); } catch (e) { return refuse("Something was missing. Please try again."); }
    if (form.get("_honey")) return json({ ok: true }); // a spam robot filled the hidden box

    const kind = String(form.get("kind") || "");
    if (!Object.hasOwn(FORMS, kind)) return refuse("Something was missing. Please try again.");
    const text = (name, max) => { const v = form.get(name); return typeof v === "string" ? v.trim().slice(0, max) : ""; };
    const fields = {};
    for (const [name, max, must] of FORMS[kind]) {
      fields[name] = text(name === "Subject" ? "_subject" : name, max); // the page's name for it
      if (must && !fields[name]) return refuse(`Please fill in: ${name}`);
    }
    const contact = text("Reply to", 150).replace(/\s+/g, " ");
    if (!contact) return refuse("Please add your email or Instagram handle.");

    const r = { id: crypto.randomUUID(), at: Date.now(), kind, contact, fields, photoName: null, photoType: null };
    let photo = null;
    const file = form.get("attachment");
    if (file && typeof file !== "string" && file.size) {
      if (file.size > MAX_PHOTO) return refuse("That photo is over 5 MB. Please choose a smaller one.", 413);
      if (!/^image\/[\w.+-]+$/.test(file.type)) return refuse("Please attach a photo (an image file).");
      photo = await file.arrayBuffer();
      r.photoType = file.type;
      r.photoName = (file.name || "photo").replace(/[^\w.-]+/g, "-").slice(-80);
    }

    try {
      const day = await env.DB.prepare("SELECT COUNT(*) AS n FROM requests WHERE at > ?1").bind(r.at - 864e5).first();
      if (day.n >= MAX_PER_DAY) return refuse("The form is very busy today. Please message me on Instagram instead.", 429);
      await save(env, r, photo);
    } catch (e) {
      // An error here makes the page fall back to its backup way of sending.
      console.error("Saving failed:", e && e.message);
      return refuse("Couldn't save the request", 500);
    }
    // The shopper gets the answer now; the email goes out right after.
    ctx.waitUntil(deliver(env, r, photo).catch((e) => console.error("Email failed, will retry:", e && e.code, e && e.message)));
    return json({ ok: true });
  },

  async scheduled(event, env) {
    const now = Date.now();
    const { results } = await env.DB.prepare(
      "SELECT id, at, kind, contact, fields, photo_name, photo_type FROM requests WHERE sent = 0 AND at < ?1 ORDER BY at LIMIT 5"
    ).bind(now - RETRY_AFTER).all();
    for (const x of results) {
      const r = { id: x.id, at: x.at, kind: x.kind, contact: x.contact, fields: JSON.parse(x.fields), photoName: x.photo_name, photoType: x.photo_type };
      try { await deliver(env, r, await loadPhoto(env, r.id)); }
      catch (e) { console.error("Retry failed:", e && e.code, e && e.message); }
    }
    await env.DB.prepare("DELETE FROM requests WHERE sent = 1 AND at < ?1").bind(now - KEEP_DAYS * 864e5).run();
  },
};
