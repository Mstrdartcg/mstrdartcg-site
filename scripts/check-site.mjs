// Checks the built site before it is published (see .github/workflows/update-site.yml).
// The checks themselves are in scripts/site-checks.mjs.
// Exit code 1 = a problem visitors would see: the publish step is skipped and the
// live site stays as it was. Warnings are shown on the GitHub run but don't stop it.
//
// ALLOW_BIG_DROP=true lets a large fall in the listing count through (for a run
// started by hand after ending many eBay listings on purpose).

import { readFile, readdir, appendFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { runChecks } from "./site-checks.mjs";

const site = new URL("../site/", import.meta.url);
const files = {};
for (const name of await readdir(site)) {
  if (/\.(html|js|xml)$/.test(name)) files[name] = await readFile(new URL(name, site), "utf8");
  else if (/\.\w+$/.test(name)) files[name] = ""; // images etc.: only need to know they exist
}
// Every file in every folder (fonts/, drop/, item/ ...) counts for "does this link exist".
// Only the item and archive pages are read, because they are checked like the other pages.
async function addFolder(dir) {
  for (const ent of await readdir(new URL(dir, site), { withFileTypes: true })) {
    const path = dir + ent.name;
    if (ent.isDirectory()) await addFolder(path + "/");
    else files[path] = /^(item|archive)\/[^/]+\.html$/.test(path) ? await readFile(new URL(path, site), "utf8") : "";
  }
}
for (const ent of await readdir(site, { withFileTypes: true })) {
  if (ent.isDirectory()) await addFolder(ent.name + "/");
}

// listings.js as it was before this run's eBay sync (the last saved copy)
let previousListings = "";
try {
  previousListings = execFileSync("git", ["show", "HEAD:site/listings.js"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
} catch (e) { /* no git history: skip the comparison */ }

// stock drop words that are not Pokémon (one per line, # = comment)
let nonPokemon = [];
try {
  nonPokemon = (await readFile(new URL("drop-tag-nonpokemon.txt", import.meta.url), "utf8"))
    .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
} catch (e) { /* missing: runChecks warns */ }

const { errors, warnings, notes } = runChecks(files, {
  previousListings,
  nonPokemon,
  expectPins: process.env.GITHUB_ACTIONS === "true",
  allowBigDrop: process.env.ALLOW_BIG_DROP === "true",
});

const gh = !!process.env.GITHUB_ACTIONS;
for (const n of notes) console.log(n);
for (const w of warnings) console.log(gh ? `::warning title=Site check::${w}` : `WARNING: ${w}`);
for (const e of errors) console.log(gh ? `::error title=Site check::${e}` : `PROBLEM: ${e}`);
console.log(errors.length ? `${errors.length} problem(s): not publishing.` : `All checks passed${warnings.length ? ` (${warnings.length} warning(s))` : ""}.`);

if (process.env.GITHUB_STEP_SUMMARY) {
  const list = (title, xs) => xs.length ? `### ${title}\n${xs.map((x) => `- ${x}`).join("\n")}\n\n` : "";
  await appendFile(process.env.GITHUB_STEP_SUMMARY,
    `## Site check: ${errors.length ? "❌ not published" : "✅ passed"}\n\n` +
    list("Problems (site not published)", errors) + list("Warnings", warnings) + list("Notes", notes));
}
process.exit(errors.length ? 1 : 0);
