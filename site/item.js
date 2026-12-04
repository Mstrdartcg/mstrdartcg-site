// Item pages: tap a thumbnail to show that photo.
document.querySelectorAll(".ip-thumb").forEach((b) => {
  b.addEventListener("click", () => {
    const main = document.getElementById("ip-photo");
    if (main) main.src = b.dataset.src;
    const wrap = document.getElementById("ip-main");
    if (wrap) wrap.style.setProperty("--ph", `url("${b.dataset.src.replace(/["\\\n]/g, encodeURIComponent)}")`);
    document.querySelectorAll(".ip-thumb").forEach((x) => x.classList.toggle("active", x === b));
  });
});
