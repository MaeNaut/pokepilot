import { describe, expect, it } from "vitest";
import { defaultEvs } from "../src/data/natures";
import type { PokemonType } from "../src/types";
import type { CopilotAnalysisRequest, CopilotRecommendation, CopilotSetSnapshot } from "../src/utils/copilotContracts";
import type { CopilotGroundedModelOutput, CopilotModelOutput } from "../src/utils/copilotModelTypes";
import { createCopilotTypeLabels } from "../src/utils/copilotRequestLabels";
import { createPokemonDefensiveProfile } from "../src/utils/teamDiagnostics";
import { composePokePilotAnalysis } from "./pokepilotAnalysisCopy";
import { reviewHostedCopilotAnalysis, validateHostedCopilotAnalysis } from "./pokepilotAnalysisValidation";
import { describeSampleChanges } from "./pokepilotSampleExplanation";
import { describeDefenses, groundDefensiveClaims } from "./pokepilotTypeExplanation";

function member(slotIndex: number, displayName: string, types: PokemonType[], ability = "") {
  return {
    slotIndex, displayName, types, moves: [], megaEvolution: null,
    defensiveProfile: createPokemonDefensiveProfile({ types }, ability),
  } as unknown as CopilotSetSnapshot;
}

function roster(sets: CopilotSetSnapshot[], locale: "ko" | "en" = "en") {
  return {
    locale, scope: "team", sets, selectedSlot: 0, typeLabels: createCopilotTypeLabels(locale),
  } as CopilotAnalysisRequest;
}

function analysis(scope: CopilotModelOutput["scope"], text: string): CopilotModelOutput {
  return { version: 2, scope, title: "QA", paragraphs: [text], recommendations: [] };
}

function card(id: string, reason: string): CopilotRecommendation {
  return { id, reason, title: "Compare these options", priority: "medium" };
}

describe("defensive explanations from the submitted roster", () => {
  it("repairs the reversed Fire/Rock pair in the archived Froslass team without changing the plan", () => {
    const request = roster([
      member(0, "수컷 대쓰여너", ["water", "ghost"]), member(1, "포푸니크", ["fighting", "poison"]),
      member(2, "망나뇽", ["dragon", "flying"]), member(3, "알로라 나인테일", ["ice", "fairy"]),
      member(4, "대도각참", ["dark", "steel"]), member(5, "눈여아", ["ice", "ghost"]),
    ], "ko");
    const text = "불꽃 공격은 알로라 나인테일·대도각참·눈여아를 압박하고 바위 공격도 망나뇽·알로라 나인테일·눈여아를 압박하므로, 대도각참과 수컷 대쓰여너처럼 각각 불꽃 또는 바위에 저항하는 동료를 네 마리 선택에 포함하는 편이 유용합니다.";
    const raw = analysis("team", text);
    const result = composePokePilotAnalysis(raw, request);
    expect(raw.paragraphs).toEqual([text]);
    expect(result.paragraphs[0]).toBe(text.replace("불꽃 또는 바위", "바위·불꽃"));
    expect(result.paragraphs[1]).toContain("불꽃: 알로라 나인테일·대도각참·눈여아 (2배) / 수컷 대쓰여너·망나뇽 (반감)");
    expect(result.paragraphs[1]).toContain("바위: 망나뇽·알로라 나인테일·눈여아 (2배) / 포푸니크·대도각참 (반감)");
    expect(composePokePilotAnalysis(result, request)).toEqual(result);
  });

  const team = roster([member(0, "Kingambit", ["dark", "steel"]), member(1, "Basculegion", ["water", "ghost"])]);
  it("only reorders a uniquely reversed pair or corrects a literal statement", () => {
    expect(groundDefensiveClaims("Kingambit and Basculegion resist Fire and Rock, respectively.", team))
      .toBe("Kingambit and Basculegion resist Rock and Fire, respectively.");
    expect(groundDefensiveClaims("Kingambit resists Fire.", team)).toBe("Fire: Kingambit (2×).");
    expect(groundDefensiveClaims("Basculegion resists Fighting.", team)).toBe("Fighting: Basculegion (immune).");
  });

  it.each([
    "If the move changes type, Kingambit and Basculegion resist Fire and Rock, respectively.",
    "Kingambit and Basculegion resist Rock and Fire, respectively.",
    "Kingambit and Basculegion resist Grass and Rock, respectively.",
    "Basculegion is immune to Fighting.",
    "Kingambit can take Fire with support.",
    "Kingambit is not immune to Fire.",
    "The opponent's Kingambit resists Fire.",
  ])("leaves correct, conditional and ambiguous prose alone: %s", text => {
    expect(groundDefensiveClaims(text, team)).toBe(text);
  });

  it("resolves an immunity claim for each party, not the team as a whole", () => {
    const request = roster([
      member(0, "Garchomp", ["ground", "dragon"]), member(1, "Basculegion Male", ["water", "ghost"]),
      member(2, "Sinistcha", ["grass", "ghost"]), member(3, "Milotic", ["water"]),
    ]);
    const both = "Garchomp and Basculegion Male give the team Electric-type immunity, while Choice Scarf raises Speed.";
    expect(groundDefensiveClaims(both, request)).toBe(
      "Garchomp is immune to Electric and Basculegion Male is weak to Electric (2×), while Choice Scarf raises Speed.");
    const contrast = "Watch Earthquake; Sinistcha is immune to Ground-type attacks, but Milotic is not.";
    expect(groundDefensiveClaims(contrast, request)).toBe(
      "Watch Earthquake; Sinistcha resists Ground (0.5×) and Milotic is neutral to Ground.");
    const correct = "Garchomp is immune to Electric, but Milotic is not.";
    expect(groundDefensiveClaims(correct, request)).toBe(correct);
  });

  it("retains only a verified ally immunity and leaves conditional item effects alone", () => {
    const rotom = { ...member(1, "프로스트로토무", ["electric", "ice"], "Levitate"), abilityDisplayName: "부유" };
    const req = roster([member(0, "골루그", ["ground", "ghost"]), rotom], "ko");
    const text = "아군 골루그의 땅 면역이나 프로스트로토무의 부유를 활용할 수 있습니다.";
    expect(groundDefensiveClaims(text, req)).toBe("아군 프로스트로토무의 부유를 활용할 수 있습니다.");
    const unknown = text.replace("부유", "다른 특성");
    expect(groundDefensiveClaims(unknown, req)).toBe(unknown);
    const balloon = roster([{ ...member(0, "Heatran", ["fire", "steel"]), item: "Air Balloon" }]);
    expect(groundDefensiveClaims("Heatran is immune to Ground.", balloon)).toBe("Heatran is immune to Ground.");
  });

  it("does not rewrite duplicates, hypothetical opponents or the wrong slot", () => {
    const text = "Kingambit resists Fire.";
    expect(groundDefensiveClaims(text, { ...team, sets: [...team.sets, member(3, "Kingambit", ["fire"])] })).toBe(text);
    expect(groundDefensiveClaims(text, { ...team, scope: "matchup" })).toBe(text);
    expect(describeDefenses({ ...team, scope: "pokemon", selectedSlot: 5 })).toBe("");
  });

  it("distinguishes current and projected weaknesses without counting the same slot as cover", () => {
    const base = member(3, "Charizard", ["fire", "flying"]);
    base.megaEvolution = { ...member(3, "Mega Charizard X", ["fire", "dragon"]) };
    const request = roster([member(2, "Rotom", ["electric", "ghost"], "Levitate"), base]);
    request.scope = "pokemon";
    request.selectedSlot = 3;
    request.typeLabels = request.typeLabels.filter(t => t.id === "rock" || t.id === "ground");
    const result = describeDefenses(request);
    expect(result).toContain("Rock: Charizard (4×) / Mega Charizard X (2×)");
    expect(result).toContain("Ground: Mega Charizard X (2×) / Charizard, Rotom (immune)");
    expect(describeDefenses({ ...request, scope: "team" })).not.toContain("Mega Charizard X");
  });

  it("keeps the raw audit failure even when the displayed statement is repaired", () => {
    const request: CopilotAnalysisRequest = { ...team, scope: "pokemon" };
    const output: CopilotGroundedModelOutput = {
      analysis: analysis("pokemon", "Kingambit resists Fire."),
      strategyAudit: {
        plans: [], interactions: [], candidateFacts: [], recommendationEvidence: [],
        facts: [{ id: "fire", kind: "resists", subjectSlotIndex: 0, objectSlotIndex: -1, state: "current", valueId: "fire" }],
      },
    };
    const result = reviewHostedCopilotAnalysis(output, request);
    expect(result.analysis.paragraphs[0]).toBe("Fire: Kingambit (2×).");
    expect(result.qualityWarnings).toContain("grounding-incomplete");
    expect(result.diagnostics.rawAuditErrors).toContain("strategyAudit.facts[0] contradicts the supplied defensive profile.");
    expect(result.diagnostics.proseVerified).toBe(false);
    expect(() => validateHostedCopilotAnalysis(output, request)).toThrow("invalid response");
  });

  it("keeps all four strategy paragraphs and adds the 4x weakness only once", () => {
    const request = roster([member(0, "Charizard", ["fire", "flying"])]);
    const raw = { ...analysis("team", ""), paragraphs: ["One.", "Two.", "Three.", "Four."] };
    const rendered = composePokePilotAnalysis(raw, request);
    expect(rendered.paragraphs).toEqual(["One.", "Two.", "Three.", "Four. Rock: Charizard (4×)."]);
    expect(composePokePilotAnalysis(rendered, request)).toEqual(rendered);
  });

  it("uses the selected candidate's actual ability even when the fit calls it a resistance", () => {
    const request = { ...team, scope: "recommendation", recommendationCandidates: [{
      pokemonId: "rotom", types: ["electric", "ghost"], commonSet: { ability: "Levitate" },
      fit: { resistsTeamThreats: ["ground"], addsUnansweredWeaknesses: ["ground"], amplifiesTeamThreats: [], weakTo: ["ghost"] },
    }] } as unknown as CopilotAnalysisRequest;
    const cards = [card("other", "Other."), card("rotom", "Pivot.")];
    const result = composePokePilotAnalysis({ ...analysis("recommendation", "Role."), recommendations: cards }, request);
    expect(result.recommendations[0]).toEqual(cards[0]);
    expect(result.recommendations[1].reason).toBe("Pivot. Defensive profile: Ground immune, Ghost 2×.");
    expect(composePokePilotAnalysis(result, request)).toEqual(result);
  });
});

describe("sample descriptions from the exact selected candidate", () => {
  const fast = { ...defaultEvs, hp: 2, specialAttack: 32, speed: 32 };
  function sample(locale: "en" | "ko" = "ko", evs = defaultEvs) {
    const shared = { natureId: "timid", natureDisplayName: locale === "ko" ? "겁쟁이" : "Timid" };
    return {
      locale, scope: "optimization", optimization: {
        slotIndex: 2, playerDisplayName: "Charizard", currentBuild: { ...shared, evs },
        candidates: [
          { ...shared, evs, id: "set-current", slotIndex: 2 },
          { ...shared, evs: fast, id: "set-fast", slotIndex: 2 },
          { natureId: "modest", natureDisplayName: "Modest", evs: fast, id: "set-modest", slotIndex: 2 },
          { ...shared, evs: fast, id: "other-slot", slotIndex: 3 },
        ],
      },
    } as unknown as CopilotAnalysisRequest;
  }

  it("separates the archived Charizard's retained role from investing from zero", () => {
    const reason = "현재의 열풍·웨더볼·폭풍·방어를 유지하면서 특수공격과 스피드를 모두 강화하는 배분입니다. 체력 28·방어 14·특수공격 3·스피드 21의 대안보다 내구를 얻지는 못하지만, 특수 공격수라는 현재 역할의 공격 투자를 보존합니다.";
    const recommendation = card("set-fast", reason);
    const raw = { ...analysis("optimization", "특수 공격수 역할을 유지합니다."), recommendations: [recommendation] };
    const request = sample();
    const result = composePokePilotAnalysis(raw, request);
    expect(result.paragraphs).toEqual(raw.paragraphs);
    expect(result.recommendations[0]).toEqual({
      ...recommendation, title: "겁쟁이 유지 · 특수공격·스피드에 새로 투자",
      reason: reason.replace("역할의 공격 투자를 보존합니다.", "역할에 맞춰 노력치를 새로 배분합니다."),
    });
    expect(recommendation.reason).toBe(reason);
    expect(composePokePilotAnalysis(result, request)).toEqual(result);
  });

  it("compares increases rather than the largest totals, and distinguishes nature-only changes", () => {
    const old = { ...defaultEvs, hp: 32, specialAttack: 2, speed: 32 };
    const request = sample("en", old);
    expect(describeSampleChanges(card("set-fast", "Keep the speed."), request).title).toBe("Keep Timid · Shift points to Sp.A");
    const matchup = { ...sample("en", fast), scope: "matchup" as const };
    expect(describeSampleChanges(card("set-modest", "Trade speed for damage."), matchup).title)
      .toBe("Charizard: Timid → Modest · Keep the spread");
    expect(describeSampleChanges(card("set-fast", "This spread preserves the current offensive investment."), sample("en")).reason)
      .toBe("This spread allocates new Stat Points.");
  });

  it("distinguishes the same new move replacing different moves with the same investment", () => {
    const request = sample("en");
    const plan = request.optimization!;
    plan.candidates = ["Hurricane", "Weather Ball"].map((currentMoveDisplayName, slotIndex) => ({
      ...plan.candidates[1], id: `option-${slotIndex}`,
      moveChanges: [{ slotIndex, currentMoveId: "old", currentMoveDisplayName,
        optimizedMoveId: "solarbeam", optimizedMoveDisplayName: "Solar Beam", sameTypeAndCategory: false }],
    }));
    const titles = plan.candidates.map(c => describeSampleChanges(card(c.id, "Sun."), request).title);
    expect(titles[0]).toContain("Hurricane → Solar Beam");
    expect(titles[1]).toContain("Weather Ball → Solar Beam");
  });

  it.each(["set-current", "unknown", "other-slot"])("preserves unchanged, unmatched and unrelated cards: %s", id => {
    const raw = card(id, "현재 투자를 보존합니다.");
    expect(describeSampleChanges(raw, sample())).toBe(raw);
  });

  it.each([
    "현재 겁쟁이 성격과 특수 공격·빠른 행동이라는 역할을 유지하면서 두 핵심 능력치를 함께 높입니다.",
    "다른 후보는 기존 투자를 유지합니다.",
    "파트너의 공격 투자를 보존합니다.",
    "기존 투자를 유지하지 않습니다.",
  ])("does not rewrite a retained role, another allocation or a negation: %s", reason => {
    expect(describeSampleChanges(card("set-fast", reason), sample()).reason).toBe(reason);
  });
});
