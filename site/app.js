(function () {
  const cfg = window.SITE_CONFIG;
  const data = window.LISTINGS || { items: [] };
  const items = data.items || [];
  const byId = new Map(items.map((it) => [String(it.id), it]));
  const $ = (id) => document.getElementById(id);

  // ---------- item stats ----------
  // Counts what shoppers do with each item (viewed, favorited, added to cart, ordered,
  // asked about, opened on eBay) on the shop's own Cloudflare counter (config.js statsUrl).
  // Counts only: no visitor details. Live site only.
  const statsUrl = String(cfg.statsUrl || "").replace(/\/+$/, "");
  const statsOn = !!statsUrl && (/mstrdartcg\.com$/.test(location.hostname) || cfg.statsTest === true);
  const sentOnce = new Set();
  function track(kind, id, once) {
    if (!statsOn || !id) return;
    const key = kind + ":" + id;
    if (once && sentOnce.has(key)) return;
    sentOnce.add(key);
    const body = JSON.stringify({ d: "items", p: String(id), k: kind });
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon(statsUrl + "/e", new Blob([body], { type: "text/plain" }))))
        fetch(statsUrl + "/e", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
    } catch (e) {}
  }

  // ---------- pricing ----------
  const factor = 1 - cfg.discountPercent / 100;
  // Rule (config roundUpToDollar): round UP to the next whole dollar, but
  // never above the eBay price. Keep in step with scripts/item-page.mjs.
  const sitePrice = (it) => {
    const p = Math.round(it.ebayPrice * factor * 100) / 100;
    return cfg.roundUpToDollar === false ? p : Math.min(Math.ceil(p), it.ebayPrice);
  };
  // Smaller eBay photos (WebP, a fraction of the 1600px file) for cards and thumbnails.
  // The item window still shows the full-size photos.
  const isEbayImg = (u) => /^https:\/\/i\.ebayimg\.com\/.*\/s-l\d+\.(jpe?g|png|webp)$/i.test(u || "");
  const ebayImg = (u, px) => (isEbayImg(u) ? u.replace(/\/s-l\d+\.\w+$/, `/s-l${px}.webp`) : u || "");
  const smallImg = (u) => ebayImg(u, 500);
  // Card photo: the browser picks 500px or 960px to suit the card width and screen sharpness.
  // loading="lazy" has to be set before the address, or the photo downloads straight away.
  function setCardImg(img, u) {
    img.loading = "lazy";
    if (isEbayImg(u)) {
      img.sizes = "(max-width: 600px) calc(100vw - 32px), 280px";
      img.srcset = `${ebayImg(u, 500)} 500w, ${ebayImg(u, 960)} 960w`;
    }
    img.src = smallImg(u);
  }
  // "NEW" tag: listed within the last few days (set in config.js)
  const NEW_MS = (cfg.newDays || 7) * 24 * 60 * 60 * 1000;
  const isNew = (it) => {
    const t = Date.parse(it.listedAt || "");
    return !isNaN(t) && Date.now() - t < NEW_MS;
  };
  // fill the empty space around a photo with a soft, blurred copy of itself
  // (instead of white bars on tall or wide photos)
  function blurFill(el, src) {
    el.classList.add("ph-fill");
    if (src) el.style.setProperty("--ph", `url("${String(src).replace(/["\\\n]/g, encodeURIComponent)}")`);
  }
  // Photo fades in over its dark box once loaded (box + blurred fill together).
  // Call after img.src is set. Already-cached photos show straight away.
  // The blurred fill waits for the photo and then reuses the same downloaded file, so
  // photos further down the page aren't fetched early through the fill.
  const cssUrl = (u) => `url("${String(u).replace(/["\\\n]/g, encodeURIComponent)}")`;
  function fadeIn(img, box) {
    const done = () => {
      img.classList.add("loaded");
      if (box) {
        if (img.currentSrc && box.classList.contains("ph-fill")) box.style.setProperty("--ph", cssUrl(img.currentSrc));
        box.classList.add("ph-ready");
      }
    };
    if (img.complete && img.naturalWidth) { done(); return; }
    img.classList.add("fade-img");
    if (box) { box.classList.add("ph-wait"); box.style.removeProperty("--ph"); }
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  }
  const money = (n, cur) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD" }).format(n);

  // ---------- header / static text ----------
  const igUrl = `https://www.instagram.com/${cfg.instagramHandle}/`;
  const ebayUrl = `https://www.ebay.com/usr/${cfg.ebaySeller}`;
  const dmUrl = `https://ig.me/m/${cfg.instagramHandle}`;
  $("brand-name").textContent = cfg.siteName;
  $("tagline").textContent = cfg.tagline;
  // hero call to action: on phones the shop starts below the first screen, so the
  // yellow pill scrolls down to it
  const cta = $("discount-badge");
  cta.textContent = `Shop all items · ${cfg.discountPercent}% off eBay`;
  cta.insertAdjacentHTML("beforeend", '<span class="cta-arrow" aria-hidden="true">↓</span>');
  cta.addEventListener("click", (e) => {
    e.preventDefault();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("shop").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    $("shop").focus({ preventScroll: true });
  });
  // eBay trust badge (hero)
  // Numbers come from the eBay sync (listings.js, every 4 hours); config.js
  // ebayFeedback is the fallback, and setting it to null hides the badge.
  const synced = (window.LISTINGS || {}).feedback;
  const fb = cfg.ebayFeedback === null ? null : (synced && synced.ratings ? synced : cfg.ebayFeedback);
  if (fb) {
    const fbUrl = `https://www.ebay.com/fdbk/feedback_profile/${cfg.ebaySeller}`;
    const n = (x) => Number(x).toLocaleString("en-US");
    $("trust").textContent = `★★★★★  ${fb.percent}% positive feedback · ${n(fb.ratings)} ratings`;
    $("trust").setAttribute("aria-label", `${fb.percent}% positive feedback on eBay from ${n(fb.ratings)} ratings. Opens eBay feedback.`);
    $("trust").href = fbUrl;
    $("trust").hidden = false;
  }
  $("ig-link").href = igUrl;
  $("ebay-link").href = ebayUrl;
  $("foot-ebay").href = ebayUrl;
  if (data.updatedAt) {
    $("updated").textContent = "Listings last updated " + new Date(data.updatedAt).toLocaleString();
  }

  // ---------- latest stock drop (group photos, see drop.html) ----------
  const drop = window.DROP;
  if (drop && Array.isArray(drop.photos) && drop.photos.length) {
    const n = drop.photos.length;
    // the album's name already holds the date the photos are from, so no upload date here
    $("drop-home-sub").textContent = [drop.title, `${n} photo${n === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
    $("drop-home-btn").replaceChildren(`See all ${n} photo${n === 1 ? "" : "s"}`, Object.assign(document.createElement("span"), { className: "arr arr-r" }));
    const strip = $("drop-strip");
    drop.photos.slice(0, 10).forEach((p, i) => {
      const a = document.createElement("a");
      a.href = `drop.html#photo-${i + 1}`;
      a.setAttribute("aria-label", `Stock drop photo ${i + 1}`);
      blurFill(a, p.thumb || p.src);
      const im = document.createElement("img");
      im.loading = "lazy";
      im.src = p.thumb || p.src;
      im.alt = "";
      fadeIn(im, a);
      a.append(im);
      strip.append(a);
    });
    $("drop-home").hidden = false;

    // "NEW" for the first couple of weeks of a drop (config.js dropNewDays).
    // The banner + menu dot also go away once this visitor has opened the drop.
    const newDays = Number(cfg.dropNewDays ?? 14);
    const added = new Date(drop.updatedAt); // when the album was made
    const age = (Date.now() - added.getTime()) / 864e5;
    if (!isNaN(added) && newDays > 0 && age >= -1 && age < newDays) {
      const tag = () => { const t = document.createElement("span"); t.className = "new-tag new-inline"; t.textContent = "NEW"; return t; };
      $("drop-home-title").append(tag());
      const label = [...$("menu-drop").childNodes].find((x) => x.nodeType === 3 && x.textContent.trim());
      if (label) {
        const s = document.createElement("span");
        s.append(label.textContent.trim() + " ", tag());
        label.replaceWith(s);
      }
      let seen = "", hidden = "";
      try { seen = localStorage.getItem("mstrdartcg-drop-seen") || ""; hidden = localStorage.getItem("mstrdartcg-drop-banner-x") || ""; } catch (e) {}
      if (seen !== drop.id) {
        $("menu-toggle").classList.add("has-dot");
        if (hidden !== drop.id) {
          const count = document.createElement("span");
          count.className = "drop-banner-count";
          count.textContent = ` · ${n} photo${n === 1 ? "" : "s"}`;
          $("drop-banner-text").replaceChildren(`New stock drop${drop.title ? ": " + drop.title : ""}`, count);
          $("drop-banner").hidden = false;
        }
      }
      $("drop-banner-x").addEventListener("click", () => {
        $("drop-banner").hidden = true;
        try { localStorage.setItem("mstrdartcg-drop-banner-x", drop.id); } catch (e) {}
      });
    }
  }

  // ---------- "away" notice (set from the stats page, stored by the stats Worker) ----------
  // Shown from the first day away until the day before the return date (visitor's local date).
  const localToday = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  // custom message: shown from "from" through "until" (both optional), plain text only
  function showNotice(n) {
    const box = $("notice-banner");
    if (!box || !n || !n.text) return;
    const today = localToday();
    if ((n.from && today < n.from) || (n.until && today > n.until)) return;
    $("notice-text").textContent = n.text;
    box.hidden = false;
  }
  function showAway(a) {
    const box = $("away-banner");
    if (!box || !a || !a.from || !a.back) return;
    const today = localToday();
    if (today < a.from || today >= a.back) return;
    const [y, m, d] = a.back.split("-").map(Number);
    const back = new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    $("away-text").textContent = `I'm away right now and will be back on ${back}. Orders and messages will be answered when I return.`;
    box.hidden = false;
  }
  if (statsUrl && $("away-banner")) {
    fetch(statsUrl + "/away").then((r) => (r.ok ? r.json() : null)).then((j) => { if (!j) return; showAway(j.away); showNotice(j.notice); }).catch(() => {});
  }

  // ---------- small helpers ----------
  let toastTimer;
  // toast(text, undo): with an undo function the message gets an "Undo" button and stays longer.
  function hideToast() {
    const t = $("toast");
    t.classList.remove("show");
    setTimeout(() => { if (!t.classList.contains("show")) t.hidden = true; }, 250);
  }
  function toast(text, undo) {
    const t = $("toast");
    t.textContent = text;
    if (undo) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "toast-undo";
      b.textContent = "Undo";
      b.addEventListener("click", () => { clearTimeout(toastTimer); hideToast(); undo(); }, { once: true });
      t.appendChild(b);
    }
    t.hidden = false;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undo ? 6000 : 2200);
  }
  const copy = (text) => navigator.clipboard && navigator.clipboard.writeText(text).catch(() => {});
  // Copy a link and say so. If the browser refuses, show the link to copy by hand.
  async function copyLink(url) {
    try { await navigator.clipboard.writeText(url); toast("Link copied ✓"); }
    catch (e) { window.prompt("Copy this link:", url); }
  }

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
  // The saved ids, or [] if nothing (or something unreadable) is saved
  const savedIds = (key) => {
    try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? [...new Set(v.map(String))] : []; }
    catch (e) { return []; }
  };
  // Drop anything that is no longer listed (sold / ended on eBay). If the listings didn't
  // load at all (a lost connection), the saved cart is left alone instead of being emptied.
  const haveListings = items.length > 0;
  const savedCart = savedIds(CART_KEY);
  let cart = savedCart.filter((id) => byId.has(id));
  const removedOnLoad = haveListings ? savedCart.length - cart.length : 0;
  if (haveListings) save();

  function save() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {} }
  const inCart = (id) => cart.includes(String(id));

  function addToCart(it, btn) {
    if (inCart(it.id)) { toast("Already in your cart"); return; }
    cart.push(String(it.id));
    save();
    track("cart", it.id, true);
    refreshCartUI();
    toast("Added to cart ✓");
    // the button's ✓ pops, then the cart count in the header bumps
    replay(btn, "just-added");
    setTimeout(() => replay($("cart-count"), "bump"), 180);
  }
  // restart a one-off CSS animation class
  function replay(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el.addEventListener("animationend", () => el.classList.remove(cls), { once: true });
  }
  function removeFromCart(id) {
    const before = cart.slice();
    cart = cart.filter((x) => x !== String(id));
    save();
    refreshCartUI();
    if (cart.length < before.length) toast("Removed from cart", () => restoreCart(before));
  }

  // Undo: puts the old list back, keeping anything added since
  function restoreCart(old) { cart = [...new Set([...old, ...cart])]; save(); refreshCartUI(); }

  function orderMessage() {
    const lines = cart.map((id) => byId.get(id)).filter(Boolean)
      .map((it) => `• ${it.title} — ${money(sitePrice(it), it.currency)} (eBay #${it.id})`);
    const total = cart.reduce((s, id) => s + sitePrice(byId.get(id)), 0);
    const pay = payChoice ? `\nI'd like to pay with ${payChoice}.` : "";
    return `Hi! I'd like to buy these items from mstrdartcg.com:\n${lines.join("\n")}\nTotal: ${money(total)} + shipping${pay}`;
  }
  let payChoice = "";
  const payMethods = cfg.paymentMethods || [];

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
      img.src = smallImg(it.image);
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

    if ($("order").open) fillOrder();

    // sync every "Add to cart" button on the page
    document.querySelectorAll("[data-add-id]").forEach((b) => setAddButton(b, inCart(b.dataset.addId)));
    if (current) setAddButton($("m-add"), inCart(current.id));
  }

  // same cart as the header icon, with a + inside (or a ✓ once it's in the cart)
  function cartIcon(added) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("cart-ico");
    const mk = (tag, attrs) => {
      const el = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      svg.appendChild(el);
    };
    const line = { fill: "none", stroke: "currentColor", "stroke-width": "2.3", "stroke-linecap": "round", "stroke-linejoin": "round" };
    mk("path", { d: "M3 4h2.2l2.3 10.2a1.5 1.5 0 0 0 1.5 1.2h8.3a1.5 1.5 0 0 0 1.4-1.1L20.5 8H6.4", ...line });
    mk("circle", { cx: "9.5", cy: "19.5", r: "1.6", fill: "currentColor" });
    mk("circle", { cx: "17", cy: "19.5", r: "1.6", fill: "currentColor" });
    mk("path", { d: added ? "M10.2 11.1l2 1.9 3.6-3.7" : "M13 8.9v4.4M10.8 11.1h4.4", ...line, "stroke-width": "2" });
    return svg;
  }
  function setAddButton(btn, added) {
    btn.classList.toggle("added", added);
    const label = document.createElement("span");
    label.textContent = added ? "In cart" : (btn.dataset.short ? "Add" : "Add to cart");
    btn.replaceChildren(cartIcon(added), label);
  }

  // cart panel open / close
  let lastFocus = null;
  const cartIsOpen = () => $("cart").classList.contains("open");
  // While the cart or menu is open, the page behind it can't be reached with the Tab key
  // or a screen reader (the popups are <dialog>s, which do this by themselves).
  function holdPage() {
    const on = cartIsOpen() || $("menu").classList.contains("open");
    for (const el of document.body.children) {
      if (!el.matches("dialog, .cart, .cart-backdrop, .toast, script")) el.inert = on;
    }
  }
  function openCart() {
    navOpen("#cart");
    if (cartIsOpen()) return;
    lastFocus = document.activeElement;
    $("cart").classList.add("open");
    $("cart").setAttribute("aria-hidden", "false");
    holdPage();
    $("cart-backdrop").hidden = false;
    requestAnimationFrame(() => $("cart-backdrop").classList.add("show"));
    $("cart").focus();
  }
  function closeCart() {
    navClose("#cart");
    if (!cartIsOpen()) return;
    $("cart").classList.remove("open");
    $("cart").setAttribute("aria-hidden", "true");
    holdPage();
    $("cart-backdrop").classList.remove("show");
    setTimeout(() => { if (!cartIsOpen()) $("cart-backdrop").hidden = true; }, 250);
    if (lastFocus) lastFocus.focus();
  }
  $("cart-toggle").addEventListener("click", () => openCart());
  $("cart-close").addEventListener("click", () => closeCart());
  $("cart-backdrop").addEventListener("click", () => closeCart());
  $("cart-clear").addEventListener("click", () => {
    const before = cart.slice();
    cart = []; save(); refreshCartUI();
    toast("Cart cleared", () => restoreCart(before));
  });
  $("cart-browse").addEventListener("click", () => {
    closeCart();
    setTimeout(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      $("shop").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
      $("shop").focus({ preventScroll: true });
    }, 280);
  });
  // =====================================================================
  //  SEND-YOUR-ORDER STEPS  (pick payment → copy message → paste in DM)
  // =====================================================================
  const byEmail = cfg.buyMethod === "email" && cfg.contactEmail;
  // accepted payment methods, shown as little chips in the cart
  $("cart-pay").replaceChildren(...payMethods.map((m) => {
    const li = document.createElement("li");
    li.textContent = m;
    return li;
  }));
  // payment picker in step 1
  $("order-pay").replaceChildren(...[...payMethods, "Decide later"].map((m) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pay-opt";
    b.textContent = m;
    b.dataset.method = m === "Decide later" ? "" : m;
    b.addEventListener("click", () => { payChoice = b.dataset.method; fillOrder(); });
    return b;
  }));
  if (byEmail) {
    $("order-step3-title").textContent = "Paste it into an email to me";
    $("order-open").textContent = "Open email";
    $("order-paste-help").textContent = "Paste the message into the email body (it may already be filled in), then send.";
  } else {
    $("order-open").textContent = `Open Instagram chat with @${cfg.instagramHandle}`;
    if (!matchMedia("(hover: none)").matches) {
      const b = (t) => { const s = document.createElement("strong"); s.textContent = t; return s; };
      $("order-paste-help").replaceChildren("In the chat, click the message box, press ", b("Ctrl+V"), " (or ", b("⌘+V"), " on a Mac), then send.");
    }
  }
  let orderCopied = false;
  function fillOrder() {
    const msg = orderMessage();
    $("order-msg").value = msg;
    $("order-msg").rows = Math.min(14, msg.split("\n").length + cart.length + 1); // room for wrapped lines
    $("order-pay").querySelectorAll(".pay-opt").forEach((b) => {
      const on = b.dataset.method === payChoice;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("order-open").href = byEmail
      ? `mailto:${cfg.contactEmail}?subject=${encodeURIComponent("Order request")}&body=${encodeURIComponent(msg)}`
      : dmUrl;
    setCopied(false);
  }
  function setCopied(on) {
    orderCopied = on;
    $("order-copy").textContent = on ? "✓ Copied" : "Copy message";
    $("order-copy").classList.toggle("done", on);
    $("order-copied").textContent = on ? "Copied! Now do step 3 and paste it into the chat." : "";
  }
  async function copyOrder() {
    const msg = $("order-msg").value;
    let ok = false;
    try { await navigator.clipboard.writeText(msg); ok = true; } catch (e) {
      // older browsers: select the text and copy it
      const ta = $("order-msg");
      ta.focus(); ta.select();
      try { ok = document.execCommand("copy"); } catch (e2) {}
    }
    if (ok) setCopied(true);
    else $("order-copied").textContent = "Couldn't copy automatically. Press and hold the message above, choose Select All, then Copy.";
    return ok;
  }
  function openOrder() {
    fillOrder();
    navOpen("#order");
    if (!$("order").open) $("order").showModal();
    $("order").scrollTop = 0;
  }
  $("cart-send").addEventListener("click", () => {
    openOrder();   // open the new popup first, then close the cart
    closeCart();
  });
  $("order-copy").addEventListener("click", copyOrder);
  // tapping the message selects all of it, ready to copy by hand
  $("order-msg").addEventListener("focus", () => $("order-msg").select());
  // step 3 copies again too, so the message is on the clipboard even if step 2 was skipped
  $("order-open").addEventListener("click", () => {
    if (!orderCopied) copyOrder();
    cart.forEach((id) => track("order", id, true));
  });
  $("order-close").addEventListener("click", () => $("order").close());
  $("order").addEventListener("click", (e) => { if (e.target === $("order")) $("order").close(); });
  $("order").addEventListener("close", () => navClose("#order"));

  if (removedOnLoad > 0) {
    const note = $("cart-notice");
    note.textContent = `${removedOnLoad} item${removedOnLoad === 1 ? " was" : "s were"} removed from your cart because ${removedOnLoad === 1 ? "it's" : "they're"} no longer available.`;
    note.hidden = false;
  }

  // =====================================================================
  //  FAVORITES + RECENTLY VIEWED  (both saved only in the visitor's
  //  browser; sold items drop off automatically)
  // =====================================================================
  const FAV_KEY = "mstrdartcg-favs";
  const RECENT_KEY = "mstrdartcg-recent";
  const loadIds = (key) => savedIds(key).filter((id) => byId.has(id));
  const storeIds = (key, ids) => { try { localStorage.setItem(key, JSON.stringify(ids)); } catch (e) {} };
  let favs = loadIds(FAV_KEY);
  let recent = loadIds(RECENT_KEY);
  if (haveListings) { storeIds(FAV_KEY, favs); storeIds(RECENT_KEY, recent); }
  let favOnly = false;
  const isFav = (id) => favs.includes(String(id));

  function setFavButton(btn, on) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    const name = btn.dataset.title ? ` ${btn.dataset.title}` : "";
    btn.setAttribute("aria-label", on ? `Remove${name} from favorites` : `Save${name} to favorites`);
  }
  function toggleFav(it, btn) {
    const id = String(it.id);
    if (isFav(id)) { favs = favs.filter((x) => x !== id); toast("Removed from favorites"); }
    else { favs.push(id); toast("Saved to favorites ♥"); track("fav", id, true); }
    storeIds(FAV_KEY, favs);
    if (btn) { btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop"); }
    refreshFavUI();
    if (favOnly) render(false);
  }
  function refreshFavUI() {
    $("fav-count").textContent = favs.length;
    document.querySelectorAll("[data-fav-id]").forEach((b) => setFavButton(b, isFav(b.dataset.favId)));
    if (current) setFavButton($("m-fav"), isFav(current.id));
  }
  function setFavOnly(on) {
    favOnly = on;
    $("fav-filter").setAttribute("aria-pressed", on ? "true" : "false");
    render();
  }
  $("fav-filter").addEventListener("click", () => setFavOnly(!favOnly));
  $("m-fav").addEventListener("click", () => current && toggleFav(current, $("m-fav")));
  $("menu-favs").addEventListener("click", () => {
    closeMenu(false);
    setFavOnly(true);
    const y = $("shop").getBoundingClientRect().top + window.scrollY - document.querySelector(".top").offsetHeight - 8;
    window.scrollTo({ top: y, behavior: "smooth" });
  });

  function addRecent(it) {
    const id = String(it.id);
    recent = [id, ...recent.filter((x) => x !== id)].slice(0, 10);
    storeIds(RECENT_KEY, recent);
    renderRecent();
  }
  function renderRecent() {
    $("recent").hidden = recent.length === 0;
    $("recent-row").replaceChildren(...recent.map((id) => byId.get(id)).filter(Boolean).map((it) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "recent-item";
      b.setAttribute("aria-label", `View ${it.title}`);
      b.title = it.title;
      const img = document.createElement("img");
      img.loading = "lazy";
      img.src = smallImg(it.image);
      img.alt = "";
      fadeIn(img);
      const price = document.createElement("span");
      price.textContent = money(sitePrice(it), it.currency);
      b.append(img, price);
      b.addEventListener("click", () => openItem(it, img));
      return b;
    }));
  }
  $("recent-clear").addEventListener("click", () => {
    const before = recent.slice();
    recent = [];
    storeIds(RECENT_KEY, recent);
    renderRecent();
    toast("Recently viewed cleared", () => { recent = before; storeIds(RECENT_KEY, recent); renderRecent(); });
  });

  // The shop is open in a second tab and something changed there: show the same cart,
  // favorites and recently viewed here, so this tab doesn't save its old copy over them.
  window.addEventListener("storage", (e) => {
    if (!haveListings) return;
    if (e.key === CART_KEY || e.key === null) { cart = loadIds(CART_KEY); refreshCartUI(); }
    if (e.key === FAV_KEY || e.key === null) { favs = loadIds(FAV_KEY); refreshFavUI(); if (favOnly) render(false); }
    if (e.key === RECENT_KEY || e.key === null) { recent = loadIds(RECENT_KEY); renderRecent(); }
  });

  // =====================================================================
  //  PRODUCT GRID
  // =====================================================================
  function card(it) {
    const el = document.createElement("div");
    el.className = "card";

    const heart = $("m-fav").cloneNode(true);
    heart.removeAttribute("id");
    heart.classList.remove("pop");
    heart.dataset.favId = String(it.id);
    heart.dataset.title = it.title;
    setFavButton(heart, isFav(it.id));
    heart.addEventListener("click", () => toggleFav(it, heart));
    el.appendChild(heart);

    const open = document.createElement("button");
    open.type = "button";
    open.className = "card-open";
    open.setAttribute("aria-label", `View ${it.title}`);
    const imgWrap = document.createElement("div");
    imgWrap.className = "img";
    blurFill(imgWrap, smallImg(it.image));
    const img = document.createElement("img");
    setCardImg(img, it.image);
    img.alt = it.title;
    fadeIn(img, imgWrap);
    imgWrap.appendChild(img);
    if (isNew(it)) {
      const tag = document.createElement("span");
      tag.className = "new-tag";
      tag.textContent = "NEW";
      imgWrap.appendChild(tag);
    }
    const t = document.createElement("div");
    t.className = "title";
    t.textContent = it.title;
    open.append(imgWrap, t);
    open.addEventListener("click", () => openItem(it, imgWrap));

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
    add.addEventListener("click", () => (inCart(it.id) ? openCart() : addToCart(it, add)));

    row.append(prices, add);
    body.append(saveTag, row);
    el.append(open, body);
    return el;
  }

  // ---------- smarter search ----------
  // Every word you type must appear somewhere (any order), accents and
  // punctuation are ignored ("pokemon" finds "Pokémon", "charizard vmax"
  // finds "Charizard Full Art VMAX"), and "&" matches "and".
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  // tags.js adds the Pokémon seen in each listing's photos
  const TAGS = window.ITEM_TAGS || {};
  const searchText = new Map(items.map((it) => [it, " " + norm(`${it.title} ${it.condition || ""} ${(TAGS[it.id] || []).join(" ")}`) + " "]));
  // collector shorthand: typing either side finds the other
  const ALIASES = {
    nm: "near mint", lp: "lightly played", mp: "moderately played", hp: "heavily played",
    etb: "elite trainer box", jp: "japanese", jpn: "japanese", eng: "english",
    fa: "full art", ar: "art rare", sir: "special illustration rare", ir: "illustration rare",
  };
  const has = (text, w) => text.includes(" " + w) || (w.length > 2 && text.includes(w));
  function matches(it, words) {
    const text = searchText.get(it);
    return words.every((w) => has(text, w) || (ALIASES[w] && text.includes(" " + ALIASES[w] + " ")) ||
      Object.keys(ALIASES).some((k) => ALIASES[k] === w && text.includes(" " + k + " ")));
  }

  // ---------- categories + filters ----------
  // Each item gets one shop category, worked out from its eBay category and
  // title. To move an item, add it to categoryOverrides in config.js.
  const CATS = [
    ["cards", "Cards"],
    ["sealed", "Sealed & TCG"],
    ["banners", "Banners & Posters"],
    ["paper", "Magazines & Paper"],
    ["games", "Video Game Items"],
    ["merch", "Merchandise"],
    ["other", "Other Collectibles"],
  ];
  const CAT_NAME = Object.fromEntries(CATS);
  function catOf(it) {
    const o = (cfg.categoryOverrides || {})[it.id];
    if (o && CAT_NAME[o]) return o;
    const t = norm(it.title), c = (it.category || "").toLowerCase(), a = it.aspects || {};
    const pokemon = /pokemon|pocket monster|pikachu|poke/.test(t) ||
      /pok/i.test(`${a.Franchise || ""} ${a["TV Show"] || ""} ${a.Game || ""}`);
    if (!pokemon) return "other";
    if (/\b(banner|banners|poster|posters)\b/.test(t)) return "banners";
    const ccg = c.includes("collectible card games");
    if (ccg && /\b(e ?card|ecards?)\b/.test(t)) return "cards";
    if (c.includes("magazines") || /\b(magazine|calendar|book|file box|album|advertisement)\b/.test(t)) return "paper";
    if (c.includes("ccg individual cards")) return "cards";
    if (ccg) return "sealed";
    if (c.includes("video game")) return "games";
    return "merch";
  }
  // year: eBay's "Year Manufactured", else a year in the title
  function yearOf(it) {
    const y = parseInt((it.aspects || {})["Year Manufactured"], 10);
    if (y > 1990 && y < 2100) return y;
    const m = String(it.title).match(/\b(199\d|20[0-4]\d)\b/);
    return m ? +m[1] : 0;
  }
  function langOf(it) {
    const l = String((it.aspects || {}).Language || "").trim();
    if (l) return l.charAt(0).toUpperCase() + l.slice(1).toLowerCase();
    if (/\bjapan(ese)?\b|\bjpn?\b/i.test(it.title)) return "Japanese";
    if (/\benglish\b/i.test(it.title)) return "English";
    return "";
  }
  const meta = new Map(items.map((it) => [it, { cat: catOf(it), year: yearOf(it), lang: langOf(it) }]));

  // language dropdown only appears when there's more than one language to pick
  const langs = [...new Set(items.map((it) => meta.get(it).lang).filter(Boolean))].sort();
  if (langs.length > 1) {
    $("f-lang").append(...langs.map((l) => new Option(l, l)));
    $("f-lang").hidden = false;
  }

  let catPick = "";
  const startParams = new URLSearchParams(location.search);
  if (CAT_NAME[startParams.get("cat")]) catPick = startParams.get("cat");
  const pickSelect = (id, v) => { if ([...$(id).options].some((o) => o.value === v)) $(id).value = v; };
  pickSelect("f-price", startParams.get("price") || "");
  pickSelect("f-era", startParams.get("era") || "");
  pickSelect("f-lang", startParams.get("lang") || "");

  function buildCatRow() {
    const counts = {};
    items.forEach((it) => { const c = meta.get(it).cat; counts[c] = (counts[c] || 0) + 1; });
    const chip = (key, label, n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cat-chip";
      b.dataset.cat = key;
      b.setAttribute("aria-pressed", catPick === key ? "true" : "false");
      const s = document.createElement("small");
      s.textContent = n;
      b.append(label, s);
      b.addEventListener("click", () => {
        catPick = catPick === key ? "" : key;
        buildCatRow();
        render();
        // the row was just rebuilt: keep keyboard focus on the chip that was pressed
        const again = [...$("cat-row").children].find((x) => x.dataset.cat === key);
        if (again) again.focus({ preventScroll: true });
      });
      return b;
    };
    const row = $("cat-row");
    row.replaceChildren(chip("", "All", items.length),
      ...CATS.filter(([k]) => counts[k]).map(([k, label]) => chip(k, label, counts[k])));
    // phones: keep the picked chip visible in the swipeable row
    const picked = row.querySelector('[aria-pressed="true"]');
    if (picked && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, picked.offsetLeft - row.offsetLeft - 16);
  }
  buildCatRow();

  function passesFilters(it) {
    const m = meta.get(it);
    if (catPick && m.cat !== catPick) return false;
    const pr = $("f-price").value;
    if (pr) {
      const [lo, hi] = pr.split("-").map((x) => (x === "" ? Infinity : +x));
      const p = sitePrice(it);
      if (p < lo || (hi !== Infinity && p >= hi)) return false;
    }
    const era = $("f-era").value;
    if (era === "vintage" && !(m.year && m.year <= 2005)) return false;
    if (era === "modern" && !(m.year && m.year >= 2006)) return false;
    const lang = $("f-lang").value;
    if (lang && m.lang !== lang) return false;
    return true;
  }
  const filtersOn = () => !!(catPick || $("f-price").value || $("f-era").value || $("f-lang").value);
  ["f-price", "f-era", "f-lang"].forEach((id) => $(id).addEventListener("change", () => render()));
  $("f-clear").addEventListener("click", () => {
    catPick = "";
    ["f-price", "f-era", "f-lang"].forEach((id) => ($(id).value = ""));
    buildCatRow();
    render();
  });

  // ---------- paging ("Show more" button) ----------
  const PAGE = cfg.pageSize || 24;
  let shown = PAGE;

  function render(resetPage = true) {
    const raw = $("search").value.trim();
    const words = norm(raw).split(" ").filter(Boolean);
    let list = items.filter((it) => (!words.length || matches(it, words)) && (!favOnly || isFav(it.id)) && passesFilters(it));
    const s = $("sort").value;
    if (s === "low") list.sort((a, b) => a.ebayPrice - b.ebayPrice);
    else if (s === "high") list.sort((a, b) => b.ebayPrice - a.ebayPrice);
    else if (s === "az") list.sort((a, b) => a.title.localeCompare(b.title));
    else list.sort((a, b) => (b.listedAt || "").localeCompare(a.listedAt || ""));

    if (resetPage) shown = PAGE;
    const total = list.length;
    $("grid").replaceChildren(...list.slice(0, shown).map(card));
    const more = $("load-more");
    const left = total - Math.min(shown, total);
    more.hidden = left <= 0;
    more.textContent = `Show more (${left} more)`;

    const n = `${total} ${favOnly ? "favorite" : (raw ? "result" : "item")}${total === 1 ? "" : "s"}`;
    const showing = left > 0 ? `Showing ${Math.min(shown, total)} of ${n}` : n;
    const inCat = catPick ? ` in ${CAT_NAME[catPick]}` : "";
    $("count").textContent = (raw ? `${showing} for “${raw}”` : showing) + inCat;
    $("empty").hidden = total > 0;
    $("empty").textContent = favOnly && !favs.length
      ? "No favorites yet. Tap the ♥ on any item to save it here."
      : filtersOn()
        ? "Nothing matches these filters. Try a different category or price, or tap “Clear filters”."
        : "No listings match your search. Try fewer words, or request it with the menu's “Request an item”.";
    const on = filtersOn();
    $("f-clear").hidden = !on;
    ["f-price", "f-era", "f-lang"].forEach((id) => $(id).classList.toggle("on", !!$(id).value));
    $("share-search").hidden = !raw && !on;
    $("share-search").textContent = raw ? "Share this search" : "Share these results";
    saveSearchInAddress(raw);
  }
  $("load-more").addEventListener("click", () => {
    const firstNew = shown;
    shown += PAGE;
    render(false);
    // move keyboard focus to the first newly shown item
    const next = $("grid").children[firstNew];
    if (next) next.querySelector(".card-open").focus({ preventScroll: true });
  });

  // ---------- searches you can share (?q=charizard) ----------
  function filterParams(raw) {
    const params = new URLSearchParams(location.search);
    const put = (k, v) => (v ? params.set(k, v) : params.delete(k));
    put("q", raw);
    put("cat", catPick);
    put("price", $("f-price").value);
    put("era", $("f-era").value);
    put("lang", $("f-lang").value);
    return params;
  }
  function saveSearchInAddress(raw) {
    const qs = filterParams(raw).toString();
    const url = location.pathname + (qs ? "?" + qs : "") + location.hash;
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, "", url);
  }
  const startQuery = new URLSearchParams(location.search).get("q") || "";
  if (startQuery) $("search").value = startQuery;
  // "Share this search" — phone share sheet, or copy the link
  $("share-search").addEventListener("click", async () => {
    const raw = $("search").value.trim();
    if (!raw && !filtersOn()) return;
    const url = location.origin + location.pathname + "?" + filterParams(raw).toString();
    const what = raw ? `“${raw}”` : (catPick ? CAT_NAME[catPick] : "Listings");
    if (navigator.share) {
      try { await navigator.share({ title: `${what} at MSTRDARTCG`, url }); } catch (e) {}
    } else {
      copyLink(url);
    }
  });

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
    // the box is about to disappear: put keyboard focus back on the search button
    if (topSearch.contains(document.activeElement)) $("search-toggle").focus({ preventScroll: true });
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
  let photos = [];   // photo addresses for the open item
  let photoIdx = 0;  // which photo is showing
  const slides = $("m-slides");

  function showPhoto(i, smooth = true) {
    i = Math.max(0, Math.min(photos.length - 1, i));
    slides.scrollTo({ left: i * slides.clientWidth, behavior: smooth ? "smooth" : "auto" });
    markPhoto(i);
  }
  function markPhoto(i) {
    photoIdx = i;
    $("m-count").textContent = photos.length > 1 ? `${i + 1} / ${photos.length}` : "";
    $("m-prev").disabled = i === 0;
    $("m-next").disabled = i === photos.length - 1;
    $("m-thumbs").querySelectorAll("img").forEach((x, n) => x.classList.toggle("active", n === i));
  }
  // keep the counter + thumbnails in step while swiping
  let slideTimer;
  slides.addEventListener("scroll", () => {
    clearTimeout(slideTimer);
    slideTimer = setTimeout(() => {
      const i = Math.round(slides.scrollLeft / Math.max(1, slides.clientWidth));
      if (i !== photoIdx) markPhoto(i);
    }, 60);
  }, { passive: true });
  $("m-prev").addEventListener("click", () => showPhoto(photoIdx - 1));
  $("m-next").addEventListener("click", () => showPhoto(photoIdx + 1));
  slides.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); showPhoto(photoIdx - 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); showPhoto(photoIdx + 1); }
    if (e.key === "Enter") openZoom(photoIdx);
  });

  // The item popup grows out of the photo that was tapped (or just fades up
  // when opened from a link). Opening only; closing stays instant so the Back
  // button and Esc behave exactly as before.
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  function growFrom(dlg, from) {
    if (calm.matches || !dlg.animate) return;
    const ease = "cubic-bezier(.2,.8,.25,1)";
    const d = dlg.getBoundingClientRect();
    let start = "translateY(14px) scale(.97)";
    const r = from && from.isConnected ? from.getBoundingClientRect() : null;
    if (r && r.width && d.width) {
      const k = Math.min(1, Math.max(.15, r.width / d.width));
      const dx = r.left + r.width / 2 - (d.left + d.width / 2);
      const dy = r.top + r.height / 2 - (d.top + d.height / 2);
      start = `translate(${dx}px, ${dy}px) scale(${k})`;
    }
    dlg.animate([{ transform: start, opacity: 0 }, { transform: "none", opacity: 1, offset: 1 }],
      { duration: r ? 320 : 220, easing: ease });
    try { dlg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out", pseudoElement: "::backdrop" }); } catch (e) {}
  }

  function openItem(it, from) {
    const wasOpen = $("modal").open;
    current = it;
    photos = (it.images && it.images.length ? it.images : [it.image]).filter(Boolean);
    if (!photos.length) photos = [""];
    slides.replaceChildren(...photos.map((src, i) => {
      const slide = document.createElement("div");
      slide.className = "slide-ph";
      blurFill(slide, src);
      const img = document.createElement("img");
      // lazy first, then sizes/srcset, then src (see setCardImg). The window shows a 960px
      // photo on most screens; the full 1600px one only on big, sharp screens and in the zoom.
      if (i > 0) img.loading = "lazy";
      if (isEbayImg(src)) {
        img.sizes = "(max-width: 720px) 100vw, 480px";
        img.srcset = `${ebayImg(src, 500)} 500w, ${ebayImg(src, 960)} 960w, ${src} 1600w`;
        img.src = ebayImg(src, 960);
      } else {
        img.src = src;
      }
      img.alt = photos.length > 1 ? `${it.title} — photo ${i + 1} of ${photos.length}` : it.title;
      img.draggable = false;
      fadeIn(img, slide);
      img.addEventListener("click", () => openZoom(i));
      slide.appendChild(img);
      return slide;
    }));
    const thumbs = $("m-thumbs");
    thumbs.replaceChildren();
    if (photos.length > 1) {
      photos.forEach((src, i) => {
        const th = document.createElement("img");
        th.loading = "lazy";
        th.src = smallImg(src);
        th.alt = "";
        th.addEventListener("click", () => showPhoto(i));
        thumbs.appendChild(th);
      });
    }
    $("m-prev").hidden = $("m-next").hidden = photos.length < 2;
    $("m-fav").dataset.title = it.title;
    setFavButton($("m-fav"), isFav(it.id));
    addRecent(it);
    track("view", it.id, true);
    $("m-new").hidden = !isNew(it);
    $("m-title").textContent = it.title;
    $("m-cond").textContent = it.condition ? "Condition: " + it.condition : "";
    $("m-price").textContent = money(sitePrice(it), it.currency);
    $("m-was").textContent = money(it.ebayPrice, it.currency) + " on eBay";
    setAddButton($("m-add"), inCart(it.id));

    const ask = $("m-ask");
    ask.href = dmUrl;
    ask.onclick = () => {
      copy(`Hi! I have a question about "${it.title}" (${money(sitePrice(it), it.currency)}, eBay #${it.id}).`);
      track("ask", it.id, true);
    };
    $("m-ebay").href = it.url;
    $("m-ebay").onclick = () => track("ebay", it.id, true);
    const desc = $("m-desc");
    desc.textContent = it.description || "";
    $("m-desc-box").hidden = !it.description;
    desc.classList.remove("clamped");
    $("m-desc-more").hidden = true;
    navOpen(itemHash(it.id));
    if (!$("modal").open) $("modal").showModal();
    if (!wasOpen) growFrom($("modal"), from);
    $("modal").scrollTop = 0;
    showPhoto(0, false);
    // long description: show the first few lines + "Read more"
    desc.classList.add("clamped");
    if (desc.scrollHeight > desc.clientHeight + 4) $("m-desc-more").hidden = false;
    else desc.classList.remove("clamped");
  }
  $("m-desc-more").addEventListener("click", () => {
    $("m-desc").classList.remove("clamped");
    $("m-desc-more").hidden = true;
  });

  // =====================================================================
  //  PHOTO ZOOM  (full screen; tap to zoom in at that spot, drag or move
  //  the mouse to look around, swipe or arrows for the next photo)
  // =====================================================================
  const zoom = $("zoom");
  const stage = $("zoom-stage");
  const zImg = $("zoom-img");
  const TAP_SCALE = 2.5, MAX_SCALE = 5;
  const touchScreen = matchMedia("(pointer: coarse)").matches;
  let s = 1, tx = 0, ty = 0; // current zoom level + how far the photo is moved (px)

  // keep the photo from being dragged off screen
  function clampMove() {
    const bx = Math.max(0, (zImg.offsetWidth * s - stage.clientWidth) / 2);
    const by = Math.max(0, (zImg.offsetHeight * s - stage.clientHeight) / 2);
    tx = Math.max(-bx, Math.min(bx, tx));
    ty = Math.max(-by, Math.min(by, ty));
  }
  function applyZoom() {
    clampMove();
    const zoomed = s > 1.01;
    stage.classList.toggle("zoomed", zoomed);
    zImg.style.transform = zoomed ? `translate(${tx}px, ${ty}px) scale(${s})` : "";
    $("zoom-tip").textContent = zoomed
      ? (touchScreen ? "Pinch to zoom · drag to move · tap to zoom out" : "Scroll to zoom · drag to move · click to zoom out")
      : (touchScreen ? "Pinch or tap to zoom · swipe for next photo" : "Click or scroll to zoom in");
  }
  // centre of the un-zoomed photo on screen
  function photoCentre() {
    const r = stage.getBoundingClientRect();
    return [r.left + zImg.offsetLeft + zImg.offsetWidth / 2, r.top + zImg.offsetTop + zImg.offsetHeight / 2];
  }
  // zoom to level `to`, keeping the spot under screen point (fx, fy) where it is
  function zoomAt(to, fx, fy) {
    to = Math.max(1, Math.min(MAX_SCALE, to));
    const [cx, cy] = photoCentre();
    const k = to / s;
    tx = (fx - cx) - k * (fx - cx - tx);
    ty = (fy - cy) - k * (fy - cy - ty);
    s = to;
    if (s <= 1.01) { s = 1; tx = ty = 0; }
    applyZoom();
  }
  function zoomPhoto(i) {
    photoIdx = Math.max(0, Math.min(photos.length - 1, i));
    zImg.src = photos[photoIdx];
    zImg.alt = current ? current.title : "";
    s = 1; tx = ty = 0;
    applyZoom();
    $("zoom-prev").hidden = $("zoom-next").hidden = photos.length < 2;
    $("zoom-prev").disabled = photoIdx === 0;
    $("zoom-next").disabled = photoIdx === photos.length - 1;
  }
  function openZoom(i) {
    if (!current) return;
    zoomPhoto(i);
    // its own Back-button step: Back closes the zoom, not the item
    if (!location.hash.endsWith("&zoom")) history.pushState({ popup: true }, "", itemHash(current.id) + "&zoom");
    if (!zoom.open) zoom.showModal();
  }
  zoom.addEventListener("close", () => {
    showPhoto(photoIdx, false); // item popup lands on the photo you were looking at
    if (location.hash.endsWith("&zoom")) history.back();
  });
  $("zoom-close").addEventListener("click", () => zoom.close());
  $("zoom-prev").addEventListener("click", () => zoomPhoto(photoIdx - 1));
  $("zoom-next").addEventListener("click", () => zoomPhoto(photoIdx + 1));
  zoom.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") zoomPhoto(photoIdx - 1);
    if (e.key === "ArrowRight") zoomPhoto(photoIdx + 1);
  });

  // ---- gestures: pinch (2 fingers), drag (1 finger / mouse), tap, swipe, wheel ----
  const pts = new Map();   // pointers currently pressed: id -> {x, y}
  let gesture = null;      // what the current press is doing
  const mid = () => { const [a, b] = [...pts.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  function startGesture(e) {
    if (pts.size >= 2) {
      const [mx, my] = mid();
      gesture = { pinch: true, d: dist(), s, tx, ty, mx, my, moved: true, pinched: true };
    } else {
      const p = [...pts.values()][0];
      gesture = { pinch: false, x: p.x, y: p.y, tx, ty, moved: false, pinched: gesture ? gesture.pinched : false };
    }
  }
  stage.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    if (e.target.closest("button")) return;
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) gesture = null;
    startGesture(e);
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !gesture) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.pinch && pts.size >= 2) {
      // pinch: zoom with the finger spread, and move with the fingers' midpoint
      stage.classList.add("dragging");
      const to = Math.max(1, Math.min(MAX_SCALE, gesture.s * dist() / gesture.d));
      const [mx, my] = mid();
      const [cx, cy] = photoCentre();
      const k = to / gesture.s;
      tx = (mx - cx) - k * (gesture.mx - cx - gesture.tx);
      ty = (my - cy) - k * (gesture.my - cy - gesture.ty);
      s = to;
      applyZoom();
      return;
    }
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) gesture.moved = true;
    if (s > 1.01 && gesture.moved) {
      // drag the zoomed photo around
      stage.classList.add("dragging");
      tx = gesture.tx + dx;
      ty = gesture.ty + dy;
      applyZoom();
    }
  });
  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!gesture) return;
    if (pts.size >= 1) { startGesture(e); return; } // one finger lifted mid-pinch: keep going without a jump
    stage.classList.remove("dragging");
    const g = gesture;
    gesture = null;
    if (s < 1.05) { s = 1; tx = ty = 0; applyZoom(); }
    if (e.type !== "pointerup" || g.pinched || g.pinch) return;
    const dx = p.x - g.x, dy = p.y - g.y;
    if (!g.moved) {
      // a tap / click: zoom in at that spot, or back out
      if (s > 1.01) { s = 1; tx = ty = 0; applyZoom(); }
      else zoomAt(TAP_SCALE, p.x, p.y);
    } else if (s <= 1.01 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      zoomPhoto(photoIdx + (dx < 0 ? 1 : -1)); // swipe to the next/previous photo
    }
  }
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
  // computer: mouse wheel / trackpad zooms in on the cursor
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    stage.classList.add("dragging");
    zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
    clearTimeout(stage._wheelEnd);
    stage._wheelEnd = setTimeout(() => stage.classList.remove("dragging"), 150);
  }, { passive: false });
  // iPhone Safari: stop its own page zoom from fighting the photo pinch
  ["gesturestart", "gesturechange"].forEach((t) => stage.addEventListener(t, (e) => e.preventDefault()));
  window.addEventListener("resize", () => { if (zoom.open) applyZoom(); });
  $("m-add").addEventListener("click", () => {
    if (!current) return;
    if (inCart(current.id)) { openCart(); $("modal").close(); }
    else addToCart(current, $("m-add"));
  });
  // Share: phone share sheet where available, otherwise copy the link
  $("m-share").addEventListener("click", async () => {
    if (!current) return;
    // On the live site, share the item's own page (its link preview shows the
    // photo and price). Item pages are built on GitHub, so locally use the popup link.
    const url = /mstrdartcg\.com$/.test(location.hostname)
      ? `${location.origin}/item/${encodeURIComponent(current.id)}.html`
      : location.origin + location.pathname + itemHash(current.id);
    if (navigator.share) {
      try { await navigator.share({ title: current.title, text: `${current.title} — MSTRDARTCG`, url }); } catch (e) {}
    } else {
      copyLink(url);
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
    holdPage();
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
    holdPage();
    $("menu-toggle").setAttribute("aria-expanded", "false");
    $("menu-backdrop").classList.remove("show");
    setTimeout(() => { if (!menuIsOpen()) $("menu-backdrop").hidden = true; }, 250);
    if (restoreFocus && menuReturn) menuReturn.focus();
  }
  $("menu-toggle").addEventListener("click", () => openMenu());
  $("menu-close").addEventListener("click", () => closeMenu());
  $("menu-backdrop").addEventListener("click", () => closeMenu());
  // the menu link for the page you're on just scrolls back to the top
  const onItemsPage = document.documentElement.classList.contains("view-items");
  $(onItemsPage ? "menu-items" : "menu-home").addEventListener("click", (e) => {
    e.preventDefault();
    closeMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $(onItemsPage ? "menu-items" : "menu-home").setAttribute("aria-current", "page");
  if (onItemsPage) {
    document.title = `Individual Items — ${cfg.siteName}`;
    $("items-sub").textContent = `${items.length} item${items.length === 1 ? "" : "s"} listed · every one ${cfg.discountPercent}% off the eBay price`;
  }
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
  // FormSubmit is only the backup way to send (send-request.js); it sends the shopper back here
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
  function requestReady() {
    $("rq-submit").disabled = false;
    $("rq-submit").textContent = "Send request";
  }
  reqForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("rq-submit").disabled) return;
    $("rq-error").hidden = true;
    // Say what's missing right above the button: the browser's own bubble is easy to miss on a phone.
    const missing = [...reqForm.querySelectorAll("input, textarea")].find((f) => !f.checkValidity() || (f.required && !f.value.trim()));
    if (missing) {
      const name = missing.name === "Reply to" ? "your email or Instagram handle" : missing.name === "Desired price (USD)" ? "your desired price (numbers only)" : missing.name.toLowerCase();
      $("rq-error").textContent = `Please fill in: ${name}`;
      $("rq-error").hidden = false;
      return;
    }
    $("rq-submit").disabled = true;
    $("rq-submit").textContent = "Sending…";
    const photo = await MSTR_SEND.shrinkPhoto($("rq-photo").files[0]);
    const out = await MSTR_SEND.sendRequest(reqForm, "item", photo);
    requestReady();
    if (out.ok) {
      reqForm.reset();
      if ($("request").open) $("request").close();
      toast("Request sent ✓ I'll get back to you soon");
    } else {
      $("rq-error").textContent = out.error;
      $("rq-error").hidden = false;
    }
  });
  // re-enable the button if the shopper comes back with the Back button
  window.addEventListener("pageshow", requestReady);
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
    let h = location.hash;
    // a shared link never opens straight into the zoom view
    if (fromLink && h.endsWith("&zoom")) {
      h = h.slice(0, -5);
      history.replaceState(null, "", location.pathname + location.search + h);
    }
    if (!h.endsWith("&zoom") && zoom.open) zoom.close();
    if (!h.startsWith("#item-") && $("modal").open) $("modal").close();
    if (h !== "#request" && $("request").open) $("request").close();
    if (h !== "#order" && $("order").open) $("order").close();
    if (h !== "#cart") closeCart();
    if (h !== "#menu") closeMenu(false);

    if (h.startsWith("#item-")) {
      let id = h.slice(6).split("&")[0];
      try { id = decodeURIComponent(id); } catch (e) {} // a mangled link
      const it = byId.get(id);
      if (it) {
        if (!current || String(current.id) !== String(it.id)) openItem(it);
        if (h.endsWith("&zoom") && !zoom.open) openZoom(photoIdx); // Forward button
      } else {
        history.replaceState(null, "", location.pathname + location.search);
        if (fromLink) setTimeout(() => toast("Sorry, that item has sold or is no longer listed"), 300);
      }
    } else if (h === "#cart") openCart();
    else if (h === "#menu") openMenu();
    else if (h === "#request") openRequest();
    else if (h === "#order") {
      if (cart.length) openOrder();
      else history.replaceState(null, "", location.pathname + location.search); // nothing to order
    }
  }
  window.addEventListener("popstate", () => syncPopups(false));

  // ---------- cards lean gently toward the mouse, with a soft holo gleam ----------
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const grid = $("grid");
    grid.addEventListener("pointermove", (e) => {
      const c = e.target.closest(".card");
      if (!c || e.pointerType !== "mouse") return;
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty("--ry", ((x - 0.5) * 2).toFixed(2) + "deg"); // at most 1° each way (was 2.5°)
      c.style.setProperty("--rx", ((0.5 - y) * 2).toFixed(2) + "deg");
      c.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
      c.style.setProperty("--my", (y * 100).toFixed(1) + "%");
      c.style.setProperty("--fx", (x * 100).toFixed(1) + "%");
      c.style.setProperty("--fy", (y * 100).toFixed(1) + "%");
    });
    grid.addEventListener("pointerout", (e) => {
      const c = e.target.closest(".card");
      if (c && !c.contains(e.relatedTarget)) ["--rx", "--ry"].forEach((p) => c.style.removeProperty(p));
    });
  }

  // ---------- back-to-top button (appears once you've scrolled down) ----------
  const toTop = $("to-top");
  let topTick = false;
  window.addEventListener("scroll", () => {
    if (topTick) return;
    topTick = true;
    requestAnimationFrame(() => {
      toTop.classList.toggle("show", window.scrollY > 900);
      topTick = false;
    });
  }, { passive: true });
  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    const brand = document.querySelector(".brand");
    if (brand) brand.focus({ preventScroll: true });
  });

  render();
  refreshCartUI();
  refreshFavUI();
  renderRecent();
  // opened from a shared search link: jump to the results
  if ((startQuery || filtersOn()) && !location.hash) {
    setTimeout(() => {
      const y = $("shop").getBoundingClientRect().top + window.scrollY - document.querySelector(".top").offsetHeight - 8;
      window.scrollTo({ top: y });
    }, 50);
  }
  if (location.hash) syncPopups(true);
})();
