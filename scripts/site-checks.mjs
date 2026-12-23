// The checks that run before the site is published (scripts/check-site.mjs runs them on GitHub).
// No Node-only code here, so it can also be tried in a browser.
//
// runChecks(files, options) -> { errors, warnings, notes }
//   files: { "index.html": "<text>", "listings.js": "<text>", "item/123.html": "<text>", ... }
//          (paths relative to site/)
//   options.previousListings: the text of listings.js as it was before this run (or "")
//   options.allowBigDrop: true to let a large fall in the listing count through
//   options.nonPokemon: stock drop search words that need no box (scripts/drop-tag-nonpokemon.txt)
//   options.expectPins: true on GitHub, where build-pins.mjs should have made the Pinterest pins
//
// errors   = something visitors would see broken: publishing stops and the live site stays as it is.
// warnings = worth a look, but the site still publishes.

import { sitePrice } from "./item-page.mjs";

// Lab and tool pages that are not part of the shop (no CSP, old version numbers),
// and the hidden GET card page, which is a copy of a separate artifact with its own policy.
const NOT_SHOP_PAGES = /^(_|logo-lab\.html$|j1ltbxj6vtwl\/)/;

// Runs a browser script that sets window.<name> and returns that value.
export function readWindowVar(code, name) {
  const window = {};
  new Function("window", code)(window);
  return window[name];
}

// The price rule, tried on fixed examples: [eBay price, expected site price]
export const PRICE_EXAMPLES = [
  [50, 43],     // 42.50 -> rounded up
  [100, 85],    // exact
  [10, 9],      // 8.50 -> 9
  [19.99, 17],  // 16.99 -> 17
  [1, 1],       // 0.85 -> 1 (equal to eBay is fine)
  [0.99, 0.99], // 0.84 -> 1 would be above eBay, so it stays at the eBay price
  [1234.56, 1050], // 1049.38 -> 1050
];

const CSP_RE = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/;

export function runChecks(files, options = {}) {
  const errors = [], warnings = [], notes = [];
  const pages = Object.keys(files).filter((f) => f.endsWith(".html") && !NOT_SHOP_PAGES.test(f));
  const scripts = Object.keys(files).filter((f) => f.endsWith(".js") && !f.includes("/") && !NOT_SHOP_PAGES.test(f));

  // ---- 1. Every script file still runs (a typo here blanks the whole page) ----
  for (const f of scripts) {
    try { new Function(files[f]); }
    catch (e) { errors.push(`${f} has a syntax error: ${e.message}`); }
  }

  const read = (file, name) => {
    if (!(file in files)) { errors.push(`${file} is missing.`); return undefined; }
    try { return readWindowVar(files[file], name); }
    catch (e) { errors.push(`${file} could not be read: ${e.message}`); return undefined; }
  };
  const cfg = read("config.js", "SITE_CONFIG") || {};
  const data = read("listings.js", "LISTINGS");

  // ---- 2. Listings from eBay ----
  const items = (data && Array.isArray(data.items)) ? data.items : [];
  if (data && !Array.isArray(data.items)) errors.push("listings.js has no items list.");
  if (data && !items.length) errors.push("listings.js has 0 items. eBay probably returned nothing; not publishing an empty shop.");

  let bad = 0;
  const seen = new Set();
  for (const it of items) {
    const problems = [];
    if (!it || !it.id) problems.push("no item number");
    if (!it?.title) problems.push("no title");
    if (!(Number.isFinite(it?.ebayPrice) && it.ebayPrice > 0)) problems.push("no price");
    if (!/^https:\/\/(www\.)?ebay\.com\//.test(it?.url || "")) problems.push("no eBay link");
    if (problems.length) { bad++; if (bad <= 5) errors.push(`Listing ${it?.id || "?"} ${problems.join(", ")}.`); continue; }
    if (!it.image) warnings.push(`Listing ${it.id} has no photo.`);
    if (seen.has(String(it.id))) warnings.push(`Listing ${it.id} appears twice.`);
    seen.add(String(it.id));
  }
  if (bad > 5) errors.push(`...and ${bad - 5} more listings with missing details.`);

  if (options.previousListings) {
    let before = null;
    try { before = (readWindowVar(options.previousListings, "LISTINGS") || {}).items?.length ?? null; } catch (e) { /* old file unreadable: skip */ }
    if (before !== null && items.length) {
      notes.push(`Listings: ${items.length} (was ${before}).`);
      if (before >= 10 && items.length < before * 0.5) {
        const msg = `Listing count fell from ${before} to ${items.length} in one run.`;
        if (options.allowBigDrop) warnings.push(msg + " Allowed because the run was started with \"allow big drop\".");
        else errors.push(msg + " If you really ended that many listings, run the workflow by hand with \"allow big drop\" ticked.");
      }
    }
  } else if (items.length) notes.push(`Listings: ${items.length}.`);

  if (data?.updatedAt) {
    const hours = (Date.now() - Date.parse(data.updatedAt)) / 36e5;
    if (hours > 26) warnings.push(`Listings were last refreshed from eBay ${Math.round(hours)} hours ago.`);
  }

  // ---- 3. Price rule: 15% off eBay, rounded UP to a whole dollar, never above eBay ----
  if (cfg.roundUpToDollar !== true) errors.push("config.js roundUpToDollar is not true. The shop rule is to round prices up to a whole dollar.");
  if (cfg.discountPercent !== 15) warnings.push(`config.js discount is ${cfg.discountPercent}% (the usual rule is 15%).`);
  const ruleCfg = { discountPercent: 15, roundUpToDollar: true };
  for (const [ebay, want] of PRICE_EXAMPLES) {
    const got = sitePrice({ ebayPrice: ebay }, ruleCfg);
    if (got !== want) errors.push(`Price rule broken: eBay $${ebay} should be $${want} on the site, got $${got}.`);
  }
  let priceBad = 0;
  for (const it of items) {
    if (!(it?.ebayPrice > 0)) continue;
    const p = sitePrice(it, cfg);
    const ok = p <= it.ebayPrice && (Number.isInteger(p) || p === it.ebayPrice || cfg.roundUpToDollar === false);
    if (!ok && ++priceBad <= 5) errors.push(`Listing ${it.id}: site price $${p} breaks the price rule (eBay $${it.ebayPrice}).`);
  }
  // app.js has its own copy of the rule for the shop grid: it must match item-page.mjs
  const app = files["app.js"] || "";
  if (!app.includes("Math.round(it.ebayPrice * factor * 100) / 100") || !app.includes("Math.min(Math.ceil(p), it.ebayPrice)")) {
    errors.push("The price rule in app.js no longer matches scripts/item-page.mjs. Keep both copies the same.");
  }

  // ---- 4. Pages: security policy, no inline scripts, links to files that exist ----
  const csps = new Map();
  const versions = new Map();
  for (const f of pages) {
    const html = files[f];
    const m = html.match(CSP_RE);
    if (!m) errors.push(`${f} has no Content Security Policy.`);
    else csps.set(m[1], [...(csps.get(m[1]) || []), f]);

    for (const tag of html.match(/<script\b[^>]*>/gi) || []) {
      if (!/\bsrc=/i.test(tag) && !/type="application\/ld\+json"/i.test(tag)) errors.push(`${f} has an inline script (blocked by the security policy).`);
    }
    for (const [, raw] of html.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
      const ref = raw.replace(/#.*$/, "");
      if (!ref || /^(https?:|mailto:|data:|tel:|javascript:|\/\/)/i.test(ref)) continue;
      const base = f.includes("/") ? f.slice(0, f.lastIndexOf("/") + 1) : "";
      const clean = ref.replace(/[?].*$/, "");
      let path = (clean.startsWith("/") ? clean.slice(1) : base + clean).replace(/(^|\/)(\.\/)+/g, "$1");
      while (/[^/]+\/\.\.\//.test(path)) path = path.replace(/[^/]+\/\.\.\//, "");
      if (path === "" || path.endsWith("/")) path += "index.html";
      const msg = `${f} links to ${ref}, which doesn't exist.`;
      if (!(path in files) && !errors.includes(msg)) errors.push(msg);
    }
    for (const [, v] of html.matchAll(/\.(?:css|js)\?v=(\d+)/g)) versions.set(v, [...(versions.get(v) || []), f]);
  }
  if (csps.size > 1) {
    const groups = [...csps.values()].map((fs) => fs.length > 3 ? `${fs.slice(0, 3).join(", ")} +${fs.length - 3} more` : fs.join(", "));
    errors.push(`Pages have different security policies (${groups.join(" | ")}). Every copy must be the same, or something stops working on some pages.`);
  }
  if (versions.size > 1) warnings.push(`Pages use different ?v= versions: ${[...versions.keys()].join(", ")}. Visitors may get an old copy of a file.`);

  // ---- 5. Item pages and sitemap (built from the listings) ----
  const good = items.filter((it) => it && it.id && it.title && it.ebayPrice);
  const itemPages = Object.keys(files).filter((f) => f.startsWith("item/") && f.endsWith(".html"));
  if (good.length && itemPages.length !== good.length) errors.push(`${itemPages.length} item pages were built for ${good.length} listings.`);
  const sitemap = files["sitemap.xml"] || "";
  const inMap = (sitemap.match(/<loc>[^<]*\/item\/[^<]*<\/loc>/g) || []).length;
  if (good.length && inMap !== good.length) errors.push(`sitemap.xml lists ${inMap} items, expected ${good.length}.`);

  // ---- 6. Instagram posts (the sync keeps the old posts if Instagram sends none) ----
  const posts = read("instagram-feed.js", "INSTAGRAM_POSTS");
  if (Array.isArray(posts)) {
    if (!posts.length) warnings.push("No Instagram posts: the Instagram section will be empty.");
    else {
      const newest = Math.max(...posts.map((p) => Date.parse(p.timestamp) || 0));
      const days = Math.round((Date.now() - newest) / 864e5);
      notes.push(`Instagram: ${posts.length} posts, newest ${days} day${days === 1 ? "" : "s"} old.`);
      if (days > 45) warnings.push(`The newest Instagram post on the site is ${days} days old. Check the Behold feed is still connected.`);
      const noPic = posts.filter((p) => !(p.sizes?.medium?.mediaUrl || p.sizes?.large?.mediaUrl)).length;
      if (noPic) warnings.push(`${noPic} Instagram post${noPic === 1 ? " has" : "s have"} no picture.`);
    }
  }

  // ---- 7. Stock drop (hidden for this run if Google Drive couldn't be read) ----
  const drop = "drop-feed.js" in files ? read("drop-feed.js", "DROP") : undefined;
  if (drop === null && cfg.dropsFolder) warnings.push("The stock drop is hidden this run (Google Drive couldn't be read, or the album is empty).");
  if (drop && Array.isArray(drop.photos)) {
    notes.push(`Stock drop "${drop.title}": ${drop.photos.length} photos.`);
    const tags = "drop-tags.js" in files ? read("drop-tags.js", "DROP_TAGS") || {} : {};
    const spots = "drop-spots.js" in files ? read("drop-spots.js", "DROP_SPOTS") || {} : {};
    // Same rule as the tagging task's gap check: every tag needs a box, unless it is on the
    // non-Pokémon word list (scripts/drop-tag-nonpokemon.txt: "banner", "seven eleven", "ash"...).
    // A form box covers its base name ("mega charizard" covers "charizard"; "ho-oh" covers "hooh").
    const nonPokemon = new Set((options.nonPokemon || []).map((w) => String(w).toLowerCase()));
    const gaps = [];
    drop.photos.forEach((p, i) => {
      const boxes = Object.keys(spots[p.id] || {}).map((b) => b.toLowerCase());
      const covered = (t) => nonPokemon.has(t) || boxes.some((b) => b === t || b.endsWith(" " + t) || (t === "hooh" && b === "ho-oh"));
      const open = (tags[p.id] || []).map((t) => String(t).toLowerCase()).filter((t) => !covered(t));
      if (open.length) gaps.push(`photo ${i + 1} (${open.join(", ")})`);
    });
    if (gaps.length) warnings.push(`${gaps.length} stock drop photo${gaps.length === 1 ? " has" : "s have"} a search tag with no box, so a search won't highlight it: ${gaps.slice(0, 10).join("; ")}${gaps.length > 10 ? "; ..." : ""}. Box it, remove the tag, or (only if it is not a Pokémon) add it to scripts/drop-tag-nonpokemon.txt.`);
    if (!nonPokemon.size) warnings.push("scripts/drop-tag-nonpokemon.txt couldn't be read, so every unboxed stock drop tag counts as missing a box.");
  }

  // ---- 8. Pinterest pin images (scripts/build-pins.mjs; not built when checks run outside GitHub) ----
  const pinsBuilt = "pins/pins.json" in files;
  if (options.expectPins && !pinsBuilt) warnings.push("The Pinterest pin images weren't built this run (see the \"Build Pinterest pins\" step). Pins already scheduled in Pinterest may be missing their picture until a run builds them.");
  else if (pinsBuilt) notes.push(`Pinterest: ${Object.keys(files).filter((f) => /^pins\/[^/]+\.jpg$/.test(f)).length} pin images.`);

  // ---- 9. Archive pages (archive/*.json -> site/archive/): section 4 already checks their links ----
  const arc = Object.keys(files).filter((f) => /^archive\/[^/]+\.html$/.test(f) && f !== "archive/index.html");
  if (arc.length) {
    notes.push(`Archive: ${arc.length} pages.`);
    for (const f of arc) {
      if (!sitemap.includes(`/${f}</loc>`)) errors.push(`sitemap.xml is missing ${f}.`);
      for (const [, set] of files[f].matchAll(/\ssrcset="([^"]*)"/g)) {
        for (const src of set.split(",").map((x) => x.trim().split(" ")[0].replace(/^\//, ""))) if (!(src in files)) errors.push(`${f} uses ${src}, which doesn't exist.`);
      }
    }
  }

  return { errors, warnings, notes };
}
