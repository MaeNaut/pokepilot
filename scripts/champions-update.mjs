import { appendFile, copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { generateShowdownCatalogs } from "./generate-showdown-catalogs.mjs";
import { logNotices, sources } from "./lib/championsSources.mjs";
import { compareCatalogs, compareSources, paths } from "./lib/championsReview.mjs";

const read = async file => JSON.parse(await readFile(file, "utf8"));
const load = async dir => Object.fromEntries(await Promise.all(Object.entries(paths)
  .map(async ([name, file]) => [name, await read(join(dir, file))])));
const config = await read("scripts/champions-baseline.json");
const summary = async lines => {
  const text = lines.join("\n") + "\n";
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, text);
};

const current = await sources(config, process.env.GITHUB_ACTIONS === "true" ? logNotices : undefined);
const { review, hold } = compareSources(config, current);
await summary([
  "## Champions " + config.regulation + " / " + current.season,
  "- Official: " + current.roster.length + " forms, " + current.items.length + " items",
  ...current.formats.map(f => "- " + [f.format, f.date, f.season, f.count].join(" / ")),
  ...review.map(reason => "- Review: " + reason),
  ...hold.map(reason => "- Blocked: " + reason),
]);
if (process.argv.includes("--fingerprints")) {
  console.log(JSON.stringify({ notices: current.notices, fingerprints: current.fingerprints }, null, 2));
}
if (hold.length) throw new Error("Review official data before regenerating catalogs");

await mkdir(".tmp", { recursive: true });
const staging = resolve(".tmp");
const dir = await mkdtemp(join(staging, "champions-"));
if (dirname(dir) !== staging) throw new Error("Invalid staging path");
try {
  await generateShowdownCatalogs(dir);
  const result = compareCatalogs(await load("."), await load(dir), current);
  const changed = result.changed.length > 0;
  await summary([
    changed ? "### Candidate: " + result.changed.join(", ") : "No catalog change (timestamps ignored).",
    ...Object.entries(result.delta).map(([key, ids]) => "- " + key + ": " + ids.length + " " +
      ids.filter(id => /^[a-z0-9]+$/.test(id)).slice(0, 30).join(", ")),
    ...result.hold.map(reason => "- Blocked: " + reason),
  ]);
  if (result.hold.length) throw new Error("Unsafe catalog change: manual review required");
  if (changed && process.argv.includes("--apply")) {
    for (const key of result.changed) await copyFile(join(dir, paths[key]), paths[key]);
  }
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, "changed=" + changed + "\nreview=" + (review.length > 0) + "\n");
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
