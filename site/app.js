(function () {
  const cfg = window.SITE_CONFIG;
  const data = window.LISTINGS || { items: [] };
  const items = data.items || [];
  const $ = (id) => document.getElementById(id);

  // ---------- pricing ----------
  const factor = 1 - cfg.discountPercent / 100;
  const sitePrice = (it) => Math.round(it.ebayPrice * factor * 100) / 100;
  const money = (n, cur) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD" }).format(n);

  // ---------- header / static text ----------
  document.title = cfg.siteName;
  const brand = $("brand");
  const [first, ...rest] = cfg.siteName.split(" ");
  brand.textContent = first + " ";
  const span = document.createElement("span");
  span.textContent = rest.join(" ");
  brand.appendChild(span);
  $("tagline").textContent = cfg.tagline;
  $("discount-badge").textContent = `Every item ${cfg.discountPercent}% less than on eBay`;
  $("ig-link").href = `https://www.instagram.com/${cfg.instagramHandle}/`;
  $("ebay-link").href = `https://www.ebay.com/usr/${cfg.ebaySeller}`;
  if (data.updatedAt) {
    $("updated").textContent = "Listings last updated " + new Date(data.updatedAt).toLocaleString();
  }

  // ---------- buy link ----------
  function buyLink(it) {
    const msg = `Hi! I'd like to buy "${it.title}" for ${money(sitePrice(it), it.currency)} (eBay item ${it.id}).`;
    if (cfg.buyMethod === "email" && cfg.contactEmail) {
      return {
        href: `mailto:${cfg.contactEmail}?subject=${encodeURIComponent("Purchase: " + it.title)}&body=${encodeURIComponent(msg)}`,
        label: "Buy — email me",
      };
    }
    return { href: `https://ig.me/m/${cfg.instagramHandle}`, label: "Buy — message me on Instagram", msg };
  }

  // ---------- grid ----------
  function card(it) {
    const el = document.createElement("button");
    el.className = "card";
    el.type = "button";
    const imgWrap = document.createElement("div");
    imgWrap.className = "img";
    const img = document.createElement("img");
    img.src = it.image || "";
    img.alt = it.title;
    img.loading = "lazy";
    imgWrap.appendChild(img);

    const body = document.createElement("div");
    body.className = "body";
    const t = document.createElement("div");
    t.className = "title";
    t.textContent = it.title;
    const save = document.createElement("span");
    save.className = "save";
    save.textContent = `Save ${money(it.ebayPrice - sitePrice(it), it.currency)}`;
    const prices = document.createElement("div");
    prices.className = "prices";
    prices.innerHTML = `<span class="price"></span><span class="was"></span>`;
    prices.children[0].textContent = money(sitePrice(it), it.currency);
    prices.children[1].textContent = money(it.ebayPrice, it.currency);
    body.append(t, save, prices);

    el.append(imgWrap, body);
    el.addEventListener("click", () => openItem(it));
    return el;
  }

  function render() {
    const q = $("search").value.trim().toLowerCase();
    let list = items.filter((it) => !q || it.title.toLowerCase().includes(q));
    const s = $("sort").value;
    if (s === "low") list.sort((a, b) => a.ebayPrice - b.ebayPrice);
    else if (s === "high") list.sort((a, b) => b.ebayPrice - a.ebayPrice);
    else if (s === "az") list.sort((a, b) => a.title.localeCompare(b.title));
    else list.sort((a, b) => (b.listedAt || "").localeCompare(a.listedAt || ""));

    const grid = $("grid");
    grid.replaceChildren(...list.map(card));
    $("count").textContent = `${list.length} item${list.length === 1 ? "" : "s"}`;
    $("empty").hidden = list.length > 0;
  }

  // ---------- item popup ----------
  function openItem(it) {
    const imgs = it.images && it.images.length ? it.images : [it.image];
    const main = $("m-img");
    main.src = imgs[0] || "";
    main.alt = it.title;
    const thumbs = $("m-thumbs");
    thumbs.replaceChildren();
    if (imgs.length > 1) {
      imgs.forEach((src, i) => {
        const th = document.createElement("img");
        th.src = src;
        th.alt = "";
        if (i === 0) th.className = "active";
        th.addEventListener("click", () => {
          main.src = src;
          thumbs.querySelectorAll("img").forEach((x) => x.classList.remove("active"));
          th.classList.add("active");
        });
        thumbs.appendChild(th);
      });
    }
    $("m-title").textContent = it.title;
    $("m-cond").textContent = it.condition ? "Condition: " + it.condition : "";
    $("m-price").textContent = money(sitePrice(it), it.currency);
    $("m-was").textContent = money(it.ebayPrice, it.currency) + " on eBay";
    const b = buyLink(it);
    const buy = $("m-buy");
    buy.href = b.href;
    buy.textContent = b.label;
    buy.onclick = () => {
      // Copy a ready-made message so the buyer can paste it into the DM.
      if (b.msg && navigator.clipboard) navigator.clipboard.writeText(b.msg).catch(() => {});
    };
    $("m-ebay").href = it.url;
    $("m-desc").textContent = it.description || "";
    $("modal").showModal();
  }
  $("close").addEventListener("click", () => $("modal").close());
  $("modal").addEventListener("click", (e) => { if (e.target.id === "modal") $("modal").close(); });

  $("search").addEventListener("input", render);
  $("sort").addEventListener("change", render);
  render();
})();
