// Pulls every active listing for one eBay seller using eBay's official
// Browse API and writes site/listings.js for the website.
//
// Runs automatically on GitHub (see .github/workflows/update-site.yml).
// Needs these secrets: EBAY_CLIENT_ID, EBAY_CLIENT_SECRET
// Optional: EBAY_SELLER (defaults to mstrdartcg)

import { writeFile } from "node:fs/promises";

const CLIENT_ID = process.env.EBAY_CLIENT_ID;
const CLIENT_SECRET = process.env.EBAY_CLIENT_SECRET;
const SELLER = process.env.EBAY_SELLER || "mstrdartcg";
const MARKETPLACE = "EBAY_US";
const OUT = new URL("../site/listings.js", import.meta.url);
const API = "https://api.ebay.com";

// The Browse API search needs a category, so we search every top-level
// eBay category for this seller's items and merge the results.
const TOP_CATEGORIES = [
  "20081", "550", "2984", "267", "12576", "625", "15032", "11450", "11116", "1",
  "58058", "293", "14339", "237", "11232", "6000", "45100", "172008", "26395",
  "11700", "281", "11233", "619", "1281", "870", "10542", "316", "888", "64482",
  "260", "1305", "220", "3252", "1249", "99",
];

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.warn("No eBay API keys set (EBAY_CLIENT_ID / EBAY_CLIENT_SECRET). Keeping existing listings.");
  process.exit(0);
}

// fetch, but a dropped connection, "slow down" (429) or eBay server error is tried again
// (4 tries in all): one hiccup used to stop the whole publish run.
async function fetchRetry(url, options) {
  for (let attempt = 1; ; attempt++) {
    let res = null, error = null;
    try { res = await fetch(url, options); } catch (e) { error = e; }
    if (res && res.status !== 429 && res.status < 500) return res;
    if (attempt >= 4) { if (res) return res; throw error; }
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

async function getToken() {
  const res = await fetchRetry(`${API}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64"),
    },
    body: "grant_type=client_credentials&scope=" + encodeURIComponent("https://api.ebay.com/oauth/api_scope"),
  });
  if (!res.ok) throw new Error(`eBay login failed (${res.status}): ${await res.text()}`);
  return (await res.json()).access_token;
}

async function api(token, path) {
  const res = await fetchRetry(API + path, {
    headers: { Authorization: `Bearer ${token}`, "X-EBAY-C-MARKETPLACE-ID": MARKETPLACE },
  });
  if (res.ok) return res.json();
  throw new Error(`eBay API ${res.status} for ${path}: ${await res.text()}`);
}

// Turns a numeric code like &#233; into its letter (é); leaves bad ones as they were.
function safeChar(code, fallback) {
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code) : fallback;
}

function htmlToText(html = "") {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => safeChar(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d) => safeChar(parseInt(d, 10), m))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&") // last, so "&amp;lt;" stays the text "&lt;"
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim()
    .slice(0, 4000);
}

const bigImage = (url) => (url ? url.replace(/s-l\d+\./, "s-l1600.") : url);

async function main() {
  const token = await getToken();
  const summaries = new Map();

  for (const cat of TOP_CATEGORIES) {
    for (let offset = 0; offset < 10000; offset += 200) {
      const q = `/buy/browse/v1/item_summary/search?category_ids=${cat}` +
        `&filter=${encodeURIComponent(`sellers:{${SELLER}}`)}&limit=200&offset=${offset}`;
      const page = await api(token, q);
      for (const s of page.itemSummaries || []) summaries.set(s.itemId, s);
      if (!page.next || !(page.itemSummaries || []).length) break;
    }
  }
  console.log(`Found ${summaries.size} listings for ${SELLER}.`);

  const items = [];
  for (const s of summaries.values()) {
    let d = null;
    // Listings with variations can't be fetched one-by-one; use the summary.
    if (!s.itemGroupType) {
      try { d = await api(token, `/buy/browse/v1/item/${encodeURIComponent(s.itemId)}`); }
      catch (e) { console.warn(`Could not load details for ${s.itemId}: ${e.message}`); }
    }
    const price = d?.price || s.price;
    if (!price) continue;
    const mainImg = d?.image?.imageUrl || s.image?.imageUrl || s.thumbnailImages?.[0]?.imageUrl;
    const extra = (d?.additionalImages || s.additionalImages || []).map((i) => i.imageUrl);
    items.push({
      id: s.legacyItemId || s.itemId,
      title: d?.title || s.title,
      ebayPrice: Number(price.value),
      currency: price.currency || "USD",
      condition: d?.condition || s.condition || "",
      url: d?.itemWebUrl || s.itemWebUrl,
      image: bigImage(mainImg),
      images: [mainImg, ...extra].filter(Boolean).map(bigImage),
      description: htmlToText(d?.description || d?.shortDescription || s.shortDescription || ""),
      listedAt: s.itemCreationDate || d?.itemCreationDate || "",
      // eBay's category path, e.g. "Toys & Hobbies|Collectible Card Games|CCG Individual Cards"
      category: d?.categoryPath || (s.categories || []).map((c) => c.categoryName).reverse().join("|") || "",
      // Item specifics (Language, Set, Grade, Franchise...) as { name: value }
      aspects: Object.fromEntries((d?.localizedAspects || []).map((a) => [a.name, a.value])),
    });
  }

  // The seller's eBay feedback comes with every search result: keep the highest score
  // seen (all results should agree). The home page trust badge reads this.
  let feedback = null;
  for (const s of summaries.values()) {
    const score = Number(s.seller?.feedbackScore), pct = Number(s.seller?.feedbackPercentage);
    if (Number.isFinite(score) && score > 0 && Number.isFinite(pct) && (!feedback || score > feedback.ratings)) {
      feedback = { percent: Math.round(pct * 10) / 10, ratings: score };
    }
  }
  console.log(feedback ? `eBay feedback: ${feedback.percent}% positive, score ${feedback.ratings}.` : "No eBay feedback numbers in the results.");

  const out = { updatedAt: new Date().toISOString(), seller: SELLER, feedback, items };
  await writeFile(OUT, "// Generated automatically from eBay. Do not edit by hand.\nwindow.LISTINGS = " + JSON.stringify(out, null, 1) + ";\n");
  console.log(`Wrote ${items.length} items to site/listings.js`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
