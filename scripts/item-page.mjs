// Builds the HTML for one item's own page (site/item/<id>.html) and the
// sitemap. No Node-only code here, so it can also be tried in a browser.

export const SITE = "https://www.mstrdartcg.com";

const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const itemPath = (it) => `/item/${encodeURIComponent(String(it.id))}.html`;

// Rule (config roundUpToDollar): round UP to the next whole dollar, but
// never above the eBay price. Keep in step with sitePrice in site/app.js.
export function sitePrice(it, cfg) {
  const p = Math.round(it.ebayPrice * (1 - cfg.discountPercent / 100) * 100) / 100;
  return cfg.roundUpToDollar === false ? p : Math.min(Math.ceil(p), it.ebayPrice);
}

const money = (n, cur) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD" }).format(n);

function schemaCondition(cond = "") {
  if (/^(brand )?new\b/i.test(cond.trim())) return "https://schema.org/NewCondition";
  if (/refurb/i.test(cond)) return "https://schema.org/RefurbishedCondition";
  return "https://schema.org/UsedCondition";
}

function shortText(s, max) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : s;
}

// Smaller copies of an eBay photo (same rule as ebayImg in site/app.js). Other photos stay as they are.
const isEbayImg = (u) => /^https:\/\/i\.ebayimg\.com\/.*\/s-l\d+\.(jpe?g|png|webp)$/i.test(u || "");
const ebayImg = (u, px) => (isEbayImg(u) ? u.replace(/\/s-l\d+\.\w+$/, `/s-l${px}.webp`) : u);
const srcset = (u) => (isEbayImg(u) ? `${ebayImg(u, 500)} 500w, ${ebayImg(u, 960)} 960w, ${u} 1600w` : "");

// docs: matching Media Archive documents, from archiveDocsFor in archive-page.mjs
export function renderItemPage(it, cfg, version, docs = []) {
  const v = version ? `?v=${version}` : "";
  const url = SITE + itemPath(it);
  const price = sitePrice(it, cfg);
  const photos = (it.images && it.images.length ? it.images : [it.image]).filter(Boolean);
  const name = cfg.siteName || "MSTRDARTCG";
  const desc = shortText(it.description, 300);
  const metaDesc = shortText(
    `${it.title}. ${money(price, it.currency)} at ${name}, ${cfg.discountPercent}% off eBay.` +
      (desc ? " " + desc : ""), 158);
  const dm = `https://ig.me/m/${cfg.instagramHandle}`;

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: it.title,
    image: photos,
    description: desc || it.title,
    sku: String(it.id),
    url,
    offers: {
      "@type": "Offer",
      price: price.toFixed(2),
      priceCurrency: it.currency || "USD",
      availability: "https://schema.org/InStock",
      itemCondition: schemaCondition(it.condition),
      url,
      seller: { "@type": "Organization", name, url: SITE + "/" },
    },
  };
  const ldJson = JSON.stringify(ld).replace(/</g, "\\u003c");

  const thumbs = photos.length > 1
    ? `<div class="ip-thumbs">${photos.map((p, i) =>
        `<button type="button" class="ip-thumb${i ? "" : " active"}" data-src="${esc(ebayImg(p, 960))}" data-srcset="${esc(srcset(p))}" aria-pressed="${!i}" aria-label="Show photo ${i + 1} of ${photos.length}"><img src="${esc(ebayImg(p, 500))}" alt="" loading="lazy" /></button>`).join("")}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https://www.mstrdartcg.com data: https://i.ebayimg.com https://behold.pictures https://lh3.googleusercontent.com; connect-src 'self' https://www.mstrdartcg.com https://mstrdartcg-stats.mstrdartcg.workers.dev https://cloudflareinsights.com; form-action 'self' https://formsubmit.co; frame-src 'none'; object-src 'none'; base-uri 'self'; manifest-src 'self'; upgrade-insecure-requests" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(it.title)} — ${esc(name)}</title>
  <meta name="description" content="${esc(metaDesc)}" />
  <link rel="canonical" href="${esc(url)}" />
  <meta property="og:type" content="product" />
  <meta property="og:site_name" content="${esc(name)}" />
  <meta property="og:title" content="${esc(it.title)}" />
  <meta property="og:description" content="${esc(`${money(price, it.currency)} at ${name} — ${cfg.discountPercent}% off eBay`)}" />
  <meta property="og:url" content="${esc(url)}" />
  ${photos[0] ? `<meta property="og:image" content="${esc(photos[0])}" />` : ""}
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
  <script src="/item.js${v}" defer></script>
  <script type="application/ld+json">${ldJson}</script>
</head>
<body>
  <header class="top">
    <div class="wrap top-inner">
      <a class="brand" href="/"><span>${esc(name)}</span></a>
      <nav class="links"><a class="pill" href="/" style="display:inline-block"><span class="arr" aria-hidden="true"></span>Back to shop</a></nav>
    </div>
  </header>

  <main class="wrap item-page">
    <div class="ip-grid">
      <div class="ip-photos">
        <div class="ip-main ph-fill" id="ip-main"${photos[0] ? ` style="--ph: url(&quot;${esc(ebayImg(photos[0], 500)).replace(/"/g, "%22")}&quot;)"` : ""}>${photos[0] ?`<img id="ip-photo" src="${esc(ebayImg(photos[0], 960))}"${isEbayImg(photos[0]) ? ` srcset="${esc(srcset(photos[0]))}" sizes="(max-width: 800px) 100vw, 560px"` : ""} alt="${esc(it.title)}" />` : ""}</div>
        ${thumbs}
      </div>
      <div class="ip-info">
        <h1 class="ip-title">${esc(it.title)}</h1>
        ${it.condition ? `<p class="ip-cond">Condition: ${esc(it.condition)}</p>` : ""}
        <div class="ip-prices">
          <span class="price">${esc(money(price, it.currency))}</span>
          <span class="was">${esc(money(it.ebayPrice, it.currency))} on eBay</span>
        </div>
        <p class="ip-save">You save ${esc(money(it.ebayPrice - price, it.currency))} buying here</p>
        ${it.description ? `<div class="desc-box"><h2 class="desc-label">Description</h2><div class="desc">${esc(it.description)}</div></div>` : ""}
        <div class="ip-actions">
          <a class="btn" href="/#item-${encodeURIComponent(String(it.id))}">Buy in the shop</a>
          <a class="btn insta" href="${esc(dm)}" target="_blank" rel="noopener">Ask about it on Instagram</a>
          <a class="btn ghost" href="${esc(it.url)}" target="_blank" rel="noopener">View on eBay</a>
        </div>
      </div>
    </div>${docs.length ? `
    <h2 class="about-sub">From the Media Archive</h2>
    <ul class="arc-list">${docs.map((d) => `
      <li><a href="${esc(d.path)}"><img src="${esc(d.thumb)}" alt="" loading="lazy" /><strong>${esc(d.title)}</strong><span class="arc-date">${esc(d.date)}</span><span class="arc-sum">${esc(d.note)}</span></a></li>`).join("")}
    </ul>` : ""}
  </main>

  <footer class="foot">
    <div class="wrap">
      <p>Items are also listed on eBay and may sell there first. Message me to confirm availability.</p>
      <p><a href="/">${esc(name)} Home</a> · <a href="/drop.html">Stock Drop</a> · <a href="/archive/">Archive</a> · <a href="/about.html">About</a> · <a href="/faq.html">FAQ</a> · <a href="/privacy.html">Privacy Notice</a> · <a href="/terms.html">Terms of Sale</a></p>
      <p class="foot-tm">Pok&eacute;mon and related names are trademarks of Nintendo, Creatures Inc. and GAME FREAK inc. ${esc(name)} is an independent seller and is not affiliated with or endorsed by them.</p>
    </div>
  </footer>
</body>
</html>
`;
}

// extra: [{ path, freq, pri, lastmod, images: [paths] }] for the archive pages; the images help Google Images find the scans
export function renderSitemap(items, extra = []) {
  const day = (s) => (s ? String(s).slice(0, 10) : "");
  const entry = (loc, freq, pri, lastmod, images = []) =>
    `  <url>\n    <loc>${esc(loc)}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ""}    <changefreq>${freq}</changefreq>\n    <priority>${pri}</priority>\n${images.map((im) => `    <image:image><image:loc>${esc(SITE + im)}</image:loc></image:image>\n`).join("")}  </url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${[
    entry(SITE + "/", "daily", "1.0"),
    entry(SITE + "/items.html", "daily", "0.9"),
    entry(SITE + "/drop.html", "weekly", "0.8"),
    entry(SITE + "/about.html", "monthly", "0.5"),
    entry(SITE + "/faq.html", "monthly", "0.5"),
    entry(SITE + "/privacy.html", "yearly", "0.2"),
    entry(SITE + "/terms.html", "yearly", "0.2"),
    ...extra.map((x) => entry(SITE + x.path, x.freq, x.pri, day(x.lastmod), x.images)),
    ...items.map((it) => entry(SITE + itemPath(it), "weekly", "0.7", day(it.listedAt))),
  ].join("\n")}
</urlset>
`;
}
