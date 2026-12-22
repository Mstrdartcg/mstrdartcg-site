// Builds the HTML for the archive: old Japanese flyers with translations and notes
// (site/archive/<slug>.html) and its front page (site/archive/index.html).
// No Node-only code here, so it can also be tried in a browser.
//
// One flyer = one file, archive/<slug>.json, with its scans in site/archive/img/:
// {
//   "slug": "1999-example-flyer",         lowercase letters, numbers and dashes
//   "draft": true,                        optional: true = not published
//   "title": "English title",             becomes the page heading and Google title
//   "titleJa": "Japanese title as printed",
//   "type": "Promo flyer",
//   "date": "July 1999",                  as sure as we can be; say "about 1999" if estimated
//   "source": "Who issued it",
//   "added": "2026-12-22",
//   "summary": "One or two sentences, used for Google and on the front page.",
//   "images": [{ "src": "1999-example-flyer-1.jpg", "alt": "What it shows", "width": 1000, "height": 1400 }],
//   "about": ["Paragraph in our own words", "..."],
//   "text": [{ "heading": "Optional", "ja": "Original", "en": "Translation", "unsure": "Optional note" }],
//   "related": ["trainers magazine", "..."]   words to look for in listing titles
// }

import { SITE, itemPath, sitePrice } from "./item-page.mjs";

const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const short = (s, max) => s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : s;

export const archivePath = (e) => `/archive/${e.slug}.html`;
const imgPath = (im) => `/archive/img/${encodeURIComponent(im.src)}`;

// Lists what is wrong with an entry (empty = fine)
export function entryProblems(e) {
  const out = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e?.slug || "") || e.slug === "index") out.push("bad slug");
  for (const k of ["title", "date", "added", "summary"]) if (!e?.[k]) out.push(`no ${k}`);
  if (!e?.images?.length) out.push("no images");
  for (const im of e?.images || []) if (!im.src || !im.alt || !(im.width > 0) || !(im.height > 0)) out.push("an image needs src, alt, width and height");
  if (!e?.about?.length) out.push("no write-up (about)");
  for (const t of e?.text || []) if (!t.ja || !t.en) out.push("a text block needs both ja and en");
  return out;
}

// Items for sale whose title contains one of the entry's "related" phrases (up to 4)
export function relatedItems(e, items) {
  const words = (e.related || []).map(plain).filter(Boolean);
  return items.filter((it) => words.some((w) => plain(it.title).includes(w))).slice(0, 4);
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
      <nav class="links"><a class="pill" href="/" style="display:inline-block">← Back to shop</a></nav>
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

export function renderArchivePage(e, items, opts) {
  const { cfg } = opts;
  const money = (n, cur) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD" }).format(n);
  const facts = [["Type", e.type], ["Date", e.date], ["Issued by", e.source]].filter(([, x]) => x);
  const related = relatedItems(e, items);
  const org = { "@type": "Organization", name: cfg.siteName || "MSTRDARTCG", url: SITE + "/" };
  const ld = {
    "@context": "https://schema.org", "@type": "Article",
    headline: e.title, description: e.summary, inLanguage: "en",
    image: e.images.map((im) => SITE + imgPath(im)),
    datePublished: e.added, dateModified: e.updated || e.added,
    author: org, publisher: org, mainEntityOfPage: SITE + archivePath(e),
  };
  const body = `  <main class="wrap arc-page">
    <p class="arc-crumb"><a href="/archive/">Archive</a></p>
    <h1 class="arc-title">${esc(e.title)}</h1>
    ${e.titleJa ? `<p class="arc-ja-title" lang="ja">${esc(e.titleJa)}</p>` : ""}
    <div class="arc-grid">
      <div class="arc-scans">
        ${e.images.map((im, i) => `<a href="${esc(imgPath(im))}"><img src="${esc(imgPath(im))}" alt="${esc(im.alt)}" width="${im.width}" height="${im.height}"${i ? ' loading="lazy"' : ""} /></a>`).join("\n        ")}
      </div>
      <div class="arc-body">
        <dl class="arc-facts">${facts.map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join("")}</dl>
        <h2 class="about-sub">About this piece</h2>
        ${e.about.map((p) => `<p>${esc(p)}</p>`).join("\n        ")}
        ${e.text?.length ? `<h2 class="about-sub">Original text and translation</h2>
        ${e.text.map((t) => `<section class="arc-text">
          ${t.heading ? `<h3>${esc(t.heading)}</h3>` : ""}
          <p class="arc-ja" lang="ja">${esc(t.ja)}</p>
          <p class="arc-en">${esc(t.en)}</p>
          ${t.unsure ? `<p class="arc-unsure">Translation note: ${esc(t.unsure)}</p>` : ""}
        </section>`).join("\n        ")}` : ""}
      </div>
    </div>
    ${related.length ? `<h2 class="about-sub">Related items in the shop</h2>
    <ul class="arc-list">${related.map((it) => `
      <li><a href="${esc(itemPath(it))}">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy" />` : ""}<strong>${esc(it.title)}</strong><span class="price">${esc(money(sitePrice(it, cfg), it.currency))}</span></a></li>`).join("")}
    </ul>` : ""}
  </main>`;
  return shell({ ...opts, title: e.title, desc: e.summary, path: archivePath(e), image: imgPath(e.images[0]), type: "article", ld, body });
}

export function renderArchiveIndex(entries, opts) {
  const desc = "Scans of vintage Japanese Pokémon flyers with English translations and notes on what they are, when they came out and the cards they show.";
  const title = "Japanese Pokémon Flyer Archive";
  const ld = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: title, description: desc, url: SITE + "/archive/",
    hasPart: entries.map((e) => ({ "@type": "Article", headline: e.title, url: SITE + archivePath(e) })),
  };
  const body = `  <main class="wrap arc-page">
    <h1 class="arc-title">${title}</h1>
    <p class="arc-intro">Original Japanese Pokémon flyers from my collection, scanned and translated into English, with notes on what each one is and the cards or events it covers.</p>
    <ul class="arc-list">${entries.map((e) => `
      <li><a href="${esc(archivePath(e))}"><img src="${esc(imgPath(e.images[0]))}" alt="${esc(e.images[0].alt)}" loading="lazy" /><strong>${esc(e.title)}</strong><span class="arc-date">${esc(e.date)}</span><span class="arc-sum">${esc(e.summary)}</span></a></li>`).join("")}
    </ul>
  </main>`;
  return shell({ ...opts, title, desc, path: "/archive/", image: "/og-image.jpg", type: "website", ld, body });
}
