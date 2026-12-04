// Writes one page per listing (site/item/<id>.html) and a fresh
// site/sitemap.xml so Google can find every item.
// Runs on GitHub after the eBay sync (see .github/workflows/update-site.yml).
// The pages are rebuilt every run and not saved in the repo, so sold
// items' pages simply disappear.

import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import vm from "node:vm";
import { renderItemPage, renderSitemap } from "./item-page.mjs";

const site = new URL("../site/", import.meta.url);

// listings.js and config.js are browser scripts that set window.*; run them in a sandbox
async function loadWindowVar(file, name) {
  const ctx = { window: {} };
  vm.runInNewContext(await readFile(new URL(file, site), "utf8"), ctx);
  return ctx.window[name];
}

const data = (await loadWindowVar("listings.js", "LISTINGS")) || { items: [] };
const cfg = await loadWindowVar("config.js", "SITE_CONFIG");
const index = await readFile(new URL("index.html", site), "utf8");
const version = (index.match(/styles\.css\?v=(\d+)/) || [])[1] || "";

const items = (data.items || []).filter((it) => it && it.id && it.title && it.ebayPrice);
const dir = new URL("item/", site);
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
for (const it of items) {
  await writeFile(new URL(`${encodeURIComponent(String(it.id))}.html`, dir), renderItemPage(it, cfg, version));
}
await writeFile(new URL("sitemap.xml", site), renderSitemap(items));
console.log(`Wrote ${items.length} item pages and sitemap.xml`);
