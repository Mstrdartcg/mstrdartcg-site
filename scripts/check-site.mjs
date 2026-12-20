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
for (const dir of ["item", "drop"]) {
  let names = [];
  try { names = await readdir(new URL(dir + "/", site)); } catch (e) { /* folder not built this run */ }
  for (const name of names) files[`${dir}/${name}`] = dir === "item" ? await readFile(new URL(`${dir}/${name}`, site), "utf8") : "";
}

// listings.js as it was before this run's eBay sync (the last saved copy)
let previousListings = "";
try {
  previousListings = execFileSync("git", ["show", "HEAD:site/listings.js"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
} catch (e) { /* no git history: skip the comparison */ }

const { errors, warnings, notes } = runChecks(files, {
  previousListings,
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
