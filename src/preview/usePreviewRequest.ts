import { useCopilotRequestPreparation as usePrepare } from "../hooks/useCopilotRequestPreparation";
import type { CopilotAnalysisRequest } from "../utils/copilotContracts";
import { readExample } from "./examples";

// Keep real workspace fingerprints but replay the original candidates for the two
// tabs that would otherwise need live usage data and expensive calculations.
export function useCopilotRequestPreparation(input: Parameters<typeof usePrepare>[0]) {
  const { scope } = input;
  const needsExample = scope === "optimization" || scope === "recommendation";
  const base = usePrepare(needsExample ? { ...input, scope: "pokemon" } : input);
  if (!needsExample) return base;
  const request = { ...base.request, scope };
  async function prepareRequest(): Promise<CopilotAnalysisRequest> {
    const { response } = await readExample(request);
    if (scope === "recommendation") {
      return { ...request, recommendationCandidates: response.recommendationCandidates ?? [] };
    }

    const candidates = response.optimizationCandidates ?? [];
    const current = candidates.find(candidate => candidate.id === "set-current");
    const player = request.sets.find(set => set.slotIndex === current?.slotIndex);
    if (!current || !player) throw new Error("The optimization example requires the preset team");
    return {
      ...request,
      optimization: {
        mode: "general", slotIndex: current.slotIndex, configuredDirection: "player-to-opponent",
        playerPokemonId: player.pokemonId, playerDisplayName: player.displayName,
        opponentPokemonId: null, opponentDisplayName: null, field: null,
        currentBuild: current, moveMechanics: [], itemMechanics: [], candidates,
      },
    };
  }
  return { ...base, request, prepareRequest };
}
