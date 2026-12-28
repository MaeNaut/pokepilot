import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const catalogs = ["battle", "regulation", "items", "abilities"].map(name => "data/showdown-" + name + "-md.json");

export function championsRevision() {
  const hash = createHash("sha256");
  for (const file of catalogs) hash.update(readFileSync("public/" + file, "utf8").replaceAll("\r\n", "\n"));
  return hash.digest("hex").slice(0, 16);
}
