import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { catalogs, championsRevision } from "./lib/championsRevision";

const target = process.argv.includes("--production") ? "Production" : "QA";
const base = target === "Production" ? "https://pokepilot.app/" : "https://qa-pokepilot.pokepilot-ai.workers.dev/";
const revision = championsRevision();
const files = new Map(catalogs.map(file => [file + "?v=" + revision, readFileSync("public/" + file, "utf8")]));
files.set("", readFileSync("dist/index.html", "utf8"));
for (const locale of ["en", "ko"]) {
  for (const tool of ["damage-calculator", "team-builder"]) {
    const path = locale + "/" + tool + ".html";
    files.set(path, readFileSync("dist/" + path, "utf8"));
  }
}

// Vite can emit CR-CR-LF at the end of a noscript block on Windows.
function normalize(path: string, content: string) {
  return path === "" || path.endsWith(".html") ? content.replace(/\r+\n/g, "\n") : content.replaceAll("\r\n", "\n");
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
if (files.size) throw new Error(target + " build mismatch: " + [...files.keys()].map(path => path || "/").join(", "));
console.log(target + " index and four deployed catalogs match revision " + revision);
