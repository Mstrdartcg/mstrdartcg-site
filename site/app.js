(function () {
  const cfg = window.SITE_CONFIG;
  const data = window.LISTINGS || { items: [] };
  const items = data.items || [];
  const byId = new Map(items.map((it) => [String(it.id), it]));
  const $ = (id) => document.getElementById(id);

  // ---------- pricing ----------
  const factor = 1 - cfg.discountPercent / 100;
  const sitePrice = (it) => Math.round(it.ebayPrice * factor * 100) / 100;
  const money = (n, cur) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD" }).format(n);

  // ---------- header / static text ----------
  const igUrl = `https://www.instagram.com/${cfg.instagramHandle}/`;
  const ebayUrl = `https://www.ebay.com/usr/${cfg.ebaySeller}`;
  const dmUrl = `https://ig.me/m/${cfg.instagramHandle}`;
  $("brand-name").textContent = cfg.siteName;
  $("tagline").textContent = cfg.tagline;
  $("discount-badge").textContent = `Every item ${cfg.discountPercent}% less than on eBay`;
  $("ig-link").href = igUrl;
  $("ebay-link").href = ebayUrl;
  $("foot-ebay").href = ebayUrl;
  if (data.updatedAt) {
    $("updated").textContent = "Listings last updated " + new Date(data.updatedAt).toLocaleString();
  }

  // ---------- small helpers ----------
  let toastTimer;
  function toast(text) {
    const t = $("toast");
    t.textContent = text;
    t.hidden = false;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove("show");
      setTimeout(() => (t.hidden = true), 250);
    }, 2200);
  }
  const copy = (text) => navigator.clipboard && navigator.clipboard.writeText(text).catch(() => {});

  // ---------- popup addresses + the Back button ----------
  // Each popup gets its own address (#item-123, #cart, #menu, #request).
  // That makes item links shareable, and the phone's Back button closes the
  // popup instead of leaving the site.
  // Rule for switching straight from one popup to another: open the new one
  // first, then close the old one.
  const itemHash = (id) => "#item-" + encodeURIComponent(id);
  // we handle scrolling ourselves; stops the page jumping when Back closes a popup
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function navOpen(hash) {
    if (location.hash === hash) return;
    if (history.state && history.state.popup) history.replaceState({ popup: true }, "", hash);
    else history.pushState({ popup: true }, "", hash);
  }
  // Called when a popup is closed with ×, Esc or a tap outside it.
  // Only acts if the address still belongs to that popup.
  function navClose(prefix) {
    if (!location.hash.startsWith(prefix)) return;
    if (history.state && history.state.popup) history.back();
    else history.replaceState(null, "", location.pathname + location.search);
  }

  // =====================================================================
  //  CART  (saved in the visitor's browser; one of each item, since
  //  listings are typically single cards)
  // =====================================================================
  const CART_KEY = "mstrdartcg-cart";
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { cart = []; }

  // Drop anything that is no longer listed (sold / ended on eBay).
  const before = cart.length;
  cart = cart.filter((id) => byId.has(String(id)));
  const removedOnLoad = before - cart.length;
  save();

  function save() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {} }
  const inCart = (id) => cart.includes(String(id));

  function addToCart(it) {
    if (inCart(it.id)) { toast("Already in your cart"); return; }
    cart.push(String(it.id));
    save();
    refreshCartUI();
    toast("Added to cart ✓");
  }
  function removeFromCart(id) {
    cart = cart.filter((x) => x !== String(id));
    save();
    refreshCartUI();
  }

  function orderMessage() {
    const lines = cart.map((id) => byId.get(id)).filter(Boolean)
      .map((it) => `• ${it.title} — ${money(sitePrice(it), it.currency)} (eBay #${it.id})`);
    const total = cart.reduce((s, id) => s + sitePrice(byId.get(id)), 0);
    return `Hi! I'd like to buy these items from mstrdartcg.com:\n${lines.join("\n")}\nTotal: ${money(total)} + shipping`;
  }

  function refreshCartUI() {
    // header badge
    const badge = $("cart-count");
    badge.textContent = cart.length;
    badge.hidden = cart.length === 0;
    $("cart-toggle").setAttribute("aria-label", `Open cart (${cart.length} item${cart.length === 1 ? "" : "s"})`);

    // list
    const list = $("cart-items");
    list.replaceChildren(...cart.map((id) => byId.get(id)).filter(Boolean).map((it) => {
      const li = document.createElement("li");
      li.className = "cart-item";
      const img = document.createElement("img");
      img.src = it.image || "";
      img.alt = "";
      const info = document.createElement("div");
      info.className = "ci-info";
      const title = document.createElement("button");
      title.type = "button";
      title.className = "ci-title";
      title.textContent = it.title;
      title.addEventListener("click", () => { openItem(it); closeCart(); });
      const price = document.createElement("div");
      price.className = "ci-price";
      price.textContent = money(sitePrice(it), it.currency);
      info.append(title, price);
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "ci-remove";
      rm.textContent = "Remove";
      rm.setAttribute("aria-label", `Remove ${it.title}`);
      rm.addEventListener("click", () => removeFromCart(it.id));
      li.append(img, info, rm);
      return li;
    }));

    const n = cart.length;
    $("cart-empty").hidden = n > 0;
    $("cart-foot").hidden = n === 0;
    const subtotal = cart.reduce((s, id) => s + sitePrice(byId.get(id)), 0);
    const ebayTotal = cart.reduce((s, id) => s + byId.get(id).ebayPrice, 0);
    $("cart-subtotal").textContent = money(subtotal);
    $("cart-savings").textContent = money(ebayTotal - subtotal);

    // send-request link
    const send = $("cart-send");
    if (cfg.buyMethod === "email" && cfg.contactEmail) {
      send.href = `mailto:${cfg.contactEmail}?subject=${encodeURIComponent("Order request")}&body=${encodeURIComponent(orderMessage())}`;
      send.textContent = "Send order request by email";
    } else {
      send.href = dmUrl;
      send.textContent = "Send order request on Instagram";
    }

    // sync every "Add to cart" button on the page
    document.querySelectorAll("[data-add-id]").forEach((b) => setAddButton(b, inCart(b.dataset.addId)));
    if (current) setAddButton($("m-add"), inCart(current.id));
  }

  function setAddButton(btn, added) {
    btn.classList.toggle("added", added);
    btn.textContent = added ? "✓ In cart" : (btn.dataset.short ? "+ Add" : "Add to cart");
  }

  // cart panel open / close
  let lastFocus = null;
  const cartIsOpen = () => $("cart").classList.contains("open");
  function openCart() {
    navOpen("#cart");
    if (cartIsOpen()) return;
    lastFocus = document.activeElement;
    $("cart").classList.add("open");
    $("cart").setAttribute("aria-hidden", "false");
    $("cart-backdrop").hidden = false;
    requestAnimationFrame(() => $("cart-backdrop").classList.add("show"));
    $("cart").focus();
  }
  function closeCart() {
    navClose("#cart");
    if (!cartIsOpen()) return;
    $("cart").classList.remove("open");
    $("cart").setAttribute("aria-hidden", "true");
    $("cart-backdrop").classList.remove("show");
    setTimeout(() => ($("cart-backdrop").hidden = true), 250);
    if (lastFocus) lastFocus.focus();
  }
  $("cart-toggle").addEventListener("click", () => openCart());
  $("cart-close").addEventListener("click", () => closeCart());
  $("cart-backdrop").addEventListener("click", () => closeCart());
  $("cart-clear").addEventListener("click", () => { cart = []; save(); refreshCartUI(); });
  $("cart-send").addEventListener("click", () => {
    copy(orderMessage());
    toast("Order copied — paste it into the Instagram message");
  });

  if (removedOnLoad > 0) {
    const note = $("cart-notice");
    note.textContent = `${removedOnLoad} item${removedOnLoad === 1 ? " was" : "s were"} removed from your cart because ${removedOnLoad === 1 ? "it's" : "they're"} no longer available.`;
    note.hidden = false;
  }

  // =====================================================================
  //  PRODUCT GRID
  // =====================================================================
  function card(it) {
    const el = document.createElement("div");
    el.className = "card";

    const open = document.createElement("button");
    open.type = "button";
    open.className = "card-open";
    open.setAttribute("aria-label", `View ${it.title}`);
    const imgWrap = document.createElement("div");
    imgWrap.className = "img";
    const img = document.createElement("img");
    img.src = it.image || "";
    img.alt = it.title;
    img.loading = "lazy";
    imgWrap.appendChild(img);
    const t = document.createElement("div");
    t.className = "title";
    t.textContent = it.title;
    open.append(imgWrap, t);
    open.addEventListener("click", () => openItem(it));

    const body = document.createElement("div");
    body.className = "body";
    const saveTag = document.createElement("span");
    saveTag.className = "save";
    saveTag.textContent = `Save ${money(it.ebayPrice - sitePrice(it), it.currency)}`;
    const row = document.createElement("div");
    row.className = "buy-row";
    const prices = document.createElement("div");
    prices.className = "prices";
    const p = document.createElement("span");
    p.className = "price";
    p.textContent = money(sitePrice(it), it.currency);
    const was = document.createElement("span");
    was.className = "was";
    was.textContent = money(it.ebayPrice, it.currency);
    prices.append(p, was);

    const add = document.createElement("button");
    add.type = "button";
    add.className = "add-btn";
    add.dataset.addId = String(it.id);
    add.dataset.short = "1";
    add.setAttribute("aria-label", `Add ${it.title} to cart`);
    setAddButton(add, inCart(it.id));
    add.addEventListener("click", () => (inCart(it.id) ? openCart() : addToCart(it)));

    row.append(prices, add);
    body.append(saveTag, row);
    el.append(open, body);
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

    $("grid").replaceChildren(...list.map(card));
    $("count").textContent = q
      ? `${list.length} result${list.length === 1 ? "" : "s"} for “${$("search").value.trim()}”`
      : `${list.length} item${list.length === 1 ? "" : "s"}`;
    $("empty").hidden = list.length > 0;
  }

  // =====================================================================
  //  SEARCH (header search icon + the search bar above the products
  //  are linked: typing in either filters the products)
  // =====================================================================
  const topSearch = $("top-search");
  const topInput = $("top-search-input");
  let scrolledForSearch = false;

  function openSearch() {
    topSearch.hidden = false;
    $("search-toggle").setAttribute("aria-expanded", "true");
    topInput.value = $("search").value;
    topInput.focus();
  }
  function closeSearch() {
    topSearch.hidden = true;
    $("search-toggle").setAttribute("aria-expanded", "false");
    scrolledForSearch = false;
  }
  $("search-toggle").addEventListener("click", () => (topSearch.hidden ? openSearch() : closeSearch()));
  // the × clears the search too, so the full list comes back
  $("search-close").addEventListener("click", () => {
    topInput.value = "";
    $("search").value = "";
    render();
    closeSearch();
  });

  topInput.addEventListener("input", () => {
    $("search").value = topInput.value;
    render();
    // bring the results into view the first time someone types
    if (!scrolledForSearch && topInput.value.trim()) {
      scrolledForSearch = true;
      const y = $("shop").getBoundingClientRect().top + window.scrollY - document.querySelector(".top").offsetHeight - 8;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  });
  topInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSearch();
    if (e.key === "Enter") topInput.blur();
  });
  $("search").addEventListener("input", () => {
    topInput.value = $("search").value;
    render();
  });
  $("sort").addEventListener("change", render);

  // =====================================================================
  //  ITEM POPUP
  // =====================================================================
  let current = null;
  function openItem(it) {
    current = it;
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
    setAddButton($("m-add"), inCart(it.id));

    const ask = $("m-ask");
    ask.href = dmUrl;
    ask.onclick = () => {
      copy(`Hi! I have a question about "${it.title}" (${money(sitePrice(it), it.currency)}, eBay #${it.id}).`);
    };
    $("m-ebay").href = it.url;
    $("m-desc").textContent = it.description || "";
    navOpen(itemHash(it.id));
    if (!$("modal").open) $("modal").showModal();
    $("modal").scrollTop = 0;
  }
  $("m-add").addEventListener("click", () => {
    if (!current) return;
    if (inCart(current.id)) { openCart(); $("modal").close(); }
    else addToCart(current);
  });
  // Share: phone share sheet where available, otherwise copy the link
  $("m-share").addEventListener("click", async () => {
    if (!current) return;
    const url = location.origin + location.pathname + itemHash(current.id);
    if (navigator.share) {
      try { await navigator.share({ title: current.title, text: `${current.title} — MSTRDARTCG`, url }); } catch (e) {}
    } else {
      copy(url);
      toast("Link copied ✓");
    }
  });
  $("close").addEventListener("click", () => $("modal").close());
  $("modal").addEventListener("click", (e) => { if (e.target.id === "modal") $("modal").close(); });
  $("modal").addEventListener("close", () => {
    current = null;
    navClose("#item-");
  });

  // =====================================================================
  //  MENU (left panel)
  // =====================================================================
  let menuReturn = null;
  const menuIsOpen = () => $("menu").classList.contains("open");
  function openMenu() {
    navOpen("#menu");
    if (menuIsOpen()) return;
    menuReturn = document.activeElement;
    $("menu").classList.add("open");
    $("menu").setAttribute("aria-hidden", "false");
    $("menu-toggle").setAttribute("aria-expanded", "true");
    $("menu-backdrop").hidden = false;
    requestAnimationFrame(() => $("menu-backdrop").classList.add("show"));
    $("menu").focus();
  }
  function closeMenu(restoreFocus = true) {
    navClose("#menu");
    if (!menuIsOpen()) return;
    $("menu").classList.remove("open");
    $("menu").setAttribute("aria-hidden", "true");
    $("menu-toggle").setAttribute("aria-expanded", "false");
    $("menu-backdrop").classList.remove("show");
    setTimeout(() => ($("menu-backdrop").hidden = true), 250);
    if (restoreFocus && menuReturn) menuReturn.focus();
  }
  $("menu-toggle").addEventListener("click", () => openMenu());
  $("menu-close").addEventListener("click", () => closeMenu());
  $("menu-backdrop").addEventListener("click", () => closeMenu());
  $("menu-home").addEventListener("click", (e) => {
    e.preventDefault();
    closeMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("menu-search").addEventListener("click", () => {
    closeMenu(false);
    openSearch();
  });
  $("menu-contact").href = dmUrl;
  $("menu-contact").addEventListener("click", () => closeMenu(false));
  $("menu-request").addEventListener("click", () => {
    openRequest();
    closeMenu(false);
  });
  function openRequest() {
    navOpen("#request");
    if (!$("request").open) $("request").showModal();
  }

  // =====================================================================
  //  REQUEST-AN-ITEM FORM
  // =====================================================================
  const reqForm = $("request-form");
  reqForm.action = `https://formsubmit.co/${cfg.requestEmail}`;
  // after sending, FormSubmit sends the shopper back here
  $("rq-next").value = location.origin + location.pathname + "?request=sent";
  $("request-close").addEventListener("click", () => $("request").close());
  $("request").addEventListener("click", (e) => {
    if (e.target === $("request")) $("request").close(); // click outside the box
  });
  $("request").addEventListener("close", () => navClose("#request"));
  $("rq-photo").addEventListener("change", () => {
    const f = $("rq-photo").files[0];
    const err = $("rq-error");
    err.hidden = true;
    if (f && f.size > 5 * 1024 * 1024) {
      err.textContent = "That photo is over 5 MB. Please choose a smaller one (or a screenshot).";
      err.hidden = false;
      $("rq-photo").value = "";
    }
  });
  reqForm.addEventListener("submit", () => {
    $("rq-submit").disabled = true;
    $("rq-submit").textContent = "Sending…";
  });
  // re-enable the button if the shopper comes back with the Back button
  window.addEventListener("pageshow", () => {
    $("rq-submit").disabled = false;
    $("rq-submit").textContent = "Send request";
  });
  if (new URLSearchParams(location.search).get("request") === "sent") {
    history.replaceState(null, "", location.pathname);
    setTimeout(() => toast("Request sent ✓ I'll get back to you soon"), 400);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if ($("cart").classList.contains("open")) closeCart();
    if ($("menu").classList.contains("open")) closeMenu();
  });

  // Make the open popups match the address. Runs when the page loads (so a
  // shared #item-… link opens that item) and whenever Back/Forward is used.
  function syncPopups(fromLink) {
    const h = location.hash;
    if (!h.startsWith("#item-") && $("modal").open) $("modal").close();
    if (h !== "#request" && $("request").open) $("request").close();
    if (h !== "#cart") closeCart();
    if (h !== "#menu") closeMenu(false);

    if (h.startsWith("#item-")) {
      const it = byId.get(decodeURIComponent(h.slice(6)));
      if (it) { if (!current || String(current.id) !== String(it.id)) openItem(it); }
      else {
        history.replaceState(null, "", location.pathname + location.search);
        if (fromLink) setTimeout(() => toast("Sorry, that item has sold or is no longer listed"), 300);
      }
    } else if (h === "#cart") openCart();
    else if (h === "#menu") openMenu();
    else if (h === "#request") openRequest();
  }
  window.addEventListener("popstate", () => syncPopups(false));

  render();
  refreshCartUI();
  if (location.hash) syncPopups(true);
})();
