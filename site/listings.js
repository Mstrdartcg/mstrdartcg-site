// SAMPLE DATA — this file is replaced automatically with your real eBay
// listings once the eBay sync is set up (see SETUP-GUIDE.md).
(function () {
  // Placeholder photo: a colored tile with a label, the photo's view
  // ("Front", "Back", …) and fine print in the corners so zooming in shows detail.
  const ph = (label, color, view) =>
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='800'>` +
      `<defs><pattern id='g' width='40' height='40' patternUnits='userSpaceOnUse'><path d='M40 0H0V40' fill='none' stroke='rgba(255,255,255,.12)' stroke-width='2'/></pattern></defs>` +
      `<rect width='800' height='800' fill='${color}'/><rect width='800' height='800' fill='url(#g)'/>` +
      `<rect x='40' y='40' width='720' height='720' rx='28' fill='none' stroke='rgba(255,255,255,.55)' stroke-width='6' stroke-dasharray='18 12'/>` +
      `<text x='400' y='390' font-family='sans-serif' font-weight='bold' font-size='64' fill='white' text-anchor='middle'>${label}</text>` +
      (view ? `<text x='400' y='460' font-family='sans-serif' font-size='40' fill='rgba(255,255,255,.85)' text-anchor='middle'>${view}</text>` : "") +
      `<text x='70' y='100' font-family='sans-serif' font-size='18' fill='white'>Top-left corner detail</text>` +
      `<text x='730' y='720' font-family='sans-serif' font-size='18' fill='white' text-anchor='end'>Fine print: zoom in to read this</text>` +
      `</svg>`
    );
  // a set of photos for one item: the first is the main (front) photo
  const set = (label, colors, views) => views.map((v, i) => ph(label, colors[i % colors.length], v));
  const s1 = set("Sample 1", ["#c1272d", "#8e1c21", "#a32126", "#6e1519"], ["Front", "Back", "Close-up: corner", "Close-up: seal"]);
  const s2 = set("Sample 2", ["#002b6b", "#001d49", "#0a3d8a"], ["Front", "Back", "Crimp close-up"]);
  const s3 = set("Sample 3", ["#444448", "#2f2f33", "#5a5a60", "#38383c", "#4e4e53"], ["Front", "Back", "Grade label", "Close-up: surface", "Close-up: edges"]);
  const s4 = set("Sample 4", ["#35745f", "#285a49", "#3f8670"], ["Front", "Back", "Close-up: corners"]);
  const s5 = set("Sample 5", ["#c1272d", "#8e1c21", "#a32126", "#6e1519"], ["Front", "Back", "Side", "Contents"]);
  const s6 = set("Sample 6", ["#002b6b", "#001d49", "#0a3d8a", "#00245a", "#123f80"], ["Whole lot", "Row 1", "Row 2", "Backs", "Close-up: condition"]);
  const s7 = set("Sample 7", ["#e0a800", "#b88a00", "#c99700"], ["Front", "Back", "Close-up: holo"]);
  const s8 = set("Sample 8", ["#6b2fa3", "#52237d", "#7d3bbd", "#45206a"], ["Front", "Back", "Side", "Close-up: corner"]);
  // Dates count back from today, so Sample 7 and 8 always show the "NEW"
  // tag (listed within the last 7 days) and the older samples never do.
  const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
  const item = (id, title, ebayPrice, condition, photos, description, listedAt) =>
    ({ id, title, ebayPrice, currency: "USD", condition, url: "https://www.ebay.com/usr/mstrdartcg", image: photos[0], images: photos, description, listedAt });
  window.LISTINGS = {
    updatedAt: null,
    items: [
      item("sample7", "SAMPLE — Just Listed: Full Art Trainer, Pack Fresh", 64.99, "Ungraded - Near Mint", s7, "Sample listing added today to show the NEW tag.", daysAgo(0)),
      item("sample8", "SAMPLE — Just Listed: Japanese Booster Box, Sealed", 129.99, "New", s8, "Sample listing added a few days ago to show the NEW tag.", daysAgo(3)),
      item("sample1", "SAMPLE — Holo Promo Card, Sealed in Original Packaging", 100, "New", s1, "This is sample data so you can see how the site looks.\nYour real titles, photos and descriptions will appear here automatically.", daysAgo(10)),
      item("sample2", "SAMPLE — Booster Pack, Factory Sealed", 24.99, "New", s2, "Sample description.", daysAgo(14)),
      item("sample3", "SAMPLE — Graded Card PSA 9 Mint", 185, "Graded", s3, "Sample description.", daysAgo(20)),
      item("sample4", "SAMPLE — Reverse Holo Single, Near Mint", 8.5, "Ungraded - Near Mint", s4, "Sample description.", daysAgo(25)),
      item("sample5", "SAMPLE — Elite Trainer Box", 59.99, "New", s5, "Sample description.", daysAgo(30)),
      item("sample6", "SAMPLE — Vintage Card Lot (25 cards)", 40, "Used", s6, "Sample description.", daysAgo(40))
    ]
  };
})();
