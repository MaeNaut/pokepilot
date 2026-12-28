import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { catalogs, championsRevision } from "./lib/championsRevision";

const base = "https://qa-pokepilot.pokepilot-ai.workers.dev/";
const revision = championsRevision();
const files = new Map(catalogs.map(file => [file + "?v=" + revision, readFileSync("public/" + file, "utf8")]));
files.set("", readFileSync("dist/index.html", "utf8"));

// Vite can emit CR-CR-LF at the end of a noscript block on Windows.
function normalize(path: string, content: string) {
  return path === "" ? content.replace(/\r+\n/g, "\n") : content.replaceAll("\r\n", "\n");
}

for (let attempt = 0; attempt < 8 && files.size; attempt++) {
  if (attempt) await wait(5000);
  for (const [path, expected] of files) {
    const response = await fetch(base + path, { redirect: "error", signal: AbortSignal.timeout(20000) });
    if (response.ok && normalize(path, await response.text()) === normalize(path, expected)) {
      files.delete(path);
    }
  }
}
if (files.size) throw new Error("QA build mismatch: " + [...files.keys()].map(path => path || "/").join(", "));
console.log("QA index and four deployed catalogs match revision " + revision);
