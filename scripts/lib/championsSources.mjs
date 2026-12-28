import { createHash } from "node:crypto";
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

export function officialArticles(data, currentId, sinceId, now = Date.now()) {
  if (!Array.isArray(data) || !data.some(row => row.id === currentId && row.kindTxt === "레귤레이션")) {
    throw new Error("Current regulation is missing from the official news feed");
  }
  const latest = data.filter(row => /^「랭크배틀 시즌 M-\d+」/.test(row.title) &&
    Number(row.stAt) * 1000 <= now && Number(row.endAt) * 1000 >= now)
    .sort((a, b) => b.stAt - a.stAt)[0];
  if (!latest) throw new Error("Missing ranked season");
  const articles = data.filter(row => Number(row.id) >= Number(sinceId) &&
    (row.kindTxt === "레귤레이션" || /업데이트|밸런스|이상 현상|오류 수정|사용 금지/.test(row.title)));
  if (articles.some(row => !/^\d+$/.test(row.id)) || !/^\d+$/.test(latest.id)) {
    throw new Error("Unexpected news identifier");
  }
  return { articles, latest };
}

async function article(id) {
  const doc = new JSDOM(await get(news + "page/" + id + ".html")).window.document;
  const body = doc.querySelector("article");
  if (!body?.textContent.trim()) throw new Error("Invalid official notice " + id);
  return { body, text: body.textContent.replace(/\s+/g, " ").trim() };
}

export async function readOfficial(config) {
  const { articles, latest } = officialArticles(JSON.parse(await get(news + "json/list.json")).data, config.id, config.sinceId);
  const season = "M" + latest.title.match(/M-(\d+)/)[1];
  const seasonText = (await article(latest.id)).text;
  if (!seasonText.includes("레귤레이션 " + config.regulation)) {
    throw new Error("New ranked rules or unrecognized season notice: " + latest.id);
  }
  const notices = {};
  const review = [];
  let roster, items;
  for (const row of articles) {
    const { body, text } = await article(row.id);
    const hash = digest(JSON.stringify([text, row.stAt, row.endAt]));
    notices[row.id] = hash;
    if (row.kindTxt === "레귤레이션" && row.id !== config.id) review.push("New regulation: " + row.id);
    if (config.notices[row.id] !== hash) review.push("New or edited notice: " + news + "page/" + row.id + ".html");
    if (row.id !== config.id) continue;
    if (!text.includes(config.regulation) || !(Number(row.endAt) * 1000 > Date.now())) {
      throw new Error("Regulation expired or no longer matches");
    }
    const links = Array.from(body.querySelectorAll("a[href]"), a => a.href);
    const url = links.find(link => /^https:\/\/web-view\.app\.pokemonchampions\.jp\/battle\/pages\/events\/[a-z0-9]+\/ko\/pokemon\.html$/.test(link));
    if (!url || !links.includes(url.replace("pokemon.html", "item.html"))) throw new Error("Invalid official rule links");
    roster = officialRoster(await get(url));
    const doc = new JSDOM(await get(url.replace("pokemon.html", "item.html"))).window.document;
    items = Array.from(doc.querySelectorAll("article .grid p"), p => p.textContent.trim().replace(/^・/, ""));
    if (!items.length || items.some(name => !name)) throw new Error("Empty item list");
  }
  return { season, review, notices, roster, items };
}

export async function sources(config) {
  const [official, calc, scripts, abilities, index] = await Promise.all([
    readOfficial(config),
    get("https://registry.npmjs.org/@smogon%2fcalc/latest"),
    get(mod + "scripts.ts"), get(mod + "abilities.ts"),
    get("https://championsbattledata.com/api"),
  ]);
  const usage = JSON.parse(index);
  const formats = ["singles", "doubles"].map(format => {
    const snapshot = parseBattleUsageIndex(usage, format);
    return { format, season: snapshot.season, date: snapshot.sourceDate, count: snapshot.sets.length };
  });
  return {
    ...official, formats,
    fingerprints: {
      roster: digest(JSON.stringify(official.roster)), items: digest(JSON.stringify(official.items)),
      scripts: digest(scripts), abilities: digest(abilities), calc: JSON.parse(calc).version,
    },
  };
}
