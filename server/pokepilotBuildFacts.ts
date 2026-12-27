import { normalizeShowdownId as id } from "../src/api/showdownIds.js";
import { calculateChampionsStats, getNatureById } from "../src/data/natures.js";
import type { CopilotAnalysisRequest, CopilotSetOptimizationCandidateSnapshot } from "../src/utils/copilotContracts.js";

// Keep actual holdings and independent samples separate. Do not rank or resolve alternatives.
export function itemInventory(request: CopilotAnalysisRequest) {
  if (!request.recommendationCandidates.length && !request.optimization?.candidates.some(c => c.itemChanged)) return;
  const roster = request.sets.map(set => ({
    slotIndex: set.slotIndex,
    pokemonId: set.pokemonId,
    itemId: id(set.item ?? "") || null,
  }));
  const samples = request.recommendationCandidates.map(candidate => ({
    pokemonId: candidate.pokemonId,
    mode: candidate.target.mode,
    slotIndex: candidate.target.slotIndex,
    commonItemId: id(candidate.commonSet?.item ?? "") || null,
    usageItemIds: (candidate.usageOptions?.items ?? []).map(option => id(option.id)).filter(Boolean),
  }));
  return { roster, samples };
}

// The set's existing projected stats belong to its current spread, not the proposed one.
export function megaProjection(request: CopilotAnalysisRequest, candidate: CopilotSetOptimizationCandidateSnapshot) {
  const plan = request.optimization;
  if (!plan || plan.mode !== "general" || candidate.slotIndex !== plan.slotIndex || candidate.itemChanged) return;
  const owner = request.sets.find(s => s.slotIndex === plan.slotIndex);
  const mega = owner?.megaEvolution;
  if (!owner || owner.isMegaForm || owner.pokemonId !== plan.playerPokemonId || !mega?.baseStats || !mega.stats ||
      !owner.item || !candidate.itemId || id(owner.item) !== id(candidate.itemId)) return;
  const nature = getNatureById(candidate.natureId);
  if (nature.id !== candidate.natureId) return;
  const stats = calculateChampionsStats(mega.baseStats, candidate.evs, nature);
  return stats;
}
