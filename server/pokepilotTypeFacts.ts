import { typeChart } from "../src/data/typeChart.js";
import { pokemonTypes, type PokemonType } from "../src/types.js";
import type { CopilotAnalysisRequest, CopilotSetSnapshot } from "../src/utils/copilotContracts.js";

type Profile = CopilotSetSnapshot["defensiveProfile"];

function taken(profile: Profile, type: PokemonType) {
  if (profile.immunities.some(hit => hit.type === type)) return 0;
  return profile.weaknesses.find(hit => hit.type === type)?.multiplier
    ?? profile.resistances.find(hit => hit.type === type)?.multiplier ?? 1;
}

function receivedBy(other: Profile, owner: Profile) {
  return Object.fromEntries(owner.weaknesses.flatMap(({ type }) => {
    const multiplier = taken(other, type);
    return multiplier < 1 ? [[type, multiplier]] : [];
  }));
}

function states(set: CopilotSetSnapshot) {
  const current = { profile: set.defensiveProfile, projected: false, mega: set.isMegaForm };
  return !set.isMegaForm && set.megaEvolution
    ? [current, { profile: set.megaEvolution.defensiveProfile, projected: true, mega: true }]
    : [current];
}

// Rebuild from the owners: older clients can supply just a prefix of defensiveCoverage.
function pairMultipliers(sets: CopilotSetSnapshot[]) {
  const rows = [];
  for (const [i, a] of sets.entries()) {
    for (const b of sets.slice(i + 1)) {
      for (const left of states(a)) {
        for (const right of states(b)) {
          if (left.mega && right.mega) continue;
          const onB = receivedBy(right.profile, left.profile);
          const onA = receivedBy(left.profile, right.profile);
          if (!Object.keys(onB).length && !Object.keys(onA).length) continue;
          const projectedSlot = left.projected ? a.slotIndex : right.projected ? b.slotIndex : null;
          rows.push([a.slotIndex, b.slotIndex, projectedSlot, onB, onA]);
        }
      }
    }
  }
  return {
    columns: ["slotA", "slotB", "projectedSlot", "weaknessOfA_takenByB", "weaknessOfB_takenByA"],
    rows,
  };
}

function formChanges(sets: CopilotSetSnapshot[]) {
  const rows = [];
  for (const set of sets) {
    if (set.isMegaForm || !set.megaEvolution) continue;
    for (const type of pokemonTypes) {
      const before = taken(set.defensiveProfile, type);
      const after = taken(set.megaEvolution.defensiveProfile, type);
      if (before !== after) rows.push([set.slotIndex, type, before, after]);
    }
  }
  return { columns: ["slotIndex", "incomingType", "current", "mega"], rows };
}

function attackingTypes(sets: CopilotSetSnapshot[]) {
  const byType = new Map<PokemonType, Array<[number, string]>>();
  for (const set of sets) {
    for (const move of set.moves) {
      if (move.category === "status" || !move.power || move.power <= 0) continue;
      const entries = byType.get(move.type) ?? [];
      entries.push([set.slotIndex, move.id]);
      byType.set(move.type, entries);
    }
  }
  if (!byType.size) return;
  // The type chart is distinct from a move's effective type or any specific target.
  const vsSingleType = Object.fromEntries(pokemonTypes.map(defense => [
    defense, Object.fromEntries([...byType.keys()].flatMap(attack => {
      const value = typeChart[attack][defense];
      return value === undefined ? [] : [[attack, value]];
    })),
  ]));
  return { selectedByBaseType: Object.fromEntries(byType), vsSingleType };
}

export function typeReference(request: CopilotAnalysisRequest) {
  if (request.scope !== "team" && request.scope !== "pokemon") return;
  const sets = [...request.sets].sort((a, b) => a.slotIndex - b.slotIndex);
  const pairs = pairMultipliers(sets);
  const changes = formChanges(sets);
  const attacks = attackingTypes(sets);
  if (!pairs.rows.length && !changes.rows.length && !attacks) return;
  return {
    ...(changes.rows.length && { damageTakenChanges: changes }),
    ...(pairs.rows.length && { pairs }),
    ...attacks,
  };
}
