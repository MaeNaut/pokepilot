import { describe, expect, it } from "vitest";
import { defaultEvs } from "../src/data/natures";
import type { PokemonType } from "../src/types";
import type { CopilotAnalysisRequest, CopilotRecommendation, CopilotSetSnapshot } from "../src/utils/copilotContracts";
import type { CopilotGroundedModelOutput, CopilotModelOutput } from "../src/utils/copilotModelTypes";
import { createCopilotTypeLabels } from "../src/utils/copilotRequestLabels";
import { createPokemonDefensiveProfile } from "../src/utils/teamDiagnostics";
import { reviewHostedCopilotAnalysis, validateHostedCopilotAnalysis } from "./pokepilotAnalysisValidation";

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

describe("public analysis integrity", () => {
  it("keeps the archived plan without appending a defensive summary", () => {
    const request = roster([
      member(0, "수컷 대쓰여너", ["water", "ghost"]), member(1, "포푸니크", ["fighting", "poison"]),
      member(2, "망나뇽", ["dragon", "flying"]), member(3, "알로라 나인테일", ["ice", "fairy"]),
      member(4, "대도각참", ["dark", "steel"]), member(5, "눈여아", ["ice", "ghost"]),
    ], "ko");
    const text = "불꽃 공격은 알로라 나인테일·대도각참·눈여아를 압박하고 바위 공격도 망나뇽·알로라 나인테일·눈여아를 압박하므로, 대도각참과 수컷 대쓰여너처럼 각각 불꽃 또는 바위에 저항하는 동료를 네 마리 선택에 포함하는 편이 유용합니다.";
    const raw = analysis("team", text);
    expect(reviewHostedCopilotAnalysis(raw, request).analysis).toEqual(raw);
  });

  const team = roster([member(0, "Kingambit", ["dark", "steel"]), member(1, "Basculegion", ["water", "ghost"])]);
  it.each([
    "Kingambit and Basculegion resist Fire and Rock, respectively.",
    "Kingambit resists Fire.",
    "Basculegion resists Fighting.",
    "If the move changes type, Kingambit and Basculegion resist Fire and Rock, respectively.",
    "Kingambit and Basculegion resist Rock and Fire, respectively.",
    "Kingambit and Basculegion resist Grass and Rock, respectively.",
    "Basculegion is immune to Fighting.",
    "Kingambit can take Fire with support.",
    "Kingambit is not immune to Fire.",
    "The opponent's Kingambit resists Fire.",
  ])("preserves model claims irrespective of wording or correctness: %s", text => {
    const raw = { ...analysis("team", text), recommendations: [{ ...card("plan", text), title: text }] };
    expect(reviewHostedCopilotAnalysis(raw, team).analysis).toEqual(raw);
  });

  it("keeps conditional and multi-member statements, and never guesses a missing slot", () => {
    const req = roster([
      member(0, "골루그", ["ground", "ghost"]),
      member(1, "프로스트로토무", ["electric", "ice"], "Levitate"),
    ], "ko");
    const text = "아군 골루그의 땅 면역이나 프로스트로토무의 부유를 활용할 수 있습니다.";
    const raw = analysis("team", text);
    expect(reviewHostedCopilotAnalysis(raw, req).analysis).toEqual(raw);
    expect(reviewHostedCopilotAnalysis(analysis("pokemon", text),
      { ...team, scope: "pokemon", selectedSlot: 5 }).analysis.paragraphs).toEqual([text]);
  });

  it("flags a contradiction without silently rewriting it", () => {
    const request: CopilotAnalysisRequest = { ...team, scope: "pokemon" };
    const output: CopilotGroundedModelOutput = {
      analysis: analysis("pokemon", "Kingambit resists Fire."),
      strategyAudit: {
        plans: [], interactions: [], candidateFacts: [], recommendationEvidence: [],
        facts: [{ id: "fire", kind: "resists", subjectSlotIndex: 0, objectSlotIndex: -1, state: "current", valueId: "fire" }],
      },
    };
    const result = reviewHostedCopilotAnalysis(output, request);
    expect(result.analysis).toEqual(output.analysis);
    expect(result.qualityWarnings).toContain("grounding-incomplete");
    expect(result.diagnostics.rawAuditErrors).toContain("strategyAudit.facts[0] contradicts the supplied defensive profile.");
    expect(result.diagnostics.proseVerified).toBe(false);
    expect(() => validateHostedCopilotAnalysis(output, request)).toThrow("invalid response");
  });

  it("keeps all four strategy paragraphs without appending even an unambiguous weakness", () => {
    const request = roster([member(0, "Charizard", ["fire", "flying"])]);
    const raw = { ...analysis("team", ""), paragraphs: ["One.", "Two.", "Three.", "Four."] };
    expect(reviewHostedCopilotAnalysis(raw, request).analysis).toEqual(raw);
  });
});

describe("sample recommendation integrity", () => {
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

  it("preserves the archived wording even when it contradicts a zero allocation", () => {
    const reason = "현재의 열풍·웨더볼·폭풍·방어를 유지하면서 특수공격과 스피드를 모두 강화하는 배분입니다. 체력 28·방어 14·특수공격 3·스피드 21의 대안보다 내구를 얻지는 못하지만, 특수 공격수라는 현재 역할의 공격 투자를 보존합니다.";
    const recommendation = card("set-fast", reason);
    const raw = { ...analysis("optimization", "특수 공격수 역할을 유지합니다."), recommendations: [recommendation] };
    expect(reviewHostedCopilotAnalysis(raw, sample()).analysis).toEqual(raw);
  });

  it("distinguishes the same new move replacing different moves with the same investment", () => {
    const request = sample("en");
    const plan = request.optimization!;
    plan.candidates = ["Hurricane", "Weather Ball"].map((currentMoveDisplayName, slotIndex) => ({
      ...plan.candidates[1], id: `option-${slotIndex}`,
      moveChanges: [{ slotIndex, currentMoveId: "old", currentMoveDisplayName,
        optimizedMoveId: "solarbeam", optimizedMoveDisplayName: "Solar Beam", sameTypeAndCategory: false }],
    }));
    const raw = { ...analysis("optimization", "Choose a slot."), recommendations: [
      card("option-1", "Keep the first move."), card("option-0", "Keep the other move."),
    ] };
    expect(reviewHostedCopilotAnalysis(raw, request).analysis).toEqual(raw);
  });
  it.each([
    "현재 겁쟁이 성격과 특수 공격·빠른 행동이라는 역할을 유지하면서 두 핵심 능력치를 함께 높입니다.",
    "다른 후보는 기존 투자를 유지합니다.",
    "파트너의 공격 투자를 보존합니다.",
    "기존 투자를 유지하지 않습니다.",
    "현재 노력을 유지합니다.",
    "This spread preserves the current offensive investment.",
  ])("does not rewrite a retained role, another allocation or a negation: %s", reason => {
    const raw = { ...analysis("optimization", reason), recommendations: [card("set-fast", reason)] };
    expect(reviewHostedCopilotAnalysis(raw, sample()).analysis).toEqual(raw);
  });
});
