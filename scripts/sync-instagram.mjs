// Fetches your latest Instagram posts from your Behold.so JSON feed and
// saves them into site/instagram-feed.js.
//
// Doing this on GitHub (a few times a day) instead of in each visitor's
// browser keeps you far under Behold's free plan view limit.
//
// Needs: INSTAGRAM_FEED_URL (set in .github/workflows/update-site.yml)

import { writeFile } from "node:fs/promises";

const FEED_URL = process.env.INSTAGRAM_FEED_URL;
const OUT = new URL("../site/instagram-feed.js", import.meta.url);
const MAX_POSTS = 6;

if (!FEED_URL) {
  console.warn("No INSTAGRAM_FEED_URL set. Keeping existing Instagram posts.");
  process.exit(0);
}

try {
  const res = await fetch(FEED_URL);
  if (!res.ok) throw new Error(`Behold feed returned ${res.status}`);
  const data = await res.json();
  const raw = Array.isArray(data) ? data : data.posts || [];

  const posts = raw.slice(0, MAX_POSTS).map((p) => ({
    id: p.id,
    permalink: p.permalink,
    mediaType: p.mediaType,
    timestamp: p.timestamp,
    prunedCaption: p.prunedCaption || "",
    // Behold-hosted image copies (these don't expire like Instagram's own links)
    sizes: {
      medium: p.sizes?.medium ? { mediaUrl: p.sizes.medium.mediaUrl } : undefined,
      large: p.sizes?.large ? { mediaUrl: p.sizes.large.mediaUrl } : undefined,
    },
  }));

  if (!posts.length) {
    console.warn("Feed returned no posts. Keeping existing Instagram posts.");
    process.exit(0);
  }

  await writeFile(
    OUT,
    "// Generated automatically from your Behold.so Instagram feed. Do not edit by hand.\n" +
      "window.INSTAGRAM_POSTS = " + JSON.stringify(posts, null, 1) + ";\n"
  );
  console.log(`Saved ${posts.length} Instagram posts.`);
} catch (e) {
  // Never block the site update because of Instagram.
  console.warn("Could not update Instagram posts:", e.message);
}
