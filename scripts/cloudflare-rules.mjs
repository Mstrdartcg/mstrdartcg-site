// Writes site/_redirects and site/_headers, which Cloudflare reads when it hosts the site.
// Run last, after every page has been built, so all of them are covered.
// The aim: every address answers the way it did on GitHub Pages.
import { readdir, writeFile } from "node:fs/promises";

const site = new URL("../site/", import.meta.url);
const all = await readdir(site, { recursive: true });
const pages = all.map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith(".html")).sort();

const rules = [];
for (const f of pages) {
  if (f === "404.html") continue;
  if (f === "index.html") {
    rules.push("/ /index.html 200");
  } else if (f.endsWith("/index.html")) {
    const folder = "/" + f.slice(0, -"/index.html".length);
    rules.push(`${folder}/ ${folder}/index.html 200`); // the folder's own page
    rules.push(`${folder} ${folder}/ 301`);
  } else {
    // GitHub also answers /about for /about.html: send it to the full address
    rules.push(`/${f.slice(0, -".html".length)} /${f} 301`);
  }
}
if (rules.length > 2000) throw new Error(`${rules.length} address rules: Cloudflare allows 2,000`);
await writeFile(new URL("_redirects", site), rules.join("\n") + "\n");

const headers = `# the workers.dev copy must never show up in Google
https://:project.:account.workers.dev/*
  X-Robots-Tag: noindex

# no other site may show these pages inside its own (stops click tricks), and browsers must not guess file types
/*
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
  X-Content-Type-Options: nosniff

# photos keep the same name for good, so browsers may keep them for a day
/drop/*
  Cache-Control: public, max-age=86400
/archive/img/*
  Cache-Control: public, max-age=86400
/fonts/*
  Cache-Control: public, max-age=86400
`;
await writeFile(new URL("_headers", site), headers);
console.log(`Cloudflare rules: ${rules.length} for ${pages.length} pages, ${all.length} files and folders in all`);
