import { appendFileSync, readFileSync } from "node:fs";
import { verifiedNoticeLines } from "./lib/championsSources.mjs";
import { reviewHistory, reviewQueue } from "./lib/championsDecisions.mjs";

const { notices } = JSON.parse(readFileSync("scripts/champions-baseline.json", "utf8"));
const block = readFileSync(process.env.CHAMPIONS_NOTICE_FILE, "utf8");
const lines = verifiedNoticeLines(block, notices);
const rows = lines.slice(0, -1).map(line => JSON.parse(line.slice("ChampionsVerifiedNoticeV1 ".length)));
const history = process.env.CHAMPIONS_REVIEW_HISTORY === "github" ? await reviewHistory() : new Map();
const queue = reviewQueue(rows, history, process.env.CHAMPIONS_SOURCE);
for (const line of lines) console.log(line);
console.log("ChampionsReviewQueueV1 " + JSON.stringify(queue));
const report = [
  "Verified notice evidence (SHA-256): " + rows.length + " passed.",
  ...queue.recorded.map(row => "- Recorded: " + row.id + " / " + row.status + " (#" + row.issue + ")"),
  ...queue.pending.map(key => "- Review: New or edited notice: https://champions-news.pokemon-home.com/ko/page/" + key.split(":")[0] + ".html"),
].join("\n") + "\n";
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, "review=" + (queue.pending.length > 0) + "\nclose=" + (queue.close ?? "") + "\n");
}
