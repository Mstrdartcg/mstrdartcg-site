// Writes one page per listing (site/item/<id>.html) and a fresh
// site/sitemap.xml so Google can find every item.
// Runs on GitHub after the eBay sync (see .github/workflows/update-site.yml).
// The pages are rebuilt every run and not saved in the repo, so sold
// items' pages simply disappear.

import { readFile, readdir, writeFile, mkdir, rm } from "node:fs/promises";
import vm from "node:vm";
import { renderItemPage, renderSitemap } from "./item-page.mjs";
import { archiveDocsFor, archiveImages, archivePath, entryProblems, renderArchiveIndex, renderArchivePage } from "./archive-page.mjs";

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

// The archive (old flyers with translations): one page per archive/<slug>.json, plus a front page.
// Nothing is written while there are no finished entries. A bad entry stops the run.
const entriesDir = new URL("../archive/", import.meta.url);
const entries = [];
for (const f of (await readdir(entriesDir).catch(() => [])).filter((n) => n.endsWith(".json"))) {
  const e = JSON.parse(await readFile(new URL(f, entriesDir), "utf8"));
  if (e.draft) { console.log(`Archive: ${f} is a draft, skipped.`); continue; }
  const problems = entryProblems(e);
  if (f !== `${e.slug}.json`) problems.push("the file name and slug differ");
  if (problems.length) throw new Error(`archive/${f}: ${problems.join(", ")}`);
  entries.push(e);
}
entries.sort((a, b) => b.sort.localeCompare(a.sort) || a.slug.localeCompare(b.slug)); // newest document first

// The item pages, each with the archive documents that go with it
const { rules } = JSON.parse(await readFile(new URL("shop-archive-links.json", import.meta.url), "utf8"));
for (const d of rules.flatMap((r) => r.docs)) if (!entries.some((e) => e.slug === d.slug)) console.log(`::warning::shop-archive-links.json names "${d.slug}", which is not in the archive.`);
let linked = 0;
for (const it of items) {
  const docs = archiveDocsFor(it, rules, entries);
  if (docs.length) linked++;
  await writeFile(new URL(`${encodeURIComponent(String(it.id))}.html`, dir), renderItemPage(it, cfg, version, docs));
}
console.log(`${linked} item pages link to the archive`);

const lastChange = (e) => e.updated || e.added;
if (entries.length) {
  const out = new URL("archive/", site);
  await mkdir(out, { recursive: true });
  const csp = index.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/)[1];
  const opts = { cfg, version, csp };
  for (const e of entries) await writeFile(new URL(`${e.slug}.html`, out), renderArchivePage(e, items, { ...opts, entries }));
  await writeFile(new URL("index.html", out), renderArchiveIndex(entries, opts));
}
console.log(`Archive: ${entries.length} pages`);

await writeFile(new URL("sitemap.xml", site), renderSitemap(items, entries.length ? [
  { path: "/archive/", freq: "weekly", pri: "0.8", lastmod: entries.map(lastChange).sort().pop() },
  ...entries.map((e) => ({ path: archivePath(e), freq: "monthly", pri: "0.7", lastmod: lastChange(e), images: archiveImages(e).map((im) => im.path) })),
] : []));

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
