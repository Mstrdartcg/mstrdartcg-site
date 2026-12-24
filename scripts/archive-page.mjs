// Builds the HTML for the archive: old Japanese flyers, each side shown next to its English
// translation (site/archive/<slug>.html), and its front page (site/archive/index.html).
// No Node-only code here, so it can also be tried in a browser.
//
// One document = one file, archive/<slug>.json (all its scans together on one page):
// {
//   "slug": "example-flyer-1999",         lowercase letters, numbers and dashes
//   "draft": true,                        optional: true = not published
//   "title": "English title",             the page heading and Google title
//   "titleJa": "Japanese title as printed",
//   "section": "events",              where it is listed on the front page: an id from SECTIONS below
//   "type": "Event flyer",
//   "date": "July 1999",                  as sure as we can be; say "about 1999" if estimated
//   "sort": "1999-07",                    for the order on the front page (newest first)
//   "source": "Optional: who issued it",
//   "added": "2026-12-23",  "updated": optional, when it was last changed
//   "card": "One sentence, used on the front page and for Google.",
//   "lead": "The introduction at the top of the page.",
//   "pages": [{ "name": "Front", "summary": "What this side says",
//               "width": 800, "height": 1104, "altJa": "...", "altEn": "...",
//               "driveJa": "...", "driveEn": "...",   Google Drive ids of the full-size scans (for the downloads)
//               "text": [{ "heading": "...", "ja": "Original", "en": "Translation", "note": "Optional: unsure bits" }] }],
//   "related": ["840223773559"],          item numbers to show first, while they are for sale
//   "relatedWords": ["battle road"]       words to look for in listing titles when those have sold
// }
// Scans in site/archive/img/, 800 px wide: <slug>-<page>-japanese.jpg, the same for -english, and <slug>-thumb.jpg
// (<page> is the page name in lowercase with dashes: front, inside-1, back).
// The full-size scans are NOT in this repo (they would fill it up). They are in the public Google Drive folder
// "MSTRDARTCG Media Archive", with children's names and faces blurred like the ones here.
// All of these are made by tools\export-site.ps1 in the archive-mockup folder in OneDrive.

import { SITE, itemPath, sitePrice } from "./item-page.mjs";

const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const short = (s, max) => s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : s;

export const archivePath = (e) => `/archive/${e.slug}.html`;
const pageId = (p) => p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const scan = (e, p, lang) => `/archive/img/${e.slug}-${pageId(p)}-${lang}.jpg`;
const driveView = (id) => `https://drive.google.com/file/d/${id}/view`;
const driveDownload = (id) => `https://drive.google.com/uc?export=download&id=${id}`;
const thumb = (e) => `/archive/img/${e.slug}-thumb.jpg`;

// Every scan of a document, for the page's data block and the sitemap
export const archiveImages = (e) => e.pages.flatMap((p) => ["japanese", "english"].map((lang) => ({
  path: scan(e, p, lang), lang: lang === "japanese" ? "ja" : "en", width: p.width, height: p.height,
  caption: `${e.title}, ${p.name.toLowerCase()}, ${lang === "japanese" ? "original Japanese" : "English translation"}`,
})));

// The groups on the front page, in this order. "years": true = small cards grouped by year, for a long series.
// "drop" is cut from the start of the titles on those small cards.
const SECTIONS = [
  { id: "card-game", name: "Card Game Flyers & Posters" },
  { id: "video-games", name: "Video Games" },
  { id: "events", name: "Events & Rallies" },
  { id: "movies-toys", name: "Movies & Toys" },
  { id: "players-news", name: "Players News", years: true, drop: "Pokémon Card Game Players News, ",
    intro: "The newsletter for members of the Pokémon Card Game Players club." },
];
const inSection = (entries, id) => entries.filter((x) => x.section === id);

// Lists what is wrong with an entry (empty = fine)
export function entryProblems(e) {
  const out = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e?.slug || "") || e.slug === "index") out.push("bad slug");
  for (const k of ["title", "date", "sort", "added", "card", "lead"]) if (!e?.[k]) out.push(`no ${k}`);
  if (!SECTIONS.some((s) => s.id === e?.section)) out.push(`section must be one of: ${SECTIONS.map((s) => s.id).join(", ")}`);
  if (!e?.pages?.length) out.push("no pages");
  for (const p of e?.pages || []) {
    const at = p.name || "a page";
    if (!p.name || !p.summary || !p.altJa || !p.altEn) out.push(`${at} needs name, summary, altJa and altEn`);
    if (!(p.width > 0) || !(p.height > 0)) out.push(`${at} needs width and height`);
    for (const k of ["driveJa", "driveEn"]) if (!/^[\w-]{20,}$/.test(p[k] || "")) out.push(`${at} needs ${k} (the Google Drive id of the full-size scan)`);
    if (!p.text?.length) out.push(`${at} has no text`);
    for (const t of p.text || []) if (!t.ja || !t.en) out.push(`${at}: "${t.heading || "a text block"}" needs both ja and en`);
  }
  return out;
}

// Up to 3 items for sale: the chosen ones first, then listings whose title has one of the words
export function relatedItems(e, items) {
  const words = (e.relatedWords || []).map(plain).filter(Boolean);
  const picked = (e.related || []).map((id) => items.find((it) => String(it.id) === String(id))).filter(Boolean);
  const byWord = words.flatMap((w) => items.filter((it) => plain(it.title).includes(w)));
  return [...new Set([...picked, ...byWord])].slice(0, 3);
}

// The other way round: the documents that go with an item for sale (rules in shop-archive-links.json), up to 3
export function archiveDocsFor(it, rules, entries) {
  const title = plain(it.title);
  const hits = rules.filter((r) => (r.ids || []).includes(String(it.id)) || (r.words || []).some((g) => g.length && g.every((w) => title.includes(plain(w)))));
  const seen = new Set();
  return hits.flatMap((r) => r.docs).filter((d) => !seen.has(d.slug) && seen.add(d.slug)).slice(0, 3).flatMap((d) => {
    const e = entries.find((x) => x.slug === d.slug);
    return e ? [{ path: archivePath(e), thumb: thumb(e), title: e.title, date: e.date, note: d.note }] : [];
  });
}

function shell({ title, desc, path, image, type, ld, body, cfg, version, csp }) {
  const v = version ? `?v=${version}` : "";
  const name = cfg.siteName || "MSTRDARTCG";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)} — ${esc(name)}</title>
  <meta name="description" content="${esc(short(desc, 158))}" />
  <link rel="canonical" href="${esc(SITE + path)}" />
  <meta property="og:type" content="${type}" />
  <meta property="og:site_name" content="${esc(name)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(short(desc, 200))}" />
  <meta property="og:url" content="${esc(SITE + path)}" />
  <meta property="og:image" content="${esc(SITE + image)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="theme-color" content="#35745F" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="apple-touch-icon" href="/icon-192.png" />
  <link rel="stylesheet" href="/styles.css${v}" />
  <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/bebas-neue-latin.woff2" as="font" type="font/woff2" crossorigin />
  <script src="/config.js${v}"></script>
  <script src="/ig-note.js${v}" defer></script>
  <script src="/analytics.js${v}" defer></script>
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
</head>
<body>
  <header class="top">
    <div class="wrap top-inner">
      <a class="brand" href="/"><span>${esc(name)}</span></a>
      <nav class="links"><a class="pill" href="/" style="display:inline-block"><span class="arr" aria-hidden="true"></span>Back to shop</a></nav>
    </div>
  </header>

${body}

  <footer class="foot">
    <div class="wrap">
      <p>Archive scans are shown for reference and collecting history. Rights stay with their original owners. If you own the rights to something here and want it removed, <a href="https://ig.me/m/${esc(cfg.instagramHandle)}" target="_blank" rel="noopener">message me</a>.</p>
      <p><a href="/">${esc(name)} Home</a> · <a href="/archive/">Archive</a> · <a href="/drop.html">Stock Drop</a> · <a href="/about.html">About</a> · <a href="/faq.html">FAQ</a> · <a href="/privacy.html">Privacy Notice</a> · <a href="/terms.html">Terms of Sale</a></p>
      <p class="foot-tm">Pok&eacute;mon and related names are trademarks of Nintendo, Creatures Inc. and GAME FREAK inc. ${esc(name)} is an independent seller and is not affiliated with or endorsed by them.</p>
    </div>
  </footer>
</body>
</html>
`;
}

const NUMBER = { 1: "one", 2: "two", 3: "three", 4: "four" };
function pageCount(e) {
  const inside = e.pages.filter((p) => /^inside/i.test(p.name)).length;
  if (e.pages.length === 1) return "1";
  // An unnumbered "Inside" is one scan of both inside pages
  const names = e.pages.map((p) => p.name.toLowerCase());
  const main = names.includes("poster") ? `${names.includes("inside") ? "front, inside spread" : "front"} and poster`
    : names.includes("inside") ? "front, inside spread and back"
    : inside ? `front, ${NUMBER[inside] || inside} inside page${inside === 1 ? "" : "s"} and back` : "front and back";
  return `${e.pages.length} (${main}${e.pages.some((p) => /^insert/i.test(p.name)) ? ", plus an insert" : ""})`;
}

export function renderArchivePage(e, items, opts) {
  const { cfg } = opts;
  const money = (n, cur) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD" }).format(n);
  const facts = [["Type", e.type], ["Date", e.date], ["Issued by", e.source], ["Pages", pageCount(e)]].filter(([, x]) => x);
  const related = relatedItems(e, items);
  const title = `${e.title} (Japan), Translated`;
  const desc = `${e.card} With English translation.`;
  const org = { "@type": "Organization", name: cfg.siteName || "MSTRDARTCG", url: SITE + "/" };
  const ld = {
    "@context": "https://schema.org", "@type": "Article",
    headline: title, description: desc, inLanguage: "en",
    datePublished: e.added, dateModified: e.updated || e.added,
    author: org, publisher: org, mainEntityOfPage: SITE + archivePath(e),
    image: archiveImages(e).map((im) => ({
      "@type": "ImageObject", contentUrl: SITE + im.path, caption: im.caption, inLanguage: im.lang, width: im.width, height: im.height,
    })),
  };
  const figure = (p, lang, first) => {
    const ja = lang === "japanese";
    const id = ja ? p.driveJa : p.driveEn;
    const which = `${e.title}, ${p.name.toLowerCase()}`;
    return `<figure>
          <figcaption>${ja ? "Original Japanese<span>Tap to enlarge</span>" : "English translation<span>Tap to enlarge</span>"}</figcaption>
          <a href="${driveView(id)}" target="_blank" rel="noopener"><img src="${scan(e, p, lang)}" width="${p.width}" height="${p.height}"${first ? "" : ' loading="lazy"'} alt="${esc(ja ? p.altJa : p.altEn)}" /></a>
          <a class="btn arc-dl" href="${esc(driveDownload(id))}" rel="noopener" aria-label="${esc(`Download ${ja ? "original" : "English"}: ${which}`)}">Download ${ja ? "original" : "English"}</a>
        </figure>`;
  };
  // The documents before and after this one in its section, in the order of the front page (newest first)
  const section = SECTIONS.find((s) => s.id === e.section);
  const group = inSection(opts.entries || [], e.section);
  const at = group.findIndex((x) => x.slug === e.slug);
  const step = (x, label, rel) => x ? `<a href="${archivePath(x)}" rel="${rel}"><span>${label}</span>${esc(x.title)}</a>` : "";
  const newer = at > 0 ? group[at - 1] : null;
  const older = at >= 0 ? group[at + 1] : null;
  const body = `  <main class="wrap arc-page">
    <p class="arc-crumb"><a href="/archive/"><span class="arr" aria-hidden="true"></span>Media Archive</a> <span aria-hidden="true">/</span> <a href="/archive/#${section.id}">${esc(section.name)}</a></p>
    <h1 class="arc-title">${esc(e.title)}</h1>
    ${e.titleJa ? `<p class="arc-ja-title" lang="ja">${esc(e.titleJa)}</p>` : ""}
    <p class="arc-lead">${esc(e.lead)}</p>
    <dl class="arc-facts">${facts.map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join("")}</dl>
    <nav class="arc-jump" aria-label="Pages in this document">${e.pages.map((p) => `<a href="#${pageId(p)}">${esc(p.name)}</a>`).join("")}</nav>
${e.pages.map((p, i) => `
    <section class="arc-sheet" id="${pageId(p)}">
      <h2>${esc(p.name)}</h2>
      <div class="arc-pair">
        ${figure(p, "japanese", !i)}
        ${figure(p, "english", !i)}
      </div>
      <p>${esc(p.summary)}</p>
      <details>
        <summary>Read the full text in Japanese and English</summary>
        ${p.text.map((t) => `<div class="arc-row">${t.heading ? `<h3>${esc(t.heading)}</h3>` : ""}<p lang="ja">${esc(t.ja)}</p><p>${esc(t.en)}</p>${t.note ? `<p class="arc-unsure">Translation note: ${esc(t.note)}</p>` : ""}</div>`).join("\n        ")}
      </details>
    </section>`).join("\n")}
    ${newer || older ? `<nav class="arc-steps" aria-label="${esc(`More in ${section.name}`)}">${step(newer, '<span class="arr" aria-hidden="true"></span>Newer', "prev")}${step(older, 'Older<span class="arr arr-r" aria-hidden="true"></span>', "next")}</nav>` : ""}
    ${related.length ? `
    <h2 class="about-sub">Related items in the shop</h2>
    <ul class="arc-list">${related.map((it) => `
      <li><a href="${esc(itemPath(it))}">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy" />` : ""}<strong>${esc(it.title)}</strong><span class="price">${esc(money(sitePrice(it, cfg), it.currency))}</span></a></li>`).join("")}
    </ul>` : ""}
  </main>`;
  return shell({ ...opts, title, desc, path: archivePath(e), image: scan(e, e.pages[0], "japanese"), type: "article", ld, body });
}

export function renderArchiveIndex(entries, opts) {
  const desc = "Scans of vintage Japanese Pokémon flyers, posters, event leaflets and Players News issues, with English translations beside the originals.";
  const title = "Japanese Pokémon Media Archive";
  const ld = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: title, description: desc, url: SITE + "/archive/",
    hasPart: entries.map((e) => ({ "@type": "Article", headline: e.title, url: SITE + archivePath(e) })),
  };
  const card = (e) => `
      <li><a href="${archivePath(e)}"><img src="${thumb(e)}" alt="${esc(`Front of ${e.title}`)}" loading="lazy" /><span class="arc-count">${e.pages.length} page${e.pages.length === 1 ? "" : "s"}</span><strong>${esc(e.title)}</strong><span class="arc-date">${esc(e.date)}</span><span class="arc-sum">${esc(e.card)}</span></a></li>`;
  const small = (e, s) => `
      <li><a href="${archivePath(e)}"><img src="${thumb(e)}" alt="${esc(`Front of ${e.title}`)}" loading="lazy" /><strong>${esc(s.drop && e.title.startsWith(s.drop) ? e.title.slice(s.drop.length) : e.title)}</strong><span class="arc-date">${esc(e.date)}</span></a></li>`;
  const shown = SECTIONS.map((s) => ({ ...s, list: inSection(entries, s.id) })).filter((s) => s.list.length);
  const lists = (s) => s.years
    ? [...new Set(s.list.map((e) => e.sort.slice(0, 4)))].map((year) => `
    <h3 class="arc-year">${year}</h3>
    <ul class="arc-list arc-small">${s.list.filter((e) => e.sort.startsWith(year)).map((e) => small(e, s)).join("")}
    </ul>`).join("")
    : `
    <ul class="arc-list">${s.list.map(card).join("")}
    </ul>`;
  const body = `  <main class="wrap arc-page">
    <h1 class="arc-title">${title}</h1>
    <p class="arc-intro">Original Japanese Pokémon flyers, posters and other printed items from my collection, scanned and translated into English. Each document has its own page, with every side shown next to its translation.</p>
    <nav class="arc-tabs" aria-label="Archive sections">${shown.map((s) => `<a href="#${s.id}">${esc(s.name)} <span>${s.list.length}</span></a>`).join("")}</nav>
${shown.map((s) => `
    <section class="arc-group" id="${s.id}">
    <h2>${esc(s.name)}</h2>${s.intro ? `
    <p>${esc(s.intro)}</p>` : ""}${lists(s)}
    </section>`).join("\n")}
  </main>`;
  return shell({ ...opts, title: `${title}, Translated`, desc, path: "/archive/", image: "/og-image.jpg", type: "website", ld, body });
}
