import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { parseBattleUsageIndex } from "../../src/api/battleUsageData.ts";

const news = "https://champions-news.pokemon-home.com/ko/";
const mod = "https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/mods/champions/";
export const digest = value => createHash("sha256").update(value).digest("hex");

async function get(url) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(url + ": HTTP " + response.status);
  return response.text();
}

export function officialRoster(html) {
  // Only read the JSON literal. Never evaluate script from the game website.
  const doc = new JSDOM(html).window.document;
  const source = Array.from(doc.scripts).find(s => /const\s+pokemons\s*=/.test(s.text));
  const literal = source?.text.match(/const\s+pokemons\s*=\s*(\[.*?\])\s*;/s);
  const rows = JSON.parse(literal?.[1] ?? "[]");
  if (!rows.length || !rows.every(([id, , name]) => /^\d{4}-\d{3}$/.test(id) && name)) {
    throw new Error("Invalid official roster");
  }
  return rows;
}

export async function newsFeed() {
  const { data } = JSON.parse(await get(news + "json/list.json"));
  if (!Array.isArray(data)) throw new Error("Invalid official news feed");
  return data;
}

export function watchedNotices(data, sinceId, now) {
  const articles = data.filter(row => Number(row.id) >= Number(sinceId) &&
    !(Number(row.stAt) * 1000 > now) &&
    (row.kindTxt === "레귤레이션" || /업데이트|밸런스|이상 현상|오류 수정|사용 금지|점검\s*종료/.test(row.title)));
  if (articles.some(row => !/^\d+$/.test(row.id)) || new Set(articles.map(row => row.id)).size !== articles.length) {
    throw new Error("Invalid or duplicate news identifier");
  }
  return articles;
}

export function officialArticles(data, currentId, sinceId, now = Date.now()) {
  const articles = watchedNotices(data, sinceId, now);
  if (!articles.some(row => row.id === currentId && row.kindTxt === "레귤레이션")) {
    throw new Error("Current regulation is missing from the official news feed");
  }
  const latest = data.filter(row => /^「랭크배틀 시즌 M-\d+」/.test(row.title) &&
    Number(row.stAt) * 1000 <= now && Number(row.endAt) * 1000 >= now)
    .sort((a, b) => b.stAt - a.stAt)[0];
  if (!latest || !/^\d+$/.test(latest.id)) throw new Error("Missing ranked season");
  return { articles, latest };
}

async function article(id, load) {
  const url = news + "page/" + id + ".html";
  const doc = new JSDOM(await load(url)).window.document;
  const body = doc.querySelector("article");
  body?.querySelectorAll("script,style,template,noscript").forEach(node => node.remove());
  if (!body?.textContent.trim()) throw new Error("Invalid official notice " + id);
  const text = body.textContent.replace(/\s+/g, " ").trim();
  const links = Array.from(body.querySelectorAll("a[href]"), a => a.href);
  return { url, text, links };
}

// Keep untrusted text in a single JSON log record, never in Markdown or Actions commands.
export function noticeLog(record) {
  const json = JSON.stringify(record).replace(/:(?=:)|#(?=#)|[\u0085\u2028\u2029\u202a-\u202e\u2066-\u2069]/g,
    char => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"));
  if (Buffer.byteLength(json) > 32_000) throw new Error("Official notice exceeds evidence limit");
  return "ChampionsNoticeV1 " + json;
}

export async function collectNotices(config, data, now, load = get) {
  const articles = watchedNotices(data, config.sinceId, now);
  const notices = {};
  const review = [];
  const records = [];
  let ruleLinks = [];
  for (const { id, title, stAt, endAt, kindTxt } of articles) {
    if (!Number.isFinite(Number(stAt)) || !Number.isFinite(Number(endAt)) || !(Number(endAt) > Number(stAt))) {
      throw new Error("Invalid notice dates: " + id);
    }
    const { url, text, links } = await article(id, load);
    const hash = digest(JSON.stringify([text, stAt, endAt]));
    const changed = config.notices[id] !== hash;
    notices[id] = hash;
    records.push({ id, title, url, stAt, endAt, hash, changed, text });
    if (kindTxt === "레귤레이션" && id !== config.id) review.push("New regulation: " + id);
    if (id === config.id) ruleLinks = links;
  }
  return { notices, review, records, ruleLinks };
}

export async function readOfficial(config, { data, now = Date.now(), load = get, report } = {}) {
  data ??= await newsFeed();
  const { notices, review, records, ruleLinks } = await collectNotices(config, data, now, load);
  // A season transition or a legacy rules page can block publishing, not evidence collection.
  report?.(records);
  const { latest } = officialArticles(data, config.id, config.sinceId, now);
  const season = "M" + latest.title.match(/M-(\d+)/)[1];
  if (!(await article(latest.id, load)).text.includes("레귤레이션 " + config.regulation)) {
    throw new Error("New ranked rules or unrecognized season notice: " + latest.id);
  }
  const rule = records.find(row => row.id === config.id);
  if (!rule.text.includes(config.regulation) || !(Number(rule.endAt) * 1000 > now)) {
    throw new Error("Regulation expired or no longer matches");
  }
  const url = ruleLinks.find(link => /^https:\/\/web-view\.app\.pokemonchampions\.jp\/battle\/pages\/events\/[a-z0-9]+\/ko\/pokemon\.html$/.test(link));
  if (!url) throw new Error("Missing official roster link");
  const roster = officialRoster(await load(url));
  const itemUrl = url.replace("pokemon.html", "item.html");
  if (!ruleLinks.includes(itemUrl)) throw new Error("Missing matching official item link; manual review required");
  const doc = new JSDOM(await load(itemUrl)).window.document;
  const items = Array.from(doc.querySelectorAll("article .grid p"), p => p.textContent.trim().replace(/^・/, ""));
  if (!items.length || items.some(name => !name)) throw new Error("Empty item list");
  return { season, review, notices, roster, items };
}

export function noticeBlock(records) {
  return [...records.map(noticeLog), "ChampionsNoticeEndV1 " + records.length].join("\n");
}

export function stageNotices(records, baseline) {
  const block = noticeBlock(records);
  if (!process.env.CHAMPIONS_NOTICE_FILE) return verifiedNoticeLines(block, baseline);
  writeFileSync(process.env.CHAMPIONS_NOTICE_FILE, block, { flag: "wx" });
  return [];
}

// Verify the serialized evidence, not the in-memory article used to produce it.
// Return nothing to the caller until every record has passed.
export function verifiedNoticeLines(block, baseline) {
  const lines = block.split("\n");
  const end = lines.pop();
  if (!lines.length || end !== "ChampionsNoticeEndV1 " + lines.length) {
    throw new Error("Missing or incomplete Champions notice block");
  }
  const seen = new Set();
  const verified = [];
  for (const line of lines) {
    const prefix = "ChampionsNoticeV1 ";
    if (!line.startsWith(prefix)) throw new Error("Unexpected notice record");
    const record = JSON.parse(line.slice(prefix.length));
    const { id, title, url, stAt, endAt, text, hash, changed } = record;
    if (typeof id !== "string" || !/^\d+$/.test(id) || seen.has(id)) {
      throw new Error("Invalid or duplicate notice ID");
    }
    seen.add(id);
    if (url !== news + "page/" + id + ".html" || typeof title !== "string" || !title.trim() ||
        typeof text !== "string" || !text.trim() || ![stAt, endAt].every(value =>
          (typeof value === "string" || typeof value === "number") &&
          /^\d+$/.test(value) && Number.isSafeInteger(Number(value))) ||
        Number(endAt) <= Number(stAt) || typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) {
      throw new Error("Invalid notice fields: " + id);
    }
    // stAt and endAt can have different JSON types. Never coerce them for hashing.
    if (digest(JSON.stringify([text, stAt, endAt])) !== hash) {
      throw new Error("Notice SHA-256 mismatch: " + id);
    }
    if (changed !== (baseline[id] !== hash)) throw new Error("Incorrect notice review flag: " + id);
    if (noticeLog(record) !== line) throw new Error("Noncanonical notice record: " + id);
    verified.push(line.replace(prefix, "ChampionsVerifiedNoticeV1 "));
  }
  return [...verified, "ChampionsVerifiedEndV1 " + verified.length];
}

export async function sources(config, report) {
  const official = await readOfficial(config, { report });
  const [calc, scripts, abilities, itemMechanics, index] = await Promise.all([
    get("https://registry.npmjs.org/@smogon%2fcalc/latest"),
    get(mod + "scripts.ts"), get(mod + "abilities.ts"), get(mod + "items.ts"),
    get("https://championsbattledata.com/api"),
  ]);
  const usage = JSON.parse(index);
  const formats = ["singles", "doubles"].map(format => {
    const snapshot = parseBattleUsageIndex(usage, format);
    return { format, season: snapshot.season, date: snapshot.sourceDate, count: snapshot.sets.length };
  });
  return {
    ...official, formats, itemMechanics,
    fingerprints: {
      roster: digest(JSON.stringify(official.roster)), items: digest(JSON.stringify(official.items)),
      scripts: digest(scripts), abilities: digest(abilities), itemMechanics: digest(itemMechanics),
      calc: JSON.parse(calc).version,
    },
  };
}
