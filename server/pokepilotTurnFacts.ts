import { normalizeShowdownId as id } from "../src/api/showdownIds.js";
import { normalizeMoveTarget } from "../src/api/showdownData.js";
import { getAutomaticFieldReference } from "../src/calculator/automaticEnvironment.js";
import type { CopilotAnalysisRequest, CopilotSetSnapshot } from "../src/utils/copilotContracts.js";
import type { CopilotMechanicEntry } from "../src/utils/copilotMechanics.js";
import { getCopilotComparableSpeed, getCopilotItemSpeedMultiplier } from "../src/utils/copilotSpeed.js";
import reference from "./battleReference.generated.json" with { type: "json" };

const targets = new Map(Object.entries(reference.targets).flatMap(([target, moves]) =>
  moves.map(move => [move, normalizeMoveTarget(target)] as const)));
const targetRules = new Map(Object.entries(reference.targetRules));
const fields = new Map(Object.entries(reference.fields));

function indexedTarget(move: string, supplied: CopilotMechanicEntry["target"]) {
  const catalog = targets.get(move);
  if (!supplied) return catalog;
  // Older snapshots used these two broader labels. Keep all other conflicts out of the index.
  if (catalog === "random-foe" && supplied === "any-adjacent") return catalog;
  if (catalog === "effect-defined" && supplied === "field") return catalog;
  return !catalog || supplied === catalog ? supplied : undefined;
}

export function adjustedSpeed(set: CopilotSetSnapshot, request: CopilotAnalysisRequest) {
  if (!set.item || !set.stats) return;
  const items = request.mechanics.items.filter(item => id(item.id) === id(set.item ?? ""));
  if (items.length !== 1 || getCopilotItemSpeedMultiplier(set, request.mechanics) === 1) return;
  return getCopilotComparableSpeed(set, request.mechanics) ?? undefined;
}

// Only index targets and reference rules. A position being in range says nothing about damage.
export function battleReference(
  request: CopilotAnalysisRequest,
  lookupMove: (value: string) => CopilotMechanicEntry | null,
  lookupAbility: (value: string) => CopilotMechanicEntry | null,
) {
  const selected = new Set(request.sets.flatMap(set => set.moves.map(move => id(move.id))));
  const options = new Set([
    ...request.recommendationCandidates.flatMap(c => [
      ...(c.commonSet?.moves ?? []), ...(c.usageOptions?.alternativeMoves ?? []),
    ]),
    ...(request.optimization?.moveMechanics ?? []),
  ].map(move => id(move.id)));

  const selectedTargets = new Map<string, string[]>();
  const optionTargets = new Map<string, string[]>();
  const opponentTargets = new Map<string, string[]>();
  const rules = new Map<string, { priority: number; desc: string }>();
  const fieldIds = new Set<string>();
  const priorities: [string, number][] = [];
  function addTarget(groups: Map<string, string[]>, move: string, target: CopilotMechanicEntry["target"]) {
    if (!target || target === "unknown") return;
    const members = groups.get(target) ?? [];
    members.push(move);
    groups.set(target, members);
    const rule = targetRules.get(move);
    if (rule) rules.set(move, rule);
  }
  for (const move of new Set([...selected, ...options])) {
    const mechanic = lookupMove(move);
    if (selected.has(move) && !mechanic) continue;
    addTarget(selected.has(move) ? selectedTargets : optionTargets, move, indexedTarget(move, mechanic?.target));
    const priority = rules.get(move)?.priority ?? mechanic?.priority;
    if (priority) priorities.push([move, priority]);
    if (fields.has(move)) fieldIds.add(move);
  }

  // Matchup pools can include observed alternatives as well as selected moves.
  const { matchup } = request;
  const opponentPool = matchup?.mode === "exact" ? matchup.opponent.moves
    : matchup?.threats.flatMap(threat => threat.opponent.moves) ?? [];
  for (const move of new Set(opponentPool.map(entry => id(entry.id)))) {
    addTarget(opponentTargets, move, targets.get(move));
  }

  const abilitySources = request.sets.flatMap(set => [set, set.megaEvolution].flatMap(owner => {
    if (!owner?.ability || !lookupAbility(owner.ability)) return [];
    const abilityId = id(owner.ability);
    const field = getAutomaticFieldReference(abilityId);
    if (!field || !fields.has(field.moveId)) return [];
    fieldIds.add(field.moveId);
    return [{ slotIndex: set.slotIndex, form: owner === set ? "current" : "mega", abilityId, fieldRef: field.moveId }];
  }));
  if (!selectedTargets.size && !optionTargets.size && !opponentTargets.size && !fieldIds.size && !priorities.length) return;
  return {
    ...(selectedTargets.size && { movesByTarget: Object.fromEntries(selectedTargets) }),
    ...(optionTargets.size && { optionMovesByTarget: Object.fromEntries(optionTargets) }),
    ...(opponentTargets.size && { opponentPoolByTarget: Object.fromEntries(opponentTargets) }),
    ...(rules.size && { targetRules: Object.fromEntries(rules) }),
    ...(priorities.length && { nonzeroPriorities: Object.fromEntries(priorities) }),
    ...(abilitySources.length && { abilitySources }),
    ...(fieldIds.size && { fieldMoves: Object.fromEntries([...fieldIds].map(key => [key, fields.get(key)])) }),
  };
}
