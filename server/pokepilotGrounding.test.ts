import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeMoveTarget } from "../src/api/showdownData";
import { defaultEvs } from "../src/data/natures";
import type { CopilotAnalysisRequest, CopilotSetSnapshot } from "../src/utils/copilotContracts";
import { createCopilotTeamTactics } from "../src/utils/copilotTeamTactics";
import { createPokemonDefensiveProfile } from "../src/utils/teamDiagnostics";
import type { CopilotGroundedModelOutput, CopilotModelOutput, CopilotStrategyPlan } from "../src/utils/copilotModelTypes";
import reference from "./battleReference.generated.json";
import { createPokePilotPromptParts } from "./pokepilotPromptParts";
import { expandModelInput } from "../src/test/expandPokePilotModelInput";
import { reviewHostedCopilotAnalysis, validateHostedCopilotAnalysis } from "./pokepilotAnalysisValidation";
import { megaProjection } from "./pokepilotBuildFacts";
import { serializePokePilotModelRequest } from "./pokepilotModelInput";

function member(slotIndex: number, displayName: string, speed: number, ...moves: string[]) {
  return {
    slotIndex, displayName, pokemonId: displayName.toLowerCase(), item: null, megaEvolution: null,
    stats: { ...defaultEvs, speed }, moves: moves.map(id => ({ id, displayName: id, category: "Special" })),
    defensiveProfile: { weaknesses: [], resistances: [], immunities: [] },
  } as unknown as CopilotSetSnapshot;
}

function team(...sets: CopilotSetSnapshot[]) {
  return {
    scope: "team", locale: "en", battleFormat: "doubles", sets, selectedSlot: 0,
    mechanics: { moves: [], items: [], abilities: [] }, diagnostics: {}, recommendationCandidates: [],
  } as unknown as CopilotAnalysisRequest;
}

function analysis(request: CopilotAnalysisRequest, text: string, id: string): CopilotModelOutput {
  return { version: 2, scope: request.scope, title: "Team", paragraphs: [text],
    recommendations: [{ id, title: "Advice", reason: text, priority: "high" }] };
}

describe("computed turn evidence and displayed claims", () => {
  it("sends raw priorities and separate form speeds instead of solving a named move sequence", () => {
    const setter = member(3, "하랑우탄", 73, "instruct", "trickroom");
    const base = member(4, "눈설왕", 74, "blizzard");
    base.megaEvolution = member(4, "메가눈설왕", 47);
    const req = team(setter, member(5, "누리레느", 72, "hypervoice", "aquajet"), base, member(1, "Tie", 73, "blizzard"));
    req.locale = "ko";
    req.mechanics.moves = [
      { id: "trickroom", displayName: "트릭룸", priority: -7 }, { id: "instruct", displayName: "지휘" },
      { id: "blizzard", displayName: "눈보라" }, { id: "hypervoice", displayName: "하이퍼보이스" },
      { id: "aquajet", displayName: "아쿠아제트", priority: 1 },
    ];
    for (const set of req.sets) for (const move of set.moves) {
      move.displayName = req.mechanics.moves.find(m => m.id === move.id)!.displayName;
    }
    const input = serializePokePilotModelRequest(req).text;
    expect(expandModelInput(input)).toEqual(req);
    const data = JSON.parse(input);
    expect(data).not.toHaveProperty("trickRoomOrder");
    expect(data.currentTeam).toMatchObject([
      { slotIndex: 3, speed: 73 }, { slotIndex: 5, speed: 72 },
      { slotIndex: 4, speed: 74, projected: { speed: 47 } }, { slotIndex: 1, speed: 73 },
    ]);
    expect(data.battleReference.nonzeroPriorities).toEqual({ trickroom: -7, aquajet: 1 });
    expect(data.battleReference.fieldMoves.trickroom.desc).toContain("turn order");
    const text = "트릭룸에서 누리레느의 하이퍼보이스와 하랑우탄의 지휘를 활용하세요. " +
      "다만 전개 턴에는 누리레느가 먼저 기술을 사용했어야 한다는 조건을 충족할 수 없으므로, 반복 공격은 이후 턴에 노리는 편이 좋습니다.";
    const raw = analysis(req, text, "plan");
    expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw);
  });

  it("exposes field provenance without editing advice, counterexamples or negations", () => {
    const req = team(member(0, "Pelipper", 90, "uturn"));
    req.mechanics.abilities = [{ id: "drizzle", displayName: "Drizzle" }];
    req.scope = "pokemon";
    req.sets[0].ability = "drizzle";
    const input = serializePokePilotModelRequest(req).text;
    expect(JSON.parse(input).battleReference.abilitySources).toEqual([
      { slotIndex: 0, form: "current", abilityId: "drizzle", fieldRef: "raindance" },
    ]);
    expect(expandModelInput(input)).toEqual(req);
    for (const text of ["Refresh rain before it ends.", "Do not refresh rain before it ends."]) {
      const raw = analysis(req, text, "weather");
      expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw);
    }
    req.locale = "ko";
    for (const text of ["비가 끝나기 전에 잔비를 다시 가져오는 것은 실수입니다.",
      "비가 끝나기 전에 잔비를 다시 가져오는 선택이 좋습니다.", "유턴으로 비를 다시 가져오는 흐름이 유리합니다."]) {
      const raw = analysis(req, text, "weather");
      expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw);
    }
    req.sets[0].ability = "keeneye";
    expect(JSON.parse(serializePokePilotModelRequest(req).text).battleReference).toBeUndefined();
  });

  it("uses battle rounding for the held item, not a blanket decimal substitution", () => {
    const req = team(member(0, "Zoroark Hisui", 155), member(3, "Dragapult", 213));
    req.scope = "pokemon";
    const [owner] = req.sets;
    owner.item = owner.itemDisplayName = "Choice Scarf";
    req.mechanics.items = [{ id: "choicescarf", displayName: owner.item, effect: "Holder's Speed is 1.5×." }];
    const input = serializePokePilotModelRequest(req).text;
    expect(JSON.parse(input).analysisTarget.speedWithHeldItem).toBe(232);
    expect(expandModelInput(input)).toEqual(req);
    const raw = analysis(req, "Choice Scarf raises its effective Speed from 155 to 232.5.", "speed");
    expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw);
    req.mechanics.items = [];
    expect(JSON.parse(serializePokePilotModelRequest(req).text).analysisTarget.speedWithHeldItem).toBeUndefined();
  });
});

describe("build evidence", () => {
  it("indexes every holder and independent sample without deciding on a duplicate or a substitute", () => {
    const holder = member(2, "First", 67);
    holder.item = "Focus Sash";
    holder.itemDisplayName = "기합의띠";
    const req = team(holder, member(0, "Other", 90));
    req.scope = "recommendation";
    req.recommendationCandidates = ["one", "two", "three", "four"].map((pokemonId, i) => ({
      pokemonId, abilities: [], types: ["water"], target: { mode: "addition", slotIndex: 5 },
      commonSet: { moves: [], item: ["focus-sash", "Choice Specs", "choice-specs", null][i] },
      fit: { resistsTeamThreats: [] },
      usageOptions: { items: [{ id: "choice-specs" }, { id: "focus-sash" }] },
    })) as unknown as CopilotAnalysisRequest["recommendationCandidates"];
    const original = structuredClone(req);
    const { text, instructions } = serializePokePilotModelRequest(req);
    const data = JSON.parse(text);
    expect(data.itemInventory).toEqual({
      roster: [
        { slotIndex: 2, pokemonId: "first", itemId: "focussash" },
        { slotIndex: 0, pokemonId: "other", itemId: null },
      ],
      samples: {
        columns: ["pokemonId", "mode", "slotIndex", "commonItemId", "usageItemIds"],
        rows: ["focussash", "choicespecs", "choicespecs", null].map((item, i) => [
          req.recommendationCandidates[i].pokemonId, "addition", 5, item, ["choicespecs", "focussash"],
        ]),
      },
    });
    expect(instructions.match(/columns,rows/g)).toHaveLength(1);
    expect(text).not.toMatch(/itemClause|occupiedBySlot|unoccupiedUsageItemIds/);
    expect(expandModelInput(text)).toEqual(original);
    expect(req).toEqual(original);
    const [candidate] = req.recommendationCandidates;
    const output = analysis(req, "The samples both hold this item.", candidate.pokemonId);
    expect(reviewHostedCopilotAnalysis(output, req).analysis).toEqual(output);

    candidate.target = { ...candidate.target, mode: "replacement", slotIndex: holder.slotIndex };
    req.recommendationCandidates = [candidate];
    const changed = JSON.parse(serializePokePilotModelRequest(req).text);
    expect(changed.itemInventory.roster).toEqual(data.itemInventory.roster);
    expect(changed.itemInventory.samples).toEqual([{
      pokemonId: "one", mode: "replacement", slotIndex: 2, commonItemId: "focussash",
      usageItemIds: ["choicespecs", "focussash"],
    }]);
    holder.item = "Choice Specs";
    req.sets.reverse();
    const moved = JSON.parse(serializePokePilotModelRequest(req).text);
    expect(moved.itemInventory.roster[1]).toEqual({ slotIndex: 2, pokemonId: "first", itemId: "choicespecs" });
    expect(moved.itemInventory.samples).toEqual(changed.itemInventory.samples);
  });

  it("recalculates the same Mega form for the proposed nature and spread only", () => {
    const owner = member(0, "리자몽", 132);
    owner.item = "charizarditey";
    owner.megaEvolution = member(0, "메가리자몽Y", 132);
    owner.megaEvolution.baseStats = { ...defaultEvs, specialAttack: 159, speed: 100 };
    owner.megaEvolution.stats = { ...defaultEvs, specialAttack: 179, speed: 132 };
    const req = team(owner);
    req.scope = "optimization";
    req.locale = "ko";
    const current = { natureId: "timid", natureDisplayName: "겁쟁이", evs: defaultEvs,
      finalStats: { ...defaultEvs, specialAttack: 129, speed: 132 } };
    req.optimization = {
      mode: "general", slotIndex: 0, playerPokemonId: owner.pokemonId, currentBuild: current,
      candidates: [{ ...current, id: "spread", slotIndex: 0, itemId: owner.item,
        evs: { ...defaultEvs, specialAttack: 32, speed: 32, defense: 2 },
        finalStats: { ...defaultEvs, specialAttack: 161, speed: 167 }, statPointChanges: [],
        offenseBenchmarks: [], defenseBenchmarks: [] }],
    } as unknown as NonNullable<CopilotAnalysisRequest["optimization"]>;
    const [next] = req.optimization.candidates;
    const text = serializePokePilotModelRequest(req).text;
    expect(expandModelInput(text)).toEqual(req);
    const [candidate] = JSON.parse(text).optimization.candidates;
    expect(candidate.megaFinalStats).toMatchObject({ specialAttack: 211, speed: 167 });
    expect(candidate.finalStats).toMatchObject({ specialAttack: 161, speed: 167 });
    const raw = analysis(req, "메가진화하면 특수공격은 179, 스피드는 132가 됩니다.", next.id);
    expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw);
    expect(megaProjection(req, { ...next, natureId: "modest" })?.speed).toBe(152);
    for (const change of [{ slotIndex: 1 }, { itemId: "charizarditex" }, { itemChanged: true }, { natureId: "missing" }]) {
      expect(megaProjection(req, { ...next, ...change })).toBeUndefined();
    }
  });
});

describe("team selection in delivered analysis", () => {
  it("does not turn private plans into additional prose or hide audit failures", () => {
    const req = team(member(0, "Hippowdon", 67, "yawn"), member(2, "Salamence Mega", 140), member(5, "Primarina", 72));
    req.battleFormat = "singles";
    const plan: CopilotStrategyPlan = {
      id: "sand", lineupSlotIndexes: [0, 2, 5], leadSlotIndexes: [0], backlineSlotIndexes: [2, 5],
      actions: [{ phase: "opening", actorSlotIndex: 0, moveId: "yawn", activeSlotIndexes: [0] }],
    };
    const raw: CopilotGroundedModelOutput = {
      analysis: { version: 2, scope: "team", title: "Sand", paragraphs: ["Start with Yawn.", "B", "C", "D"], recommendations: [] },
      strategyAudit: { plans: [plan], facts: [], candidateFacts: [], interactions: [], recommendationEvidence: [] },
    };
    const result = validateHostedCopilotAnalysis(raw, req);
    expect(result.paragraphs).toHaveLength(4);
    expect(result).toEqual(raw.analysis);
    expect(raw.analysis.paragraphs[0]).toBe("Start with Yawn.");
    raw.strategyAudit.plans.push({ ...plan, id: "bad", leadSlotIndexes: [2], backlineSlotIndexes: [0, 5] });
    const reviewed = reviewHostedCopilotAnalysis(raw, req);
    expect(reviewed.qualityWarnings).toContain("grounding-incomplete");
    expect(reviewed.diagnostics).not.toHaveProperty("plans");
    expect(reviewed.analysis).toEqual(result);
    expect(() => validateHostedCopilotAnalysis(raw, req)).toThrow();
    raw.strategyAudit.plans = [plan, { ...plan }];
    expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw.analysis);
    req.sets.pop();
    raw.strategyAudit.plans = [{ ...plan, lineupSlotIndexes: [0, 2], backlineSlotIndexes: [2] }];
    expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw.analysis);
  });
});

describe("form and move evidence", () => {
  it("derives both directions from profiles despite an incomplete legacy table or reordered slots", () => {
    const a = member(1, "One", 80);
    const b = member(5, "Two", 100);
    a.defensiveProfile = createPokemonDefensiveProfile({ types: ["water"] });
    b.defensiveProfile = createPokemonDefensiveProfile({ types: ["fire"] });
    a.megaEvolution = {
      ...member(1, "New", 90),
      defensiveProfile: createPokemonDefensiveProfile({ types: ["grass"] }),
    };
    b.megaEvolution = {
      ...member(5, "Other", 90),
      defensiveProfile: createPokemonDefensiveProfile({ types: ["ground"] }),
    };
    const req = team(a, b);
    req.tactics = createCopilotTeamTactics(req.sets, req.mechanics, "singles");
    req.tactics.defensiveCoverage = [];
    const data = () => JSON.parse(serializePokePilotModelRequest(req).text).typeReference;
    const facts = data();
    expect(facts.damageTakenChanges.rows).toContainEqual([1, "electric", 2, 0.5]);
    expect(facts.damageTakenChanges.rows).toContainEqual([5, "electric", 1, 0]);
    expect(facts.damageTakenChanges.rows).toContainEqual([1, "grass", 2, 0.5]);
    expect(facts.damageTakenChanges.rows).toContainEqual([5, "rock", 2, 0.5]);
    expect(facts.pairs.rows).toEqual([
      [1, 5, null, { grass: 0.5 }, { water: 0.5 }],
      [1, 5, 5, { electric: 0 }, { ice: 0.5, water: 0.5 }],
      [1, 5, 1, { fire: 0.5, ice: 0.5, bug: 0.5 }, { ground: 0.5, water: 0.5 }],
    ]);
    req.sets.reverse();
    expect(data()).toEqual(facts);
    expect(req.tactics.defensiveCoverage).toEqual([]);
    a.megaEvolution = null;
    a.isMegaForm = true;
    expect(data().pairs.rows).toEqual([facts.pairs.rows[0]]);
  });

  it("indexes only powered attacks by listed type without assigning attacks to teammates", () => {
    const set = member(4, "Sample", 100);
    const attack = {
      id: "hit", name: "Hit", displayName: "Hit", type: "electric", category: "special",
      power: 55, spreadTarget: null,
    } as const;
    set.moves = [attack, { ...attack, id: "boost", category: "status" },
      { ...attack, id: "fixed", power: null }];
    const req = team(set);
    req.scope = "pokemon";
    req.selectedSlot = 4;
    const { typeReference: facts } = JSON.parse(serializePokePilotModelRequest(req).text);
    expect(facts.selectedByBaseType).toEqual({ electric: [[4, "hit"]] });
    expect(facts.vsSingleType.ground).toEqual({ electric: 0 });
    expect(facts.vsSingleType.water).toEqual({ electric: 2 });
    expect(facts.vsSingleType.grass).toEqual({ electric: 0.5 });
    expect(facts.vsSingleType.normal).toEqual({});
    expect(facts.pairs).toBeUndefined();
  });
});

describe("neutral battle references", () => {
  it("keeps candidate field sources conditional and does not infer speed from base stats", () => {
    const source = member(3, "Existing", 110);
    source.baseStats = { ...defaultEvs, speed: 95 };
    source.ability = "Misty Surge";
    const req = team(source);
    req.scope = "recommendation";
    req.mechanics.abilities = [{ id: "mistysurge", displayName: "Misty Surge" }];
    req.recommendationCandidates = [{
      pokemonId: "option", types: ["electric"], fit: { resistsTeamThreats: [] },
      abilities: [{ id: "electricsurge" }, { id: "drought" }],
      baseStats: { ...defaultEvs, speed: 95 },
      target: { mode: "replacement", slotIndex: 3 },
      commonSet: { ability: "Electric Surge", moves: [] },
    }] as unknown as CopilotAnalysisRequest["recommendationCandidates"];
    const { text } = serializePokePilotModelRequest(req);
    const { battleReference: facts, currentTeam } = JSON.parse(text);
    expect(currentTeam[0]).toMatchObject({ speed: 110, baseSpeed: 95 });
    expect(facts.abilitySources).toEqual([
      { slotIndex: 3, form: "current", abilityId: "mistysurge", fieldRef: "mistyterrain" },
    ]);
    expect(facts.sampleAbilitySources).toEqual([{
      candidateId: "option", targetSlotIndex: 3, form: "current", abilityId: "electricsurge",
      baseSpeed: 95, fieldRef: "electricterrain",
    }]);
    expect(Object.keys(facts.fieldMoves).sort()).toEqual(["electricterrain", "mistyterrain"]);
    expect(expandModelInput(text)).toEqual(req);
  });

  it("indexes catalog events without attributing an opponent, consumption or a speed change", () => {
    const holder = member(5, "Holder", 101);
    holder.item = "Sample";
    const req = team(holder, member(1, "Other", 95));
    req.locale = "ko";
    req.mechanics.items = [{ id: "sample", displayName: "Sample", effect: "Reacts to lowered stat stages." }];
    const { text } = serializePokePilotModelRequest(req);
    const data = JSON.parse(text);
    expect(data.battleReference.entryStageEffects).toContainEqual({
      id: "intimidate", displayName: "위협", effect: expect.stringContaining("opposing Pokemon"),
    });
    expect(data.battleReference.entryStageEffects.length).toBeGreaterThan(1);
    expect(data.sets[0].mechanics.ability).toBeUndefined();
    expect(data.currentTeam[0].speed).toBe(101);
    expect(data.currentTeam[0].speedWithHeldItem).toBeUndefined();
    expect(expandModelInput(text)).toEqual(req);
    holder.item = null;
    expect(JSON.parse(serializePokePilotModelRequest(req).text).battleReference).toBeUndefined();
  });

  it("keeps the generated projection in sync with the regulation data", () => {
    const { moves } = JSON.parse(readFileSync("public/data/showdown-battle-md.json", "utf8")) as {
      moves: Record<string, { name: string; target?: string; weather?: string;
        terrain?: string; pseudoWeather?: string; desc?: string; priority?: number }>;
    };
    const projected = Object.entries(reference.targets).flatMap(([target, ids]) =>
      ids.map(key => [key, target]));
    expect(new Set(projected.map(([key]) => key)).size).toBe(projected.length);
    for (const target of Object.keys(reference.targets)) {
      expect(normalizeMoveTarget(target), target).not.toBe("unknown");
    }
    expect(Object.fromEntries(projected)).toEqual(Object.fromEntries(
      Object.entries(moves).filter(([, move]) => move.target).map(([key, move]) => [key, move.target]),
    ));
    const ruleMoves = Object.entries(moves).filter(([, m]) =>
      m.target === "randomNormal" || m.target === "scripted");
    expect(reference.targetRules).toEqual(Object.fromEntries(ruleMoves.map(([key, { desc, priority }]) =>
      [key, { desc, priority }])));
    for (const [, move] of ruleMoves) {
      expect(move.desc).toBeTruthy();
      expect(move.priority).toBeTypeOf("number");
    }
    const fields = Object.entries(moves).filter(([, m]) => m.weather || m.terrain || m.pseudoWeather);
    expect(Object.keys(reference.fields).sort()).toEqual(fields.map(([key]) => key).sort());
    for (const [key, { name, weather, terrain, pseudoWeather, desc }] of fields) {
      expect(reference.fields).toHaveProperty(key, { name, weather, terrain, pseudoWeather, desc });
    }
  });

  it("exposes the same general rule when names, types or slots change, without a susceptibility list", () => {
    const source = member(4, "Source", 80);
    const other = member(1, "Other", 110);
    const req = team(source, other);
    source.ability = "Sand Stream";
    source.types = ["ground"];
    other.types = ["steel", "fighting"];
    other.megaEvolution = member(1, "Other Mega", 135);
    other.megaEvolution.types = ["fire"];
    req.mechanics.abilities = [{ id: "sandstream", displayName: "Sand Stream" }];
    const first = JSON.parse(serializePokePilotModelRequest(req).text);
    expect(first.battleReference).toEqual({
      abilitySources: [{ slotIndex: 4, form: "current", abilityId: "sandstream", fieldRef: "sandstorm" }],
      fieldMoves: { sandstorm: reference.fields.sandstorm },
    });
    expect(first.currentTeam[1]).toMatchObject({
      types: ["steel", "fighting"], projected: { types: ["fire"], speed: 135 }, selectedMoves: [],
    });
    other.displayName = "Different";
    other.types = ["water"];
    other.slotIndex = 5;
    req.sets.reverse();
    const changed = JSON.parse(serializePokePilotModelRequest(req).text);
    expect(changed.battleReference).toEqual(first.battleReference);
    expect(changed.currentTeam[0]).toMatchObject({ slotIndex: 5, types: ["water"], displayName: "Different" });
    req.mechanics.abilities.push({ id: "Sand Stream", displayName: "Ambiguous" });
    expect(JSON.parse(serializePokePilotModelRequest(req).text).battleReference).toBeUndefined();
  });

  it("does not treat the field reference move as a learned move or activate a projection early", () => {
    const current = member(0, "Current", 105);
    current.megaEvolution = member(0, "Projected", 105);
    current.megaEvolution.ability = "Drought";
    const req = team(current, member(5, "Second", 90, "raindance"));
    req.mechanics.abilities = [{ id: "drought", displayName: "Drought" }];
    req.mechanics.moves = [{ id: "raindance", displayName: "Rain Dance", target: "all" }];
    const data = JSON.parse(serializePokePilotModelRequest(req).text);
    expect(data.battleReference.fieldMoves).toEqual({
      sunnyday: reference.fields.sunnyday, raindance: reference.fields.raindance,
    });
    expect(data.battleReference.abilitySources).toEqual([
      { slotIndex: 0, form: "mega", abilityId: "drought", fieldRef: "sunnyday" },
    ]);
    expect(data.battleReference.movesByTarget).toEqual({ all: ["raindance"] });
    expect(data.currentTeam[0].selectedMoves).toEqual([]);
  });

  it("keeps reach independent of format and groups only the supplied moves", () => {
    const req = team(member(1, "Any", 95, "surf", "blizzard", "testmove", "invalid"),
      member(0, "Other", 80, "discharge", "surf"));
    req.mechanics.moves = [
      { id: "surf", displayName: "Example A", target: "all-adjacent" },
      { id: "blizzard", displayName: "Example B", target: "all-adjacent-foes" },
      { id: "discharge", displayName: "Example C" },
      { id: "testmove", displayName: "Example D", target: "ally-side" },
      { id: "invalid", displayName: "Unknown", target: "unknown" },
      { id: "earthquake", displayName: "Not selected", target: "all-adjacent" },
    ];
    for (const format of ["singles", "doubles"] as const) {
      req.battleFormat = format;
      const { battleReference, battleRules } = JSON.parse(createPokePilotPromptParts(req).data);
      expect(battleReference.movesByTarget).toEqual({
        "all-adjacent": ["surf", "discharge"], "all-adjacent-foes": ["blizzard"], "ally-side": ["testmove"],
      });
      expect(battleRules.activeAlliesPerPokemon).toBe(format === "singles" ? 0 : 1);
    }
    req.mechanics.moves[0].target = "all-adjacent-foes";
    req.mechanics.moves.push({ ...req.mechanics.moves[1] });
    const { battleReference } = JSON.parse(createPokePilotPromptParts(req).data);
    expect(battleReference.movesByTarget).toEqual({ "all-adjacent": ["discharge"], "ally-side": ["testmove"] });
  });

  it("retains selection conditions, even for old broad tags, without picking an attacker", () => {
    const req = team(member(2, "User", 90, "uproar", "counter", "metalburst", "surf"));
    req.mechanics.moves = [
      { id: "uproar", displayName: "A", target: "any-adjacent" },
      { id: "counter", displayName: "B", target: "field" },
      { id: "metalburst", displayName: "C", target: "effect-defined" },
      { id: "surf", displayName: "D", target: "all-adjacent" },
    ];
    const legacy = structuredClone(req);
    const { text } = serializePokePilotModelRequest(req);
    const { battleReference } = JSON.parse(text);
    expect(battleReference).toEqual({
      movesByTarget: {
        "random-foe": ["uproar"], "effect-defined": ["counter", "metalburst"], "all-adjacent": ["surf"],
      },
      targetRules: {
        uproar: reference.targetRules.uproar, counter: reference.targetRules.counter,
        metalburst: reference.targetRules.metalburst,
      },
      nonzeroPriorities: { counter: -5 },
    });
    expect(battleReference.targetRules.metalburst.priority).toBe(0);
    expect(expandModelInput(text)).toEqual(legacy);
    expect(req).toEqual(legacy);
    req.mechanics.moves[0].target = normalizeMoveTarget("randomNormal");
    req.mechanics.moves[1].target = normalizeMoveTarget("scripted");
    expect(JSON.parse(serializePokePilotModelRequest(req).text).battleReference).toEqual(battleReference);
    req.mechanics.moves[0].target = "self";
    const conflict = JSON.parse(serializePokePilotModelRequest(req).text).battleReference;
    expect(conflict.movesByTarget).not.toHaveProperty("random-foe");
    expect(conflict.targetRules).not.toHaveProperty("uproar");
  });

  it("attaches full source rules to unselected options without turning them into selected moves", () => {
    const req = team(member(1, "User", 65, "surf"));
    req.scope = "recommendation";
    req.mechanics.moves = [{ id: "surf", displayName: "Existing" }];
    req.recommendationCandidates = [{
      pokemonId: "option", abilities: [], types: ["water"], fit: { resistsTeamThreats: [] },
      target: { mode: "addition", slotIndex: 4 },
      commonSet: { item: null, moves: [{ id: "mirror-coat", effect: "Short" }] },
      usageOptions: { alternativeMoves: [{ id: "outrage" }, { id: "surf" }] },
    }] as unknown as CopilotAnalysisRequest["recommendationCandidates"];
    const { text } = serializePokePilotModelRequest(req);
    const { battleReference } = JSON.parse(text);
    expect(battleReference.movesByTarget).toEqual({ "all-adjacent": ["surf"] });
    expect(battleReference.optionMovesByTarget).toEqual({
      "effect-defined": ["mirrorcoat"], "random-foe": ["outrage"],
    });
    expect(battleReference.targetRules).toEqual({
      mirrorcoat: reference.targetRules.mirrorcoat, outrage: reference.targetRules.outrage,
    });
    expect(battleReference.nonzeroPriorities).toEqual({ mirrorcoat: -5 });
    expect(expandModelInput(text)).toEqual(req);
  });

  it.each(["exact", "meta"] as const)("separates %s opponent move pools and does not infer selected moves", mode => {
    const req = team(member(0, "Own", 95, "thrash"));
    req.scope = "matchup";
    req.mechanics.moves = [{ id: "thrash", displayName: "Own move" }];
    const opponent = { moves: [{ id: "thrash" }, { id: "comeuppance" }] };
    req.matchup = (mode === "exact"
      ? { mode, opponent: { ...opponent, selectedMoveIds: ["thrash"] }, members: [] }
      : { mode, threats: [{ opponent, members: [] }, { opponent, members: [] }], replacementEvidence: [] }
    ) as unknown as CopilotAnalysisRequest["matchup"];
    const { text } = serializePokePilotModelRequest(req);
    const { battleReference } = JSON.parse(text);
    expect(battleReference.movesByTarget).toEqual({ "random-foe": ["thrash"] });
    expect(battleReference).not.toHaveProperty("optionMovesByTarget");
    expect(battleReference.opponentPoolByTarget).toEqual({
      "random-foe": ["thrash"], "effect-defined": ["comeuppance"],
    });
    expect(battleReference.targetRules.comeuppance).toEqual(reference.targetRules.comeuppance);
    expect(expandModelInput(text)).toEqual(req);
  });

  it("keeps the whole active allied group distinct from choosing one ally or setting a side effect", () => {
    const req = team(member(1, "Any", 95, "lifedew", "healpulse", "wideguard", "helpinghand"));
    req.mechanics.moves = req.sets[0].moves.map(({ id }) => ({ id, displayName: id }));
    const { battleReference } = JSON.parse(createPokePilotPromptParts(req).data);
    expect(battleReference.movesByTarget).toEqual({
      "self-and-allies": ["lifedew"], "any-adjacent": ["healpulse"],
      "ally-side": ["wideguard"], "adjacent-ally": ["helpinghand"],
    });
  });
});
