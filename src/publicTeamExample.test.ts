import { existsSync, readdirSync, readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { afterAll, describe, expect, it } from "vitest";
import { getLegalAbilities, getLegalMoves, hydrateShowdownLegalitySnapshot, isItemLegal, isPokemonLegal } from "./api/showdownLegality";
import { normalizeShowdownId } from "./api/showdownIds";
import { findToolPage } from "./appMode/toolPages";
import { TEAM_PRESETS } from "./data/teamPresets";
import { parseShowdownTeam } from "./utils/showdownText";
import { normalizeImportedEvs } from "./utils/showdownImport";
import type { CopilotAnalysisResponse } from "./utils/copilotContracts";

const publicRoot = new URL("../public/", import.meta.url);
const rules = hydrateShowdownLegalitySnapshot(JSON.parse(readFileSync(new URL("data/showdown-regulation-md.json", publicRoot), "utf8")));
const sitemap = new JSDOM(readFileSync(new URL("sitemap.xml", publicRoot), "utf8"), { contentType: "application/xml" });

it.each(TEAM_PRESETS)("publishes one legal six-member M-D $battleFormat party and its exact open-slot input", ({ battleFormat, showdownText }) => {
  const publicExampleTeam = parseShowdownTeam(showdownText);
  const open = parseShowdownTeam(readFileSync(new URL(`help/${battleFormat}-five-team.txt`, publicRoot), "utf8"));
  expect(open).toEqual(publicExampleTeam.slice(0, 5));
  expect(publicExampleTeam).toHaveLength(6);
  expect(new Set(publicExampleTeam.map((set) => set.itemName)).size).toBe(6);
  for (const set of publicExampleTeam) {
    expect(isPokemonLegal(rules, set.pokemonName), set.pokemonName).toBe(true);
    expect(isItemLegal(rules, set.itemName ?? ""), set.itemName).toBe(true);
    expect(getLegalAbilities(rules, set.pokemonName)?.has(normalizeShowdownId(set.ability ?? "")), set.ability).toBe(true);
    expect(new Set(set.moves).size).toBe(4);
    for (const move of set.moves) {
      expect(getLegalMoves(rules, set.pokemonName)?.has(normalizeShowdownId(move)), move).toBe(true);
    }
    const points = Object.values(set.evs ?? {});
    expect(points.reduce((sum, value) => sum + value, 0)).toBe(66);
    expect(points.every((value) => value >= 0 && value <= 32)).toBe(true);
  }
});

const articles = TEAM_PRESETS.flatMap(preset => ["ko", "en"].map(locale => ({ ...preset, locale })));
const scopes = ["pokemon", "team", "recommendation", "optimization"] as const;

afterAll(() => sitemap.window.close());

it("ships only the current examples, without retired downloads or orphaned captures", () => {
  const expected = articles.flatMap(({ battleFormat, locale }) => {
    const prefix = `${battleFormat}-${locale}`;
    return [
      `${prefix}-team-input.png`,
      ...scopes.flatMap(scope => [`${prefix}-${scope}-low.json`, `${prefix}-${scope}-low.png`]),
    ];
  });
  expect(readdirSync(new URL("help/analysis-examples/", publicRoot)).sort()).toEqual(expected.sort());
  expect(readdirSync(new URL("help/", publicRoot)).filter(file => file.startsWith("kabamanda-"))).toEqual([]);
  expect(sitemap.window.document.documentElement.textContent).not.toContain("kabamanda-");
});

describe.each(articles)("M-D $battleFormat ($locale)", ({ battleFormat, locale, showdownText, pokemon }) => {
  const prefix = `${battleFormat}-${locale}`;
  const dom = new JSDOM(readFileSync(new URL(`help/${prefix}.html`, publicRoot), "utf8"));
  const { document } = dom.window;
  afterAll(() => dom.window.close());

  it("has a complete static article with working anchors, sources, downloads and local media", () => {
    expect(document.documentElement.lang).toBe(locale);
    expect(document.querySelectorAll("main > section")).toHaveLength(6);
    expect(document.querySelector("input, .adsbygoogle, .example-transcript, #comparison")).toBeNull();
    expect(document.body.textContent).not.toMatch(/카바만다|kabamanda|M-C|medium|Luna\s+low/i);
    expect(document.querySelector(".article-meta")?.textContent).toContain("GPT 6 Luna");
    const ids = Array.from(document.querySelectorAll("[id]"), el => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
      expect(document.getElementById(link.hash.slice(1))).not.toBeNull();
    }
    for (const element of document.querySelectorAll("[src], [href]")) {
      const path = element.getAttribute("src") ?? element.getAttribute("href") ?? "";
      if (!path.startsWith("/") || path === "/") continue;
      const root = findToolPage(path) ? new URL("../", import.meta.url) : publicRoot;
      expect(existsSync(new URL(path.slice(1), root)), path).toBe(true);
    }
    for (const link of document.querySelectorAll('a[target="_blank"]')) {
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
    const href = (selector: string) => document.querySelector(selector)?.getAttribute("href");
    for (const language of ["ko", "en"]) {
      expect(href(`link[hreflang="${language}"]`)).toBe(`https://pokepilot.app/help/${battleFormat}-${language}.html`);
    }
    const path = `/help/${prefix}.html`;
    expect(href('link[rel="canonical"]')).toBe("https://pokepilot.app" + path);
    expect(href('.example-links [aria-current="page"]')).toBe(path);
    expect(href('.example-links nav a:not([aria-current])')).toBe(`/help/${battleFormat === "singles" ? "doubles" : "singles"}-${locale}.html`);
    expect(sitemap.window.document.documentElement.textContent).toContain("https://pokepilot.app" + path);
    expect(href('#overview a[download]')).toBe(`/help/${battleFormat}-team.txt`);
    expect(href('#recommendation a[download]')).toBe(`/help/${battleFormat}-five-team.txt`);
    expect(href(".example-team-source a")).toContain(battleFormat === "singles" ? "championsbattledata.com" : "play.limitlesstcg.com");
    expect(document.querySelector(".example-team-figure img")?.getAttribute("src")).toBe(`/help/analysis-examples/${prefix}-team-input.png`);
    expect(document.querySelectorAll("[data-analysis-image]")).toHaveLength(5);
    for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-analysis-image]")) {
      const img = link.querySelector("img")!;
      const src = img.getAttribute("src")!;
      expect(link.getAttribute("href")).toBe(src);
      expect(img.alt.length).toBeGreaterThan(5);
      const image = readFileSync(new URL(src.slice(1), publicRoot));
      expect(img.width).toBe(image.readUInt32BE(16));
      expect(img.height).toBe(image.readUInt32BE(20));
      expect(img.width).toBe(link.closest("#overview") ? 1920 : 1040);
    }
  });

  it.each(scopes)("matches the recorded %s result to its input, image and accessible text", scope => {
    const id = `${prefix}-${scope}-low`;
    const raw = readFileSync(new URL(`help/analysis-examples/${id}.json`, publicRoot), "utf8");
    expect(raw).not.toMatch(/strategyAudit|rawAuditErrors|requestId|accountId|api[_-]?key|Bearer |sk-proj-/i);
    const result = JSON.parse(raw);
    const response: CopilotAnalysisResponse = result.response;
    const find = scope === "recommendation";
    const size = find ? 5 : 6;
    const selected = find ? 5 : scope === "optimization" ? (battleFormat === "singles" ? 2 : 4) : 0;
    expect(result).toMatchObject({
      id, battleFormat, locale, teamSize: size, regulation: "M-D", reasoningEffort: "low",
      model: "gpt-6-luna", promptVersion: 122, qualityWarnings: [], response: { source: "hosted", scope },
    });
    expect(result.inputHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.inputSummary.selectedSlot).toBe(selected);
    const builds = parseShowdownTeam(showdownText).slice(0, size);
    expect(result.inputSummary.sets).toEqual(builds.map((set, slotIndex) => ({
      slotIndex, pokemonId: pokemon[slotIndex].pokemonId, nature: set.nature![0].toUpperCase() + set.nature!.slice(1),
      evs: normalizeImportedEvs(set.evs ?? {}),
    })));
    expect(result.execution.durationMs).toBeGreaterThan(0);
    expect(result.execution.totalTokens).toBeGreaterThan(0);
    expect(result.execution.estimatedCostUsd).toBeGreaterThan(0);
    const section = document.getElementById(scope)!;
    const copy = section.querySelector<HTMLElement>(".analysis-showcase-copy")!;
    expect(copy.dataset.source).toBe(id);
    expect(copy.textContent!.length).toBeGreaterThan(10);
    expect(section.querySelector("figcaption")?.textContent).toContain("GPT 6 Luna");
    const img = section.querySelector(".analysis-figure img")!;
    expect(img.getAttribute("src")).toBe(`/help/analysis-examples/${id}.png`);
    const text = section.querySelector<HTMLElement>(".analysis-accessible-text")!;
    expect(text.dataset.source).toBe(id);
    expect(img.closest("a")?.getAttribute("aria-details")).toBe(text.id);
    expect(text.closest('[hidden], [aria-hidden="true"]')).toBeNull();
    expect(text.textContent).toContain(response.title);
    for (const paragraph of response.paragraphs) expect(text.textContent).toContain(paragraph);
    expect(response.recommendations.length).toBeGreaterThan(0);
    for (const rec of response.recommendations) {
      expect(text.textContent).toContain(rec.title);
      expect(text.textContent).toContain(rec.reason);
      if (find) {
        const candidate = response.recommendationCandidates?.find(c => c.pokemonId === rec.id);
        expect(candidate?.target).toMatchObject({ mode: "addition", slotIndex: 5 });
        expect(copy.textContent).toContain(candidate?.displayName);
      }
      if (scope === "optimization") expect(response.optimizationCandidates?.some(c => c.id === rec.id)).toBe(true);
    }
  });

  it("progressively adds localized inline expansion without modifying the image", () => {
    const page = new JSDOM(dom.serialize(), { runScripts: "outside-only" });
    page.window.eval(readFileSync(new URL("help/analysis-images.js", publicRoot), "utf8"));
    const figures = page.window.document.querySelectorAll(".analysis-figure");
    expect(figures).toHaveLength(4);
    for (const figure of figures) {
      const button = figure.querySelector<HTMLButtonElement>(".analysis-expand")!;
      const source = figure.querySelector("img")!.getAttribute("src");
      expect(button.textContent).toBe(locale === "ko" ? "분석 결과 전체 펼치기" : "Show full analysis");
      expect(button.getAttribute("aria-controls")).toBe(figure.querySelector("a")!.id);
      expect(button.getAttribute("aria-expanded")).toBe("false");
      button.click();
      expect(figure.classList.contains("is-expanded")).toBe(true);
      expect(button.getAttribute("aria-expanded")).toBe("true");
      button.click();
      expect(figure.classList.contains("is-expanded")).toBe(false);
      expect(figure.querySelector("img")!.getAttribute("src")).toBe(source);
    }
    page.window.close();
  });
});
