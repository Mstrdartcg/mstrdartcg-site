// Pinterest pins and RSS feeds.
// Runs on GitHub after the item pages are built (see .github/workflows/update-site.yml).
//
// For every Pokémon item that is "released" (see below) it draws a 1000x1500 pin image
// (site/pins/<id>.jpg) with headless Chrome, and writes one RSS feed per Pinterest board
// (site/pins/feed-<board>.xml). Each feed is connected once in Pinterest
// (Settings > Bulk create Pins > Auto-publish), and Pinterest then pins new feed items
// by itself, about once a day. Nothing here posts to Pinterest directly.
//
// Pacing: items listed on or after START appear in the feeds right away. Older items
// (the backlog) are released BACKLOG_PER_DAY a day, newest first, so Pinterest doesn't
// get every old item at once.
//
// The pin design matches the local pin maker (OneDrive tools\pin-maker.ps1): keep both in step.
// Rebuilt every run and not saved in the repo.

import { readFile, writeFile, mkdir, rm, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import vm from "node:vm";
import { SITE, itemPath, sitePrice } from "./item-page.mjs";

const START = "2026-12-21";
const BACKLOG_PER_DAY = 5;
const FEED_MAX = 50;
const DAY = 86400000;

export const BOARDS = [
  { slug: "magazines", name: "Japanese Pokémon Magazines" },
  { slug: "cards", name: "Pokémon Promo, Graded & Vintage Cards" },
  { slug: "banners", name: "Pokémon Banners & Store Displays" },
  { slug: "collectibles", name: "Japanese Pokémon Collectibles" },
];

export function isPokemon(it) {
  return /pok[eé]mon|pikachu/i.test(it.title || "") || /Collectible Card Games/.test(it.category || "");
}

export function boardFor(it) {
  const t = (it.title || "").toLowerCase();
  if (/\b(psa|cgc|bgs)\b/.test(t)) return "cards";
  if (/magazine|appendix|trainers vol|corocoro|famitsu/.test(t)) return "magazines";
  if (/banner|poster|art board|display|standee/.test(t)) return "banners";
  if (/promo/.test(t) || /Collectible Card Games/.test(it.category || "")) return "cards";
  return "collectibles";
}

// When each item may appear in the feeds (ms). Backlog: START + floor(k / BACKLOG_PER_DAY) days.
export function releaseTimes(items) {
  const start = Date.parse(START + "T00:00:00Z");
  const out = new Map();
  const backlog = items.filter((it) => !(Date.parse(it.listedAt) >= start))
    .sort((a, b) => String(b.listedAt).localeCompare(String(a.listedAt)));
  // Each board's newest backlog item comes out on day one, so no feed starts empty
  // (Pinterest won't connect an empty feed). The rest follow BACKLOG_PER_DAY a day.
  const seeded = new Set();
  const rest = [];
  for (const it of backlog) {
    const b = boardFor(it);
    if (seeded.has(b)) rest.push(it);
    else { seeded.add(b); out.set(String(it.id), start); }
  }
  rest.forEach((it, k) => out.set(String(it.id), start + Math.floor(k / BACKLOG_PER_DAY) * DAY));
  for (const it of items) if (!out.has(String(it.id))) out.set(String(it.id), Date.parse(it.listedAt));
  return out;
}

export const pinTitle = (it) => String(it.title).replace(/\bPokemon\b/g, "Pokémon").replace(/\s+/g, " ").trim().slice(0, 100).trim();

export function pinDescription(it, price) {
  let d = String(it.description || "").replace(/any questions,? please ask\.?/gi, "").replace(/\s+/g, " ").trim();
  if (d.length > 330) {
    const cut = d.slice(0, 330), dot = cut.lastIndexOf(". ");
    d = dot > 120 ? cut.slice(0, dot + 1) : cut.trim() + "…";
  }
  d = d.replace(/\bPokemon\b/g, "Pokémon");
  if (d && !/[.!?…]$/.test(d)) d += ".";
  return `${d} $${price.toLocaleString("en-US")} at mstrdartcg.com. Rare Pokémon from Japan.`.trim();
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function pinHtml({ title, price, photo, logo, bebas, inter }) {
  const size = title.length <= 36 ? 60 : title.length <= 64 ? 50 : 43;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Bebas;src:url(${bebas}) format("woff2")}
@font-face{font-family:Inter;src:url(${inter}) format("woff2");font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1000px;height:1500px;overflow:hidden;background:#111113}
.photo{position:absolute;left:0;top:0;width:1000px;height:1060px;overflow:hidden;background:#1b1f1e}
.blur{position:absolute;left:-60px;top:-60px;width:1120px;height:1180px;object-fit:cover;filter:blur(40px) brightness(.55)}
.main{position:absolute;left:28px;top:28px;width:944px;height:1004px;object-fit:contain;filter:drop-shadow(0 10px 28px rgba(0,0,0,.55))}
.band{position:absolute;left:0;top:1060px;width:1000px;height:432px;background:#367665;border-top:8px solid #111113}
.edge{position:absolute;left:0;bottom:0;width:1000px;height:8px;background:#111113}
.left{position:absolute;left:44px;top:30px;bottom:34px;width:560px;display:flex;flex-direction:column;justify-content:space-between}
.title{font-family:Bebas;font-size:${size}px;line-height:1.02;letter-spacing:1.5px;color:#ffe866;
  -webkit-text-stroke:2px #111113;paint-order:stroke fill;text-shadow:3px 3px 0 #111113;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;max-height:calc(${size}px * 1.02 * 3 + 4px)}
.pill{align-self:flex-start;font-family:Inter;font-weight:900;font-size:76px;line-height:1;color:#111113;background:#ffe866;border:5px solid #111113;border-radius:22px;padding:10px 30px 14px;box-shadow:6px 6px 0 #111113;letter-spacing:-1px}
.url{align-self:flex-start;font-family:Bebas;font-size:50px;line-height:1;letter-spacing:2.5px;color:#ffe866;background:#111113;border-radius:14px;padding:12px 22px 8px}
.logo{position:absolute;right:22px;top:16px;width:390px;height:390px;filter:drop-shadow(0 6px 8px rgba(0,0,0,.4))}
</style></head><body>
<div class="photo"><img class="blur" src="${photo}" alt=""><img class="main" src="${photo}" alt=""></div>
<div class="band"><div class="left"><div class="title">${esc(title)}</div>
<div class="pill">$${price.toLocaleString("en-US")}</div><div class="url">www.mstrdartcg.com</div></div>
<img class="logo" src="${logo}" alt=""></div><div class="edge"></div>
</body></html>`;
}

export function renderFeed(board, entries) {
  const items = entries.map((e) => `  <item>
   <title>${esc(e.title)}</title>
   <link>${esc(e.link)}</link>
   <description>${esc(e.description)}</description>
   <guid isPermaLink="false">mstrdartcg-pin-${esc(e.id)}</guid>
   <pubDate>${new Date(e.released).toUTCString()}</pubDate>
   <enclosure url="${esc(e.image)}" length="${e.bytes}" type="image/jpeg" />
   <media:content url="${esc(e.image)}" medium="image" type="image/jpeg" width="1000" height="1500" />
  </item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
 <channel>
  <title>MSTRDARTCG – ${esc(board.name)}</title>
  <link>${SITE}/</link>
  <description>${esc(board.name)} from MSTRDARTCG: rare Pokémon from Japan.</description>
  <language>en-us</language>
${items}
 </channel>
</rss>
`;
}

// ---- headless Chrome over the DevTools protocol (Node 22+ has WebSocket built in) ----
function findChrome() {
  const list = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"];
  return list.find((p) => p && existsSync(p));
}

async function launchChrome(profileDir) {
  const bin = findChrome();
  if (!bin) throw new Error("No Chrome found (set CHROME_PATH).");
  const linux = process.platform === "linux" ? ["--no-sandbox"] : []; // GitHub's Ubuntu blocks Chrome's sandbox; the pages are our own
  const proc = spawn(bin, [...linux, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    "--remote-debugging-port=0", `--user-data-dir=${profileDir}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome didn't start in 30 s.")), 30000);
    proc.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error(`Chrome exited (${code}).`)); });
  });
  const ws = new WebSocket(wsUrl);
  let next = 0;
  const pending = new Map(), listeners = new Set();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
    } else for (const f of listeners) f(m);
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("Couldn't connect to Chrome.")); });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
  const waitFor = (method, sessionId, ms = 30000) => new Promise((resolve, reject) => {
    const f = (m) => { if (m.method === method && m.sessionId === sessionId) { listeners.delete(f); clearTimeout(t); resolve(m.params); } };
    const t = setTimeout(() => { listeners.delete(f); reject(new Error(`${method} timed out`)); }, ms);
    listeners.add(f);
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 1500, deviceScaleFactor: 1, mobile: false }, sessionId);
  return {
    async shoot(url) {
      const loaded = waitFor("Page.loadEventFired", sessionId);
      await send("Page.navigate", { url }, sessionId);
      await loaded;
      await send("Runtime.evaluate", { awaitPromise: true, expression:
        "document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))" }, sessionId);
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 88,
        clip: { x: 0, y: 0, width: 1000, height: 1500, scale: 1 } }, sessionId);
      return Buffer.from(data, "base64");
    },
    close() { try { ws.close(); } catch (e) { /* already closed */ } proc.kill(); },
  };
}

// ---- main ----------------------------------------------------------------------
async function main() {
  const site = new URL("../site/", import.meta.url);
  const loadWindowVar = async (file, name) => {
    const ctx = { window: {} };
    vm.runInNewContext(await readFile(new URL(file, site), "utf8"), ctx);
    return ctx.window[name];
  };
  const data = (await loadWindowVar("listings.js", "LISTINGS")) || { items: [] };
  const cfg = await loadWindowVar("config.js", "SITE_CONFIG");
  const now = process.env.PINS_NOW ? Date.parse(process.env.PINS_NOW) : Date.now();

  const items = (data.items || []).filter((it) => it && it.id && it.title && it.ebayPrice && it.image && isPokemon(it));
  const release = releaseTimes(items);
  const ready = items.filter((it) => release.get(String(it.id)) <= now);

  const outDir = new URL("pins/", site);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const dataUri = async (file, mime) => `data:${mime};base64,${(await readFile(new URL(file, site))).toString("base64")}`;
  const bebas = await dataUri("fonts/bebas-neue-latin.woff2", "font/woff2");
  const inter = await dataUri("fonts/inter-latin.woff2", "font/woff2");
  const logo = pathToFileURL(fileURLToPath(new URL("logo-art.png", site))).href;

  const work = await mkdtemp(join(tmpdir(), "pins-"));
  const chrome = await launchChrome(join(work, "profile"));
  const entries = [];
  let failed = 0;
  try {
    for (const it of ready) {
      const id = String(it.id);
      try {
        const res = await fetch(it.image);
        if (!res.ok) throw new Error(`photo download ${res.status}`);
        const photoFile = join(work, `${id}.jpg`);
        await writeFile(photoFile, Buffer.from(await res.arrayBuffer()));
        const price = sitePrice(it, cfg);
        const title = pinTitle(it);
        const htmlFile = join(work, `${id}.html`);
        await writeFile(htmlFile, pinHtml({ title, price, photo: pathToFileURL(photoFile).href, logo, bebas, inter }));
        const jpg = await chrome.shoot(pathToFileURL(htmlFile).href);
        await writeFile(new URL(`${encodeURIComponent(id)}.jpg`, outDir), jpg);
        entries.push({ id, board: boardFor(it), title, description: pinDescription(it, price), link: SITE + itemPath(it),
          image: `${SITE}/pins/${encodeURIComponent(id)}.jpg`, bytes: jpg.length, released: release.get(id) });
      } catch (e) {
        failed++;
        console.log(`::warning::Pinterest pin for item ${id} wasn't made: ${e.message}`);
      }
    }
  } finally {
    chrome.close();
    await rm(work, { recursive: true, force: true }).catch(() => {});
  }

  for (const board of BOARDS) {
    const list = entries.filter((e) => e.board === board.slug).sort((a, b) => b.released - a.released).slice(0, FEED_MAX);
    await writeFile(new URL(`feed-${board.slug}.xml`, outDir), renderFeed(board, list));
    console.log(`feed-${board.slug}.xml: ${list.length} pins`);
  }
  console.log(`Pins made: ${entries.length} of ${ready.length} released (${items.length - ready.length} Pokémon items still waiting their turn).`);
  if (failed) console.log(`::warning::${failed} Pinterest pin${failed === 1 ? "" : "s"} couldn't be made this run.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
