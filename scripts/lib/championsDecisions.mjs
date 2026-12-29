import { createHash } from "node:crypto";

const title = "Champions: review official updates";
const marker = /^ChampionsReviewV1 (\d+:[a-f0-9]{64}) (no-change|applied|scheduled|hold|reopen)(?: (\S+))?$/;

async function* pages(path, get) {
  for (let page = 1; ; page++) {
    const rows = await get(path + "&per_page=100&page=" + page);
    if (!Array.isArray(rows)) throw new Error("Invalid Champions review history");
    yield* rows;
    if (rows.length < 100) return;
  }
}

async function github(path) {
  const response = await fetch("https://api.github.com/repos/MaeNaut/pokepilot/" + path, {
    headers: { Authorization: "Bearer " + process.env.GH_TOKEN },
    redirect: "error", signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("Cannot read Champions review history: " + response.status);
  return response.json();
}

// Only owner decisions on the detector's review issues count, including closed issues.
export async function reviewHistory(get = github) {
  const records = new Map();
  for await (const issue of pages("issues?state=all", get)) {
    if (issue.pull_request || issue.user?.login !== "github-actions[bot]" ||
        issue.title !== title || !issue.comments || !Number.isSafeInteger(issue.number)) continue;
    for await (const comment of pages("issues/" + issue.number + "/comments?sort=created", get)) {
      if (comment.user?.login !== "MaeNaut" || !Number.isSafeInteger(comment.id)) continue;
      for (const line of comment.body.split(/\r?\n/)) {
        const match = marker.exec(line);
        if (!match) continue;
        const [, key, status, value] = match;
        const prior = records.get(key);
        if (prior && prior.comment > comment.id) continue;
        records.set(key, { status, value, comment: comment.id, issue: issue.number, open: issue.state === "open" });
      }
    }
  }
  return records;
}

function active(record, context, now) {
  if (!record) return false;
  const { status, value } = record;
  if (status === "no-change") return value === undefined;
  if (status === "applied") return /^[1-9]\d*$/.test(value);
  if (status === "hold") return value === context;
  if (status !== "scheduled" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return false;
  const time = Date.parse(value);
  return time > now && new Date(time).toISOString() === value.replace("Z", ".000Z");
}

export function reviewQueue(notices, history, source = "", now = Date.now()) {
  const revisions = notices.map(row => row.id + ":" + row.hash).sort();
  const context = createHash("sha256").update(JSON.stringify([revisions, source])).digest("hex");
  const pending = [];
  const recorded = [];
  const resolved = new Set();
  for (const { id, hash, changed } of notices) {
    if (!changed) continue;
    const key = id + ":" + hash;
    const decision = history.get(key);
    if (!active(decision, context, now)) {
      pending.push(key);
      continue;
    }
    recorded.push({ id, status: decision.status, issue: decision.issue, comment: decision.comment });
    if (decision.open) resolved.add(decision.issue);
  }
  return { context, pending, recorded, close: !pending.length && resolved.size === 1 ? [...resolved][0] : null };
}
