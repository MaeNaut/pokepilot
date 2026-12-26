import { expect, it } from "vitest";
import { estimateCopilotSeconds } from "./copilotEstimate";
import type { CopilotAnalysisRequest } from "./copilotContracts";

function request(members = 6): CopilotAnalysisRequest {
  return {
    version: 35, locale: "ko", scope: "team", battleFormat: "singles", teamName: "Estimate test", selectedSlot: 0,
    typeLabels: [], megaOptions: [], candidateFilters: [], recommendationCandidates: [],
    mechanics: { moves: [], abilities: [], items: [] },
    sets: Array.from({ length: members }, (_, slotIndex) => ({
      slotIndex, pokemonId: `pokemon-${slotIndex}`, displayName: `Pokemon ${slotIndex}`, moves: [], megaEvolution: null,
      ability: null, item: null, defensiveProfile: { weaknesses: [], resistances: [], immunities: [] },
    })),
    diagnostics: { filledSlots: members },
  } as unknown as CopilotAnalysisRequest;
}

it("accounts for team size and battle format without mutating the request", () => {
  const base = request();
  const original = JSON.stringify(base);
  const full = estimateCopilotSeconds(base)!;
  expect(estimateCopilotSeconds(request(3))![1]).toBeLessThan(full[1]);
  expect(estimateCopilotSeconds({ ...base, battleFormat: "doubles" })).not.toEqual(full);
  expect(JSON.stringify(base)).toBe(original);
});

it.each(["team", "pokemon", "recommendation", "optimization"] as const)("shows a valid time range for %s", (scope) => {
  const [min, max] = estimateCopilotSeconds({ ...request(), scope })!;
  expect(min).toBeGreaterThan(0);
  expect(max).toBeGreaterThan(min);
});

it("omits unsupported or empty estimates", () => {
  expect(estimateCopilotSeconds(request(0))).toBeNull();
  expect(estimateCopilotSeconds({ ...request(), scope: "matchup" })).toBeNull();
});
