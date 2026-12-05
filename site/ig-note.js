// Visitors who open the site from an Instagram link browse inside Instagram's
// own browser. There, any link to Instagram (the DM chat or the profile) jumps
// into the Instagram app and closes this page, and Back doesn't return here.
// So, only inside Instagram's browser, show a short note first explaining how
// to get back. Everyone else goes straight to Instagram as before.
// (Add ?inapp=1 to a page address to see the note in a normal browser.)
(function () {
  const inInstagram = /\bInstagram\b/i.test(navigator.userAgent || "") || /[?&]inapp=1\b/.test(location.search);
  if (!inInstagram) return;
  const handle = ((window.SITE_CONFIG || {}).instagramHandle) || "mstrdartcg";
  const isIg = (a) => /^https:\/\/(ig\.me|(www\.)?instagram\.com)\//i.test(a.href || "");

  let dlg = null;
  let target = "";
  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "ig-note";
    dlg.setAttribute("aria-labelledby", "ig-note-title");
    const h = document.createElement("h2");
    h.id = "ig-note-title";
    h.textContent = "Heads up: this closes the site";
    const p = document.createElement("p");
    p.append(
      "You're browsing inside Instagram, so opening Instagram will close this page. To come back afterwards, tap the link in ",
      Object.assign(document.createElement("strong"), { textContent: "@" + handle + "'s bio" }),
      " again. Your cart, favorites and circled items stay saved."
    );
    const row = document.createElement("div");
    row.className = "ig-note-actions";
    const go = document.createElement("button");
    go.type = "button";
    go.className = "btn insta";
    go.id = "ig-note-go";
    const stay = document.createElement("button");
    stay.type = "button";
    stay.className = "btn ghost";
    stay.textContent = "Stay on the site";
    go.addEventListener("click", () => { dlg.close(); location.assign(target); });
    stay.addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    row.append(go, stay);
    dlg.append(h, p, row);
    document.body.append(dlg);
  }

  // capture phase: runs before the page's own handlers, which still run
  // afterwards (e.g. the order message still gets copied on this tap)
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || !isIg(a) || e.defaultPrevented) return;
    e.preventDefault();
    if (!dlg) build();
    target = a.href;
    dlg.querySelector("#ig-note-go").textContent = /^https:\/\/ig\.me\//i.test(target) ? "Open the Instagram chat" : "Open Instagram";
    if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); }
    else if (confirm(dlg.querySelector("p").textContent)) location.assign(target);
  }, true);
})();
