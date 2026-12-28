// Read-only replay. The public archive contains current revisions, not every original HTML version.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { logNotices, newsFeed, readOfficial, watchedNotices } from "./lib/championsSources.mjs";

const feed = await newsFeed();
const config = JSON.parse(readFileSync("scripts/champions-baseline.json", "utf8"));
const legacy = { id: "816", sinceId: "816", regulation: "M-C", notices: {} };
const cases = ["866", "877", "878", "882", "885", "905", "908"];
const selected = new Set();
for (const id of cases) {
  const row = feed.find(entry => entry.id === id);
  assert.ok(row, "Historical entry unavailable: " + id);
  const time = Number(row.stAt) * 1000;
  const since = time < Date.parse("2026-12-02T07:00Z") ? legacy.sinceId : config.sinceId;
  const seen = now => watchedNotices(feed, since, now).some(entry => entry.id === id);
  assert.equal(seen(time - 1), false);
  if (seen(time)) selected.add(id);
  console.log("Replay selection", id, selected.has(id) ? "included" : "excluded");
}
assert.deepEqual([...selected], cases.filter(id => id !== "885"));

const collected = new Map();
function capture(records) {
  for (const row of records) {
    if (!selected.has(row.id)) continue;
    const prior = collected.get(row.id);
    if (prior) assert.equal(prior.hash, row.hash);
    else collected.set(row.id, row);
  }
}
await assert.rejects(readOfficial(legacy, {
  data: feed, now: Date.parse("2026-11-25T07:30Z"), report: capture,
}), /Missing matching official item link/);
assert.ok(collected.has("866") && collected.has("877") && collected.has("878"));
console.log("M-C: captured evidence, catalog publication blocked");
const current = await readOfficial(config, {
  data: feed, now: Date.parse("2026-12-27T07:30Z"), report: capture,
});
assert.equal(current.season, "M9");
assert.equal(current.roster.length, 288);
assert.equal(current.items.length, 178);
assert.equal(collected.size, selected.size);
logNotices([...selected].map(id => collected.get(id)));
