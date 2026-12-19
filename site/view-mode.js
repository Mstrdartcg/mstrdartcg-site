// Runs in <head> before the page draws: the Individual Items page (items.html or ?view=items)
// shows only the shop. Kept in its own file so the Content Security Policy needs no inline scripts.
if (/\/items(\.html)?$/.test(location.pathname) || new URLSearchParams(location.search).get("view") === "items") document.documentElement.classList.add("view-items");
