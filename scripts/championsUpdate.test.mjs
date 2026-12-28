import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { officialArticles, officialRoster } from "./lib/championsSources.mjs";
import { compareCatalogs, compareSources, paths } from "./lib/championsReview.mjs";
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
    const ci = workflow("ci");
    const guard = ci.split("\n  deploy:")[1].split("environment:")[0];
    expect(guard).toContain("github.event_name == 'workflow_dispatch'");
    expect(guard).toContain("github.actor == github.repository_owner");
    expect(guard).toContain("inputs.approved_sha == github.sha");
    expect(ci).toContain("runs?branch=develop&head_sha=$GITHUB_SHA");
    expect(ci).toContain(".head_sha==env.GITHUB_SHA");
    expect(ci).toContain("Verify deployed Champions data");
    expect(workflow("qa")).toContain("Verify deployed Champions data");
  });
});
