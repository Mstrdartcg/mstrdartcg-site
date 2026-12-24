// Latest Stock Drop: finds the newest album folder inside the shared Google
// Drive folder set in config.js (dropsFolder), downloads its photos into
// site/drop/ and writes site/drop-feed.js for the website.
// Runs on GitHub (see .github/workflows/update-site.yml).
//
// Needs: DRIVE_API_KEY (a Google API key with the Google Drive API turned on)
// and a dropsFolder link shared as "Anyone with the link".
// The photos are re-downloaded every run and not saved in the repo.

import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import vm from "node:vm";

const site = new URL("../site/", import.meta.url);
const FEED = new URL("drop-feed.js", site);
const DIR = new URL("drop/", site);
const API = "https://www.googleapis.com/drive/v3/files";
const KEY = process.env.DRIVE_API_KEY || "";

async function loadWindowVar(file, name) {
  const ctx = { window: {} };
  try { vm.runInNewContext(await readFile(new URL(file, site), "utf8"), ctx); } catch (e) { return null; }
  return ctx.window[name];
}

// accepts a full Drive link or just the folder ID
function folderId(link) {
  const s = String(link || "").trim();
  const m = s.match(/folders\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || s.match(/^([A-Za-z0-9_-]{10,})$/);
  return m ? m[1] : "";
}

// fetch, but a dropped connection, "slow down" (429) or Google server error is tried again
// (3 tries in all): one hiccup used to hide the whole stock drop until the next run, or
// leave a photo out and shift the numbers of the ones after it.
async function fetchRetry(url) {
  for (let attempt = 1; ; attempt++) {
    let res = null, error = null;
    try { res = await fetch(url); } catch (e) { error = e; }
    if (res && res.status !== 429 && res.status < 500) return res;
    if (attempt >= 3) { if (res) return res; throw error; }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

async function list(q, fields, orderBy) {
  const out = [];
  let pageToken = "";
  do {
    const u = new URL(API);
    u.searchParams.set("q", q);
    u.searchParams.set("fields", `nextPageToken, files(${fields})`);
    u.searchParams.set("orderBy", orderBy);
    u.searchParams.set("pageSize", "200");
    u.searchParams.set("supportsAllDrives", "true");
    u.searchParams.set("includeItemsFromAllDrives", "true");
    u.searchParams.set("key", KEY);
    if (pageToken) u.searchParams.set("pageToken", pageToken);
    const res = await fetchRetry(u);
    if (!res.ok) throw new Error(`Google Drive said ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = await res.json();
    out.push(...(j.files || []));
    pageToken = j.nextPageToken || "";
  } while (pageToken);
  return out;
}

async function download(url, dest) {
  const res = await fetchRetry(url);
  if (!res.ok) throw new Error(`${res.status}`);
  const type = res.headers.get("content-type") || "";
  if (!type.startsWith("image/")) throw new Error(`not an image (${type})`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(dest, buf);
  return buf.length;
}
// Drive's own resized copy (always a JPEG, even for iPhone HEIC photos)
const sized = (thumbLink, px) => (thumbLink ? thumbLink.replace(/=s\d+(-[a-z0-9-]+)?$/i, "") + `=s${px}` : "");

async function writeFeed(drop) {
  const head = "// Latest Stock Drop. Rebuilt on GitHub from the newest Google Drive album\n" +
    "// (scripts/sync-drive.mjs). Don't edit by hand.\n";
  await writeFile(FEED, head + "window.DROP = " + JSON.stringify(drop, null, 2) + ";\n");
}

const cfg = (await loadWindowVar("config.js", "SITE_CONFIG")) || {};
const parent = folderId(cfg.dropsFolder);
if (!KEY || !parent) {
  console.log(!KEY ? "No DRIVE_API_KEY yet: skipping the stock drop." : "No dropsFolder in config.js: skipping the stock drop.");
  await writeFeed(null);
  process.exit(0);
}

try {
  // the newest album folder inside the drops folder (or the folder itself if it has no albums)
  const folders = await list(
    `'${parent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    "id, name, createdTime", "createdTime desc");
  const album = folders[0] || { id: parent, name: "", createdTime: "" };

  const files = (await list(
    `'${album.id}' in parents and mimeType contains 'image/' and trashed = false`,
    "id, name, createdTime, modifiedTime, thumbnailLink, imageMediaMetadata(width, height, rotation)",
    "name_natural")).filter((f) => !/^\./.test(f.name));

  await rm(DIR, { recursive: true, force: true });
  await mkdir(DIR, { recursive: true });
  const photos = [];
  for (const f of files) {
    const big = `${f.id}.jpg`, small = `${f.id}-t.jpg`;
    try {
      try { await download(sized(f.thumbnailLink, 2000), new URL(big, DIR)); }
      catch (e) { await download(`${API}/${f.id}?alt=media&key=${KEY}`, new URL(big, DIR)); }
      let thumb = "drop/" + small;
      try { await download(sized(f.thumbnailLink, 640), new URL(small, DIR)); } catch (e) { thumb = "drop/" + big; }
      const md = f.imageMediaMetadata || {};
      const turned = md.rotation === 1 || md.rotation === 3;
      photos.push({
        id: f.id,
        src: "drop/" + big,
        thumb,
        ...(md.width && md.height ? { w: turned ? md.height : md.width, h: turned ? md.width : md.height } : {}),
      });
    } catch (e) {
      console.log(`::warning::Stock drop photo ${f.name} was left out this run: ${e.message}`);
    }
  }

  const latest = files.map((f) => f.modifiedTime || f.createdTime).filter(Boolean).sort().pop();
  const drop = photos.length ? {
    id: album.id,
    title: album.name || "",
    updatedAt: album.createdTime || latest || "",
    albumUrl: `https://drive.google.com/drive/folders/${album.id}`,
    photos,
  } : null;
  await writeFeed(drop);
  console.log(drop ? `Stock drop "${drop.title}": ${photos.length} photos` : "Stock drop album has no photos yet.");
} catch (e) {
  // never stop the rest of the site from publishing
  console.log(`Couldn't read the stock drop from Google Drive: ${e.message}`);
  console.log("Hiding the stock drop until the next run.");
  await writeFeed(null);
}
