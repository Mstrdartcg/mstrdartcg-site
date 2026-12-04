// ============================================================
//  SITE SETTINGS — edit these values, nothing else needed.
// ============================================================
window.SITE_CONFIG = {
  siteName: "MSTRDARTCG",
  tagline: "Unique and rare Pokémon cards and merchandise",

  // Website price = eBay price minus this percent.
  discountPercent: 15,

  // Your handles / links
  instagramHandle: "mstrdartcg",
  ebaySeller: "mstrdartcg",

  // How many of your latest Instagram posts the carousel shows (max 6).
  // (The Behold feed link itself lives in .github/workflows/update-site.yml)
  instagramPostCount: 5,

  // Optional: an email address buyers can use. Leave "" to hide it.
  contactEmail: "",

  // Where "Request an item" forms are emailed (via formsubmit.co).
  // This is FormSubmit's private code for the shop's Gmail inbox, so the
  // address itself never appears in the page source.
  requestEmail: "4ddc81c36873f6a0f6983e0abcea2629",

  // What the "Buy" button does:
  //   "instagram" -> opens an Instagram DM to you (default)
  //   "email"     -> opens an email to contactEmail with the item pre-filled
  buyMethod: "instagram",

  // Payment methods you accept (shown in the cart and the order steps).
  paymentMethods: ["PayPal", "Venmo", "Zelle", "Cash App", "Wise"],

  // eBay reputation shown as a trust badge (copied from your eBay profile —
  // update these numbers now and then). Set ebayFeedback: null to hide it.
  ebayFeedback: { percent: 100, ratings: 633 },

  // How many items show before the "Show more" button.
  pageSize: 24,

  // Move an item to a different shop category. Use the eBay item number
  // and one of: cards, sealed, banners, paper, games, merch, other
  //   e.g.  categoryOverrides: { "123456789012": "cards" },
  categoryOverrides: {},

  // Items listed within this many days get a "NEW" tag.
  newDays: 7,

  // Visitor stats (Cloudflare Web Analytics: no cookies, no personal data).
  // Paste the site token from Cloudflare here. Leave "" to turn stats off.
  analyticsToken: "300aebdaf3014bd8910bb92d08a5ee0a",
};
