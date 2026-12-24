// Instagram carousel: shows your latest posts. The posts come from
// instagram-feed.js, which GitHub refreshes from your Behold.so feed
// (feed link is set in .github/workflows/update-site.yml).
(function () {
  const cfg = window.SITE_CONFIG;
  const $ = (id) => document.getElementById(id);
  const section = $("insta");
  const track = $("insta-track");
  const dots = $("insta-dots");
  const profileUrl = `https://www.instagram.com/${cfg.instagramHandle}/`;

  const follow = $("insta-follow");
  follow.href = profileUrl;
  follow.textContent = `Follow @${cfg.instagramHandle}`;
  section.hidden = false;

  // Pick a good image for a post from a Behold feed item.
  function imageFor(p) {
    const s = p.sizes || {};
    return (s.medium && s.medium.mediaUrl) || (s.large && s.large.mediaUrl) ||
      (p.mediaType === "VIDEO" ? p.thumbnailUrl : p.mediaUrl) || p.thumbnailUrl || "";
  }
  const safeLink = (u) => (/^https:\/\/(www\.)?instagram\.com\//.test(u || "") ? u : profileUrl);

  function slide(p) {
    const a = document.createElement("a");
    a.className = "slide";
    a.href = safeLink(p.permalink);
    a.target = "_blank";
    a.rel = "noopener";

    const ph = document.createElement("div");
    ph.className = "ph";
    const img = document.createElement("img");
    img.loading = "lazy";
    img.src = imageFor(p);
    img.alt = (p.prunedCaption || p.caption || "Instagram post").slice(0, 120);
    ph.appendChild(img);
    if (p.mediaType === "VIDEO") {
      const tag = document.createElement("span");
      tag.className = "vtag";
      tag.textContent = "▶ Video";
      ph.appendChild(tag);
    } else if (p.mediaType === "CAROUSEL_ALBUM") {
      const tag = document.createElement("span");
      tag.className = "vtag";
      tag.textContent = "❏ Album";
      ph.appendChild(tag);
    }

    const cap = document.createElement("p");
    cap.className = "cap";
    cap.textContent = p.prunedCaption || p.caption || "";
    const more = document.createElement("span");
    more.className = "more";
    more.append("View on Instagram", Object.assign(document.createElement("span"), { className: "arr arr-r" }));

    a.append(ph, cap, more);
    return a;
  }

  // ---------- carousel behaviour ----------
  let timer = null;
  let paused = false;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const step = () => {
    const first = track.children[0];
    if (!first) return 0;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return first.getBoundingClientRect().width + gap;
  };
  const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
  const current = () => Math.round(track.scrollLeft / (step() || 1));

  function go(i) { track.scrollTo({ left: i * step(), behavior: "smooth" }); }
  function next() { atEnd() ? go(0) : go(current() + 1); }
  function prev() { track.scrollLeft <= 4 ? go(track.children.length) : go(current() - 1); }

  // One dot per stop (on wide screens several posts show at once,
  // so there are fewer stops than posts).
  function buildDots() {
    const s = step();
    const stops = s ? Math.max(1, Math.round((track.scrollWidth - track.clientWidth) / s) + 1) : 1;
    if (dots.children.length !== stops) {
      dots.replaceChildren(...Array.from({ length: stops }, (_, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("aria-label", `Show position ${i + 1}`);
        b.addEventListener("click", () => { go(i); start(); });
        return b;
      }));
    }
    dots.hidden = stops < 2;
    updateDots();
  }

  function updateDots() {
    const n = dots.children.length;
    const i = atEnd() ? n - 1 : Math.min(current(), n - 1);
    [...dots.children].forEach((d, k) => {
      d.classList.toggle("on", k === i);
      d.setAttribute("aria-current", k === i ? "true" : "false");
    });
  }

  function start() {
    stop();
    if (!reduceMotion) timer = setInterval(() => { if (!paused && !document.hidden) next(); }, 4500);
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }

  function render(posts) {
    posts = (posts || []).filter((p) => imageFor(p)).slice(0, cfg.instagramPostCount || 5);
    if (!posts.length) return;
    track.replaceChildren(...posts.map(slide));
    $("insta-carousel").hidden = false;
    section.classList.add("has-posts");
    buildDots();
    start();
  }

  $("insta-next").addEventListener("click", () => { next(); start(); });
  $("insta-prev").addEventListener("click", () => { prev(); start(); });
  track.addEventListener("scroll", () => requestAnimationFrame(updateDots), { passive: true });
  window.addEventListener("resize", () => { if (track.children.length) buildDots(); });
  const carousel = $("insta-carousel");
  carousel.addEventListener("mouseenter", () => (paused = true));
  carousel.addEventListener("mouseleave", () => (paused = false));
  carousel.addEventListener("focusin", () => (paused = true));
  carousel.addEventListener("focusout", () => (paused = false));
  track.addEventListener("touchstart", () => { paused = true; }, { passive: true });
  track.addEventListener("touchend", () => { setTimeout(() => (paused = false), 4000); }, { passive: true });

  // Exposed so the carousel can be previewed with sample posts.
  window.renderInstagram = render;

  // Posts are saved into instagram-feed.js by GitHub a few times a day.
  if (Array.isArray(window.INSTAGRAM_POSTS)) render(window.INSTAGRAM_POSTS);
})();
