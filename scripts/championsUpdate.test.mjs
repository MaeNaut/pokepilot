import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  collectNotices, noticeBlock, noticeLog, officialArticles, officialRoster, readOfficial, verifiedNoticeLines, watchedNotices,
} from "./lib/championsSources.mjs";
import { compareCatalogs, compareSources, paths } from "./lib/championsReview.mjs";
import { reviewHistory, reviewQueue } from "./lib/championsDecisions.mjs";
import { translateGameName } from "../src/i18n/gameTranslations";
import { createPokemonIndex } from "../src/api/pokemonIndex";
import { normalizeShowdownSnapshot } from "../src/api/showdownData";

const original = Object.fromEntries(Object.entries(paths).map(([key, path]) => [key, JSON.parse(readFileSync(path, "utf8"))]));
const { speciesById } = normalizeShowdownSnapshot(original.battle.species, original.battle.moves);
const official = {
  roster: createPokemonIndex(speciesById).filter(p => p.isSelectorOption && original.regulation.pokemonIds.includes(p.showdownId))
    .map(p => [String(p.sortNumber) + "-000"]),
  items: original.regulation.itemIds.map(id => translateGameName("ko", "items", id, "MISSING")),
};
const config = { notices: { "878": "notice" }, fingerprints: { roster: "abc", calc: "1.0" } };
const current = { ...config, review: [], season: "M10", formats: [{ format: "singles", season: "M10", count: 288 }] };

describe("Champions notice evidence", () => {
  const news = "https://champions-news.pokemon-home.com/ko/page/";
  const rule = { id: "878", kindTxt: "레귤레이션", title: "M-D", stAt: 1, endAt: "100" };
  const season = { id: "884", title: "「랭크배틀 시즌 M-9」 개최 중!", stAt: 2, endAt: "99" };
  const setup = { id: "878", regulation: "M-D", sinceId: "877", notices: {} };
  const patch = { id: "905", title: " 점검 종료 알림", stAt: 3, endAt: "101" };
  const roster = "https://web-view.app.pokemonchampions.jp/battle/pages/events/test/ko/pokemon.html";

  it("picks up maintenance results at publication, including whitespace variations", () => {
    const feed = [patch, { ...patch, id: "908", title: "점검종료 알림" },
      { ...patch, id: "907", title: "점검 실시 알림" }, { ...patch, id: "885", title: "배틀 패스" },
      { ...patch, id: "855" }];
    expect(watchedNotices(feed, "877", 2999)).toEqual([]);
    expect(watchedNotices(feed, "877", 3000).map(row => row.id)).toEqual(["905", "908"]);
    expect(() => watchedNotices([patch, patch], "877", 3000)).toThrow(/duplicate/);
  });

  it("tracks body changes under identical titles without logging HTML or active commands", async () => {
    const scan = (text, notices) => collectNotices({ ...setup, notices }, [patch], 4000, async url => {
      expect(url).toBe(news + "905.html");
      return "<article><script>throw Error()</script>" + text + "</article>";
    });
    const first = await scan("도구 수정", {});
    expect((await scan("도구   수정", first.notices)).records[0].changed).toBe(false);
    const next = await scan("효과 수정\n::warning::bad ##[error]example", first.notices);
    expect(next.records[0].changed).toBe(true);
    const line = noticeLog(next.records[0]);
    expect(line).not.toMatch(/::|##\[|\n|script|throw/);
    expect(JSON.parse(line.slice("ChampionsNoticeV1 ".length))).toEqual(next.records[0]);
    expect(() => noticeLog({ text: "x".repeat(33000) })).toThrow(/limit/);
    await expect(scan("", {})).rejects.toThrow(/Invalid official notice/);
  });

  it("verifies serialized notices before exposing any evidence, retaining numeric and string times", async () => {
    const { records } = await collectNotices(setup, [patch, { ...patch, id: "908" }], 4000,
      async () => "<article>수정 내용 ::warning:: ##[error]</article>");
    const [a, b] = records;
    const baseline = { [a.id]: a.hash };
    const known = { ...a, changed: false };
    const block = noticeBlock([known, b]);
    const lines = verifiedNoticeLines(block, baseline);
    expect(lines.at(-1)).toBe("ChampionsVerifiedEndV1 2");
    expect(lines[0]).toMatch(/^ChampionsVerifiedNoticeV1 /);
    expect(lines[0]).not.toMatch(/::|##\[/);
    expect(JSON.parse(lines[0].slice("ChampionsVerifiedNoticeV1 ".length))).toEqual(known);
    for (const delta of [
      { text: b.text + "!" }, { stAt: String(b.stAt) }, { endAt: Number(b.endAt) }, { hash: "0".repeat(64) },
    ]) {
      expect(() => verifiedNoticeLines(noticeBlock([known, { ...b, ...delta }]), baseline))
        .toThrow("Notice SHA-256 mismatch: 908");
    }
    for (const invalid of [
      "", noticeBlock([]), block.slice(0, -1), block + "\n" + block, noticeBlock([known, known]),
      noticeBlock([a]), noticeBlock([{ ...b, url: a.url }]), noticeBlock([{ ...b, endAt: null }]),
      noticeBlock([{ ...b, text: "" }]), noticeBlock([{ ...b, hash: "invalid" }]),
    ]) expect(() => verifiedNoticeLines(invalid, baseline)).toThrow();
  });

  it("preserves evidence but never guesses the item list on legacy rules pages", async () => {
    const seen = [];
    const load = async url => {
      if (url === news + "878.html") return '<article>M-D<a href="' + roster + '">참가 목록</a></article>';
      if (url === news + "884.html") return "<article>레귤레이션 M-D</article>";
      if (url === news + "905.html") return "<article>도구 발동 오류</article>";
      if (url === roster) return '<script>const pokemons = [["0003-000",1,"Venusaur"]];</script>';
      throw new Error("Unexpected fetch: " + url);
    };
    const opts = { now: 4000, load, report: rows => seen.push(rows.map(row => row.id)) };
    await expect(readOfficial(setup, { ...opts, data: [rule, patch, season] })).rejects.toThrow(/item link/);
    await expect(readOfficial(setup, { ...opts, data: [patch, season] })).rejects.toThrow(/regulation/);
    await expect(readOfficial(setup, { ...opts, data: [rule, patch] })).rejects.toThrow(/ranked season/);
    expect(seen).toEqual([["878", "905"], ["905"], ["878", "905"]]);
  });
});

describe("Champions review history", () => {
  const a = { id: "905", hash: "a".repeat(64), changed: true };
  const b = { id: "908", hash: "b".repeat(64), changed: true };
  const issue = { number: 10, user: { login: "github-actions[bot]" }, comments: 1,
    title: "Champions: review official updates", state: "open" };
  const entry = (row, status) => "ChampionsReviewV1 " + row.id + ":" + row.hash + " " + status;
  const comment = (body, id = 1) => ({ id, user: { login: "MaeNaut" }, body });
  const history = (comments, ticket = issue) => reviewHistory(async path =>
    path.startsWith("issues?") ? [ticket] : comments);

  it("remembers exact revisions through closure but requeues edits and new notices", async () => {
    const comments = [comment([entry(a, "no-change"), entry(b, "no-change")].join("\r\n"))];
    expect(reviewQueue([a, b], await history(comments))).toMatchObject({ pending: [], close: 10 });
    const closed = await history(comments, { ...issue, state: "closed" });
    expect(reviewQueue([a, b], closed)).toMatchObject({ pending: [], close: null });
    const edited = { ...a, hash: b.hash };
    expect(reviewQueue([edited, b, { ...b, id: "909" }], closed).pending)
      .toEqual(["905:" + b.hash, "909:" + b.hash]);
    expect(reviewQueue([a, b], await history([comment(entry(a, "no-change"))])).close).toBeNull();
  });

  it("waits for the effective time or new supporting evidence, not feed reordering", async () => {
    const before = Date.parse("2026-12-31T23:59:59Z");
    const { context } = reviewQueue([a, b], new Map(), "M9");
    const decisions = await history([comment(entry(a, "scheduled 2027-01-01T00:00:00Z")),
      comment(entry(b, "hold " + context), 2)]);
    expect(reviewQueue([b, a], decisions, "M9", before).pending).toEqual([]);
    expect(reviewQueue([a, b], decisions, "M9", before + 1000).pending).toEqual(["905:" + a.hash]);
    expect(reviewQueue([a, b], decisions, "M10", before).pending).toEqual(["908:" + b.hash]);
    expect(reviewQueue([b, { ...a, hash: b.hash }], decisions, "M9", before).pending).toHaveLength(2);
  });

  it("ignores other authors, unrelated tickets, malformed records and superseded decisions", async () => {
    const ok = comment(entry(a, "applied 12345"));
    expect(reviewQueue([a], await history([ok])).pending).toEqual([]);
    for (const ticket of [{ ...issue, pull_request: {} }, { ...issue, title: "other" },
      { ...issue, user: { login: "MaeNaut" } }]) {
      expect((await history([ok], ticket)).size).toBe(0);
    }
    for (const comments of [[{ ...ok, user: { login: "other" } }], [comment(entry(a, "applied"))],
      [comment(entry(a, "scheduled 2030-02-31T00:00:00Z"))], [comment(entry(a, "reopen"), 2), ok]]) {
      expect(reviewQueue([a], await history(comments)).pending).toHaveLength(1);
    }
    await expect(reviewHistory(async () => { throw new Error("unavailable"); })).rejects.toThrow("unavailable");
  });
});

describe("Champions refresh boundaries", () => {
  it("selects only the active season and watches announcements, not rewards", () => {
    const rule = { id: "878", kindTxt: "레귤레이션" };
    const season = { id: "884", title: "「랭크배틀 시즌 M-9」 개최 중!", stAt: 5, endAt: "11" };
    const future = { ...season, id: "890", stAt: 12, endAt: "21", title: "「랭크배틀 시즌 M-10」 개최 중!" };
    const balance = { id: "891", title: "배틀 밸런스 조정" };
    const feed = [future, balance, rule, season, { id: "889", title: "배틀 패스" }];
    expect(officialArticles(feed, "878", "877", 10000)).toEqual({ latest: season, articles: [balance, rule] });
    expect(() => officialArticles(feed, "878", "877", 25000)).toThrow();
    expect(() => officialArticles([], "878", "877")).toThrow();
  });

  it("reads JSON only, without executing remote scripts", () => {
    const rows = [["0003-000", 1, "Venusaur"]];
    expect(officialRoster("<script>const pokemons = " + JSON.stringify(rows) + ";throw Error()</script>")).toEqual(rows);
    expect(() => officialRoster("<script>const pokemons = [callback()];</script>")).toThrow();
  });

  it("reports a source change, holds roster or season mismatches, and accepts M10", () => {
    expect(compareSources(config, current)).toEqual({ review: [], hold: [] });
    const mismatched = { ...current, fingerprints: { roster: "def", calc: "2.0" }, season: "M11" };
    expect(compareSources(config, mismatched)).toEqual({
      review: ["Changed source: calc"], hold: ["Changed source: roster", "Season transition: singles"],
    });
  });

  it("flags item behavior changes even when the list of legal items is identical", () => {
    const before = { ...config, fingerprints: { items: "same", itemMechanics: "old" } };
    const after = { ...current, fingerprints: { items: "same", itemMechanics: "new" } };
    expect(compareSources(before, after)).toEqual({ review: ["Changed source: itemMechanics"], hold: [] });
  });

  it("suppresses timestamp churn but stages an actual accuracy change", () => {
    const candidate = structuredClone(original);
    candidate.regulation.generatedAt++;
    candidate.items.generatedAt = "later";
    expect(compareCatalogs(original, candidate, official).changed).toEqual([]);
    candidate.battle.moves.rockslide.accuracy = 99;
    const result = compareCatalogs(original, candidate, official);
    expect(result.hold).toEqual([]);
    expect(result.changed).toEqual(["battle"]);
    expect(result.delta.moves).toEqual(["rockslide"]);
  });

  it("blocks an incomplete export, changed rules and equal-sized substitutions", () => {
    const candidate = structuredClone(original);
    delete candidate.battle.moves.rockslide;
    candidate.regulation.pokemonIds.pop();
    const other = { ...official, items: ["replacement", ...official.items.slice(1)] };
    const result = compareCatalogs(original, candidate, other);
    expect(result.hold).toEqual(expect.arrayContaining([
      "Missing entries: moves", "Review rules: pokemonIds", "Official items mismatch",
    ]));
  });

  it("does not let scheduled changes authorize a production deployment", () => {
    const workflow = name => readFileSync(".github/workflows/" + name + ".yml", "utf8");
    const daily = workflow("champions");
    expect(daily).not.toMatch(/secrets\.|environment:|git push .*main|workflow run ci/);
    expect(daily).toContain("git push origin HEAD:refs/heads/develop");
    expect(daily).toContain("gh workflow run qa.yml --ref develop");
    expect(daily).toContain("Verify official notice evidence");
    expect(daily).toContain("CHAMPIONS_REVIEW_HISTORY: github");
    expect(daily).toContain("steps.refresh.outputs.review == 'true' || steps.evidence.outputs.review == 'true'");
    expect(daily).toContain('if [[ "$FAILED" == false && "$REVIEW" == false ]]');
    expect(daily).toContain('(.pull_request == null) and .user.login == "github-actions[bot]"');
    expect(daily).toContain("node --import tsx scripts/verify-champions-notices.mjs");
    expect(daily.match(/steps\.evidence\.outcome == 'success'/g)).toHaveLength(2);
    expect(daily).toContain("needs.inspect.result == 'success' && needs.inspect.outputs.candidate");
    const ci = workflow("ci");
    const guard = ci.split("\n  deploy:")[1].split("environment:")[0];
    expect(guard).toContain("github.event_name == 'workflow_dispatch'");
    expect(guard).toContain("github.actor == github.repository_owner");
    expect(guard).toContain("inputs.approved_sha == github.sha");
    const policy = readFileSync("scripts/champions-release.mjs", "utf8");
    expect(policy).toContain("runs?branch=develop&head_sha=");
    expect(policy).toContain('await tip("develop"), sha');
    expect(policy).toContain('await tip("main"), env.GITHUB_SHA');
    expect(ci).toContain("github.event_name == 'push' && 'inspect' || 'request'");
    const approve = ci.indexOf("node scripts/champions-release.mjs approved");
    expect(approve).toBeGreaterThan(ci.indexOf("environment: Production"));
    expect(approve).toBeLessThan(ci.indexOf("secrets.CLOUDFLARE_"));
    expect(ci).toContain("verify-champions-qa.ts --production");
    expect(ci).toContain("needs.deploy.result");
    const promote = workflow("promote");
    expect(promote).toContain("workflows: [QA]");
    expect(promote).toContain("ref: ${{ github.sha }}");
    expect(promote).not.toMatch(/secrets\.|environment:|npm ci|wrangler/);
    expect(workflow("qa")).toContain("Verify deployed Champions data");
  });
});
