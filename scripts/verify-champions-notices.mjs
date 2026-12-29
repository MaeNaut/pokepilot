import { appendFileSync, readFileSync } from "node:fs";
import { verifiedNoticeLines } from "./lib/championsSources.mjs";

const { notices } = JSON.parse(readFileSync("scripts/champions-baseline.json", "utf8"));
const block = readFileSync(process.env.CHAMPIONS_NOTICE_FILE, "utf8");
const lines = verifiedNoticeLines(block, notices);
for (const line of lines) console.log(line);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, "Verified notice evidence (SHA-256): " + (lines.length - 1) + " passed.\n");
}
