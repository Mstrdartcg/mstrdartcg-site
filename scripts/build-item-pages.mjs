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

// The "Individual Items" page is a copy of the home page: a script in its <head> sees the
// items.html address and shows only the shop. Only the title and address tags differ here.
const itemsTitle = `Individual Items — ${cfg.siteName || "MSTRDARTCG"}`;
const itemsPage = index
  .replace(/<title>[^<]*<\/title>/, `<title>${itemsTitle}</title>`)
  .replace(/(<link rel="canonical" href=")[^"]*(")/, "$1https://www.mstrdartcg.com/items.html$2")
  .replace(/(<meta property="og:url" content=")[^"]*(")/, "$1https://www.mstrdartcg.com/items.html$2")
  .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${itemsTitle}$2`)
  // one main heading per page: here it's the shop heading, not the (hidden) banner's
  .replace(/<h1 class="sr-only">([^<]*)<\/h1>/, '<p class="sr-only">$1</p>')
  .replace('<h2 class="section-title">Individual Items</h2>', '<h1 class="section-title">Individual Items</h1>')
  // no logo banner on this page, so don't fetch its picture early
  .replace(/\s*<!-- The banner logo[^>]*-->\s*<link rel="preload" href="logo-art\.png"[^>]*>/, "");
await writeFile(new URL("items.html", site), itemsPage);
console.log(`Wrote ${items.length} item pages, items.html and sitemap.xml`);
