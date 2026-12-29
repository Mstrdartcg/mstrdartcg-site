// ============================================================
//  SITE SETTINGS — edit these values, nothing else needed.
// ============================================================
window.SITE_CONFIG = {
  siteName: "MSTRDARTCG",
  tagline: "Unique and rare Pokémon cards and merchandise",

  // Website price = eBay price minus this percent.
  discountPercent: 15,

  // Standing shop rule: website prices are rounded UP to the next whole
  // dollar after the discount (e.g. $50 on eBay -> $42.50 -> $43.00).
  // A price never ends up above the eBay price. Keep this true.
  roundUpToDollar: true,

  // Your handles / links
  instagramHandle: "mstrdartcg",
  ebaySeller: "mstrdartcg",

  // How many of your latest Instagram posts the carousel shows (max 6).
  // (The Behold feed link itself lives in .github/workflows/update-site.yml)
  instagramPostCount: 5,

  // Optional: an email address buyers can use. Leave "" to hide it.
  contactEmail: "",

  // Where the request forms are sent: the shop's Cloudflare Worker
  // "mstrdartcg-requests" (code in workers/request-worker.js).
  // Leave "" to send everything through formsubmit.co instead.
  requestUrl: "/api/request",

  // Backup if that doesn't answer: formsubmit.co.
  // This is FormSubmit's private code for the shop's Gmail inbox, so the
  // address itself never appears in the page source.
  requestEmail: "4ddc81c36873f6a0f6983e0abcea2629",

  // What the "Buy" button does:
  //   "instagram" -> opens an Instagram DM to you (default)
  //   "email"     -> opens an email to contactEmail with the item pre-filled
  buyMethod: "instagram",

  // Payment methods you accept (shown in the cart and the order steps).
  paymentMethods: ["PayPal", "Venmo", "Zelle", "Cash App", "Wise"],

  // eBay reputation shown as a trust badge. The eBay sync updates it every 4 hours
  // (listings.js "feedback"); these numbers are only used if that's missing.
  // Set ebayFeedback: null to hide the badge.
  ebayFeedback: { percent: 100, ratings: 633 },

  // How many items show before the "Show more" button.
  pageSize: 24,

  // Move an item to a different shop category. Use the eBay item number
  // and one of: cards, sealed, banners, paper, games, merch, other
  //   e.g.  categoryOverrides: { "123456789012": "cards" },
  categoryOverrides: {},

  // Latest Stock Drop: link to the Google Drive folder that holds your drop
  // albums (shared as "Anyone with the link"). Put each new drop in its own
  // folder inside it; the site shows the newest one and the old one disappears.
  // Leave "" to hide the stock drop.
  dropsFolder: "https://drive.google.com/drive/folders/1MSL_UQ7-1nj0CMnA9TEs07cBijCOfZYW",

  // Items listed within this many days get a "NEW" tag.
  newDays: 7,

  // A new stock drop gets a "NEW" tag and a homepage banner for this many days.
  dropNewDays: 14,

  // Visitor stats (Cloudflare Web Analytics: no cookies, no personal data).
  // Paste the site token from Cloudflare here. Leave "" to turn stats off.
  analyticsToken: "300aebdaf3014bd8910bb92d08a5ee0a",

  // Stock drop photo stats: the shop's Cloudflare Worker "mstrdartcg-stats"
  // (code in workers/stats-worker.js). See the counts at /stats.html.
  // Leave "" to turn photo stats off.
  statsUrl: "https://mstrdartcg-stats.mstrdartcg.workers.dev",};
