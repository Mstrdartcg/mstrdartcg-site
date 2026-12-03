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
  // After you confirm FormSubmit's activation email, you can swap this for
  // the random code it gives you so your address isn't in the page source.
  requestEmail: "darienbecker@yahoo.com",

  // What the "Buy" button does:
  //   "instagram" -> opens an Instagram DM to you (default)
  //   "email"     -> opens an email to contactEmail with the item pre-filled
  buyMethod: "instagram",
};
