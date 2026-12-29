// Sends the "Request an item" and stock drop forms to the shop's own receiver
// (workers/request-worker.js) without leaving the page.
//
// sendRequest(form, kind, photo) resolves to:
//   { ok: true }              sent
//   { ok: false, error }      the shopper needs to fix something (text to show)
// If the receiver can't be reached or has a problem, the form is sent the backup
// way instead (FormSubmit: slower, and it leaves the page).
(function () {
  const url = (window.SITE_CONFIG || {}).requestUrl;

  // Phone photos are often 3 to 8 MB. A smaller copy sends much faster and is still sharp.
  async function shrinkPhoto(file) {
    if (!file || file.size < 700 * 1024) return file;
    try {
      // a phone that takes too long over this sends the photo as it is
      const bmp = await Promise.race([createImageBitmap(file), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 6000))]);
      const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; // see-through pictures would turn black as a JPEG
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
      bmp.close();
      const blob = await new Promise((done) => cv.toBlob(done, "image/jpeg", 0.85));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    } catch (e) {
      return file; // a type this browser can't open: send it as it is
    }
  }

  async function sendRequest(form, kind, photo) {
    const backup = () => {
      const btn = form.querySelector("[type=submit]");
      if (btn) btn.textContent = "Still sending, up to a minute…";
      form.submit();
      return new Promise(() => {}); // the page is leaving
    };
    if (!url) return backup();
    const data = new FormData(form);
    data.set("kind", kind);
    data.delete("attachment");
    if (photo) data.set("attachment", photo, photo.name);
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), photo ? 45000 : 12000);
    try {
      const res = await fetch(url, { method: "POST", body: data, signal: stop.signal });
      const out = await res.json();
      if (res.ok && out.ok) return { ok: true };
      if ([400, 413, 429].includes(res.status) && out.error) return { ok: false, error: out.error };
    } catch (e) { /* no answer, or not from the receiver */ } finally { clearTimeout(timer); }
    return backup();
  }

  window.MSTR_SEND = { sendRequest, shrinkPhoto };
})();
