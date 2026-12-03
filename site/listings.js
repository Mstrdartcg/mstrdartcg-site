// SAMPLE DATA — this file is replaced automatically with your real eBay
// listings once the eBay sync is set up (see SETUP-GUIDE.md).
(function () {
  const ph = (label, color) =>
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400' fill='${color}'/><text x='200' y='210' font-family='sans-serif' font-size='28' fill='white' text-anchor='middle'>${label}</text></svg>`
    );
  window.LISTINGS = {
    updatedAt: null,
    items: [
      { id: "sample1", title: "SAMPLE — Holo Promo Card, Sealed in Original Packaging", ebayPrice: 100, currency: "USD", condition: "New", url: "https://www.ebay.com/usr/mstrdartcg", image: ph("Sample 1", "#c1272d"), images: [ph("Sample 1", "#c1272d"), ph("Back", "#8e1c21")], description: "This is sample data so you can see how the site looks.\nYour real titles, photos and descriptions will appear here automatically.", listedAt: "2026-12-01" },
      { id: "sample2", title: "SAMPLE — Booster Pack, Factory Sealed", ebayPrice: 24.99, currency: "USD", condition: "New", url: "https://www.ebay.com/usr/mstrdartcg", image: ph("Sample 2", "#002b6b"), description: "Sample description.", listedAt: "2026-11-28" },
      { id: "sample3", title: "SAMPLE — Graded Card PSA 9 Mint", ebayPrice: 185, currency: "USD", condition: "Graded", url: "https://www.ebay.com/usr/mstrdartcg", image: ph("Sample 3", "#444448"), description: "Sample description.", listedAt: "2026-11-20" },
      { id: "sample4", title: "SAMPLE — Reverse Holo Single, Near Mint", ebayPrice: 8.5, currency: "USD", condition: "Ungraded - Near Mint", url: "https://www.ebay.com/usr/mstrdartcg", image: ph("Sample 4", "#35745f"), description: "Sample description.", listedAt: "2026-11-15" },
      { id: "sample5", title: "SAMPLE — Elite Trainer Box", ebayPrice: 59.99, currency: "USD", condition: "New", url: "https://www.ebay.com/usr/mstrdartcg", image: ph("Sample 5", "#c1272d"), description: "Sample description.", listedAt: "2026-11-10" },
      { id: "sample6", title: "SAMPLE — Vintage Card Lot (25 cards)", ebayPrice: 40, currency: "USD", condition: "Used", url: "https://www.ebay.com/usr/mstrdartcg", image: ph("Sample 6", "#002b6b"), description: "Sample description.", listedAt: "2026-11-01" }
    ]
  };
})();
