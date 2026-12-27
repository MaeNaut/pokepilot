import type { CopilotAnalysisRequest, CopilotMegaEvolutionSnapshot, CopilotSetSnapshot } from "../src/utils/copilotContracts.js";
import { normalizeShowdownId } from "../src/api/showdownIds.js";
import { statKeys } from "../src/data/natures.js";
import type { CopilotMechanicEntry } from "../src/utils/copilotMechanics.js";
import { createPokemonDefensiveProfile } from "../src/utils/teamDiagnostics.js";
import { itemInventory, megaProjection } from "./pokepilotBuildFacts.js";
import { adjustedSpeed, battleReference } from "./pokepilotTurnFacts.js";
import { typeReference } from "./pokepilotTypeFacts.js";

const ownerMechanicsInstructions =
  "Each set.mechanics links effects to that current set's selected moves, " +
  "active ability and held item. megaEvolution.mechanics applies only after " +
  "Mega activation. These links are not extra selected options or simultaneous " +
  "abilities. An unlinked element's effect remains unknown, not absent.";

type OwnerBoundSet = Omit<CopilotSetSnapshot, "megaEvolution"> & {
  mechanics?: { moves: CopilotMechanicEntry[]; ability?: CopilotMechanicEntry; item?: CopilotMechanicEntry };
  megaEvolution: (CopilotMegaEvolutionSnapshot & { mechanics?: { ability: CopilotMechanicEntry } }) | null;
};
type OwnerBoundRequest = Omit<CopilotAnalysisRequest, "sets"> & { sets: OwnerBoundSet[] };

function indexMechanics(entries: CopilotMechanicEntry[]) {
  const index = new Map<string, CopilotMechanicEntry | null>();
  for (const entry of entries) {
    const id = normalizeShowdownId(entry.id);
    if (!id) continue;
    // A conflicting reference cannot safely be assigned to an owner.
    index.set(id, index.has(id) ? null : entry);
  }
  return (value: string | null) => value
    ? index.get(normalizeShowdownId(value)) ?? null
    : null;
}

function bindOwnerMechanics(request: CopilotAnalysisRequest) {
  const move = indexMechanics(request.mechanics.moves);
  const ability = indexMechanics(request.mechanics.abilities);
  const item = indexMechanics(request.mechanics.items);
  let linked = false;
  const sets = request.sets.map((set): OwnerBoundSet => {
    const moves = set.moves.flatMap(selected => {
      const mechanic = move(selected.id);
      return mechanic ? [mechanic] : [];
    });
    const currentAbility = ability(set.ability);
    const heldItem = item(set.item);
    const megaAbility = ability(set.megaEvolution?.ability ?? null);
    if (!moves.length && !currentAbility && !heldItem && !megaAbility) return set;
    linked = true;
    return {
      ...set,
      mechanics: {
        moves,
        ...(currentAbility ? { ability: currentAbility } : {}),
        ...(heldItem ? { item: heldItem } : {}),
      },
      megaEvolution: set.megaEvolution && megaAbility
        ? { ...set.megaEvolution, mechanics: { ability: megaAbility } }
        : set.megaEvolution,
    };
  });
  const modelRequest: OwnerBoundRequest = linked ? { ...request, sets } : request;
  return { request: modelRequest, linked, reference: battleReference(request, move, ability, item) };
}

function currentOwner(set: CopilotSetSnapshot, request: CopilotAnalysisRequest) {
  const { weaknesses, resistances, immunities } = set.defensiveProfile;
  return {
    slotIndex: set.slotIndex, pokemonId: set.pokemonId, displayName: set.displayName,
    types: set.types, ability: set.ability, item: set.item, baseSpeed: set.baseStats?.speed, speed: set.stats?.speed,
    ...(set.megaEvolution && { projected: {
      displayName: set.megaEvolution.displayName, types: set.megaEvolution.types,
      ability: set.megaEvolution.ability, speed: set.megaEvolution.stats?.speed,
    } }),
    selectedMoves: set.moves.map(move => move.displayName),
    speedWithHeldItem: adjustedSpeed(set, request),
    weakTo: weaknesses.map(entry => entry.type),
    resists: resistances.map(entry => entry.type),
    immuneTo: immunities.map(entry => entry.type),
  };
}

function ownerIndex(request: CopilotAnalysisRequest, reference: ReturnType<typeof battleReference>) {
  const { scope, sets, selectedSlot } = request;
  const inventory = itemInventory(request);
  const evidence = {
    ...(reference && { battleReference: reference }),
    typeReference: typeReference(request),
    ...(inventory && { itemInventory: {
      roster: inventory.roster,
      samples: packTable(inventory.samples) ?? inventory.samples,
    } }),
  };
  const describe = (set: CopilotSetSnapshot) => currentOwner(set, request);
  if (scope !== "pokemon") {
    return (scope === "team" && sets.length > 1) || reference?.fieldMoves
      ? { ...evidence, currentTeam: sets.map(describe) } : evidence;
  }
  const target = sets.find(set => set.slotIndex === selectedSlot);
  return {
    ...evidence,
    analysisTarget: target ? describe(target) : null,
    currentTeammates: sets.filter(set => set !== target).map(describe),
  };
}

function modelCandidate(candidate: CopilotAnalysisRequest["recommendationCandidates"][number]) {
  // The ranking and audit contract groups both ways of handling an incoming type.
  const { resistsTeamThreats, ...fit } = candidate.fit;
  const ability = candidate.commonSet?.ability ?? candidate.abilities[0]?.id ?? "";
  const profile = createPokemonDefensiveProfile(candidate, ability);
  const teamThreatDefense = resistsTeamThreats.map(type => ({
    type,
    relation: profile.immunities.some(entry => entry.type === type) ? "immune"
      : profile.resistances.some(entry => entry.type === type) ? "resists" : "unsupported",
  }));
  return { ...candidate, fit: { ...fit, teamThreatDefense } };
}

function modelEvidence(request: OwnerBoundRequest) {
  if (request.scope === "recommendation") {
    return { ...request, recommendationCandidates: request.recommendationCandidates.map(modelCandidate) };
  }
  const plan = request.optimization;
  if (request.scope !== "optimization" || !plan) return request;
  const current = plan.currentBuild.finalStats;
  const candidates = plan.candidates.map(candidate => ({
    ...candidate,
    megaFinalStats: megaProjection(request, candidate),
    finalStatChanges: Object.fromEntries(statKeys
      .filter(key => candidate.finalStats[key] !== current[key])
      .map(key => [key, `${current[key]} -> ${candidate.finalStats[key]}`])),
  }));
  const { evs } = plan.currentBuild;
  const currentBuild = statKeys.every(key => Number.isFinite(evs?.[key]))
    ? { ...plan.currentBuild, evTotal: statKeys.reduce((total, key) => total + evs[key], 0) }
    : plan.currentBuild;
  return { ...request, optimization: { ...plan, currentBuild, candidates } };
}

const sharedDataInstructions =
  "Input encoding: request.sharedData holds exact shared records. An object " +
  "with dataRef stands for the complete record at sharedData[dataRef], including " +
  "all its fields. Resolve references before applying the analysis and audit " +
  "rules; each occurrence retains its surrounding owner, candidate, and " +
  "offense/defense/current/optimized context. References indicate equal data, " +
  "not equal strategic roles. Never print dataRef or sharedData identifiers.";

type SharedRecord = {
  kind: string;
  value: object;
  occurrences: object[];
};

const tableInstructions =
  "For {columns,rows}, read each row as one record in the listed column order. Slot indexes are unchanged.";

function packTable(records: readonly Record<string, unknown>[]) {
  if (records.length < 4) return null;
  const columns = Object.keys(records[0]);
  // Never replace a missing field with null or drop a field introduced in a later row.
  if (!records.every(row => Object.keys(row).length === columns.length &&
    columns.every(key => Object.prototype.hasOwnProperty.call(row, key) && row[key] !== undefined))) return null;
  return { columns, rows: records.map(row => columns.map(key => row[key])) };
}

/** Keep the validated request intact; share exact records only at the model boundary. */
export function serializePokePilotModelRequest(request: CopilotAnalysisRequest) {
  const bound = bindOwnerMechanics(request);
  const owners = ownerIndex(request, bound.reference);
  const evidence = modelEvidence(bound.request);
  const originalText = JSON.stringify({ ...owners, ...evidence });
  const inventoryTable = owners.itemInventory && !Array.isArray(owners.itemInventory.samples);
  const ownerInstructions = [bound.linked && ownerMechanicsInstructions, inventoryTable && tableInstructions]
    .filter(Boolean).join("\n\n");
  const records = new Map<string, SharedRecord>();
  const ownerRecords = new Set<object>();
  const collect = (kind: string, value: object) => {
    const key = `${kind}:${JSON.stringify(value)}`;
    const record = records.get(key);
    if (record) {
      record.occurrences.push(value);
    } else {
      records.set(key, { kind, value, occurrences: [value] });
    }
  };

  for (const set of request.sets) {
    for (const move of set.moves) collect("move", move);
    collect("defense", set.defensiveProfile);
    if (set.megaEvolution) collect("defense", set.megaEvolution.defensiveProfile);
  }
  for (const candidate of request.recommendationCandidates) {
    collect("recommendation-target", candidate.target);
    for (const move of candidate.commonSet?.moves ?? []) collect("move", move);
    for (const ability of candidate.abilities) collect("ability", ability);
    if (candidate.megaEvolution?.ability) collect("ability", candidate.megaEvolution.ability);
    for (const move of candidate.usageOptions?.alternativeMoves ?? []) collect("usage-move", move);
    for (const item of candidate.usageOptions?.items ?? []) collect("usage-item", item);
    for (const spread of candidate.usageOptions?.statPointSpreads ?? []) collect("usage-spread", spread);
  }
  for (const move of request.mechanics.moves) collect("move", move);
  for (const ability of request.mechanics.abilities) collect("ability", ability);
  for (const item of request.mechanics.items) collect("item", item);
  for (const set of bound.request.sets) {
    if (!set.mechanics) continue;
    for (const move of set.mechanics.moves) {
      collect("move", move);
      ownerRecords.add(move);
    }
    if (set.mechanics.ability) {
      collect("ability", set.mechanics.ability);
      ownerRecords.add(set.mechanics.ability);
    }
    if (set.mechanics.item) {
      collect("item", set.mechanics.item);
      ownerRecords.add(set.mechanics.item);
    }
    if (set.megaEvolution?.mechanics) {
      const ability = set.megaEvolution.mechanics.ability;
      collect("ability", ability);
      ownerRecords.add(ability);
    }
  }
  for (const move of request.optimization?.moveMechanics ?? []) collect("move", move);
  for (const item of request.optimization?.itemMechanics ?? []) collect("item", item);
  for (const candidate of evidence.optimization?.candidates ?? []) {
    if ("megaFinalStats" in candidate && candidate.megaFinalStats) collect("mega-stats", candidate.megaFinalStats);
    if (request.optimization?.mode === "general") {
      collect("spread", candidate.evs);
      collect("stats", candidate.finalStats);
      collect("point-change", candidate.statPointChanges);
      if (candidate.generalEvidence) collect("variant", candidate.generalEvidence);
    }
    for (const benchmark of [...candidate.offenseBenchmarks, ...candidate.defenseBenchmarks]) {
      collect("damage", benchmark.current);
      collect("damage", benchmark.optimized);
    }
    if (candidate.speedBenchmark) {
      collect("speed", candidate.speedBenchmark.current);
      collect("speed", candidate.speedBenchmark.optimized);
    }
  }
  if (request.matchup?.mode === "meta") {
    for (const threat of request.matchup.threats) {
      for (const move of threat.opponent.moves) collect("move", move);
      for (const member of threat.members) {
        for (const benchmark of [
          ...member.offenseBenchmarks,
          ...member.defenseBenchmarks,
        ]) {
          collect("damage", benchmark.outcome);
        }
        collect("speed", member.speed);
      }
    }
    for (const evidence of request.matchup.replacementEvidence) {
      for (const benchmark of [
        ...evidence.member.offenseBenchmarks,
        ...evidence.member.defenseBenchmarks,
      ]) {
        collect("damage", benchmark.outcome);
      }
      collect("speed", evidence.member.speed);
    }
  } else if (request.matchup?.mode === "exact") {
    for (const move of request.matchup.opponent.moves) collect("move", move);
    for (const member of request.matchup.members) {
      for (const benchmark of [
        ...member.offenseBenchmarks,
        ...member.defenseBenchmarks,
      ]) {
        collect("damage", benchmark.result);
      }
      collect("speed", member.speed);
    }
  }

  const references = new WeakMap<object, object>();
  const sharedData: Record<string, object> = {};
  for (const { kind, value, occurrences } of records.values()) {
    if (occurrences.length < 2) continue;
    const dataRef = `${kind}${Object.keys(sharedData).length + 1}`;
    const reference = { dataRef };
    const recordLength = JSON.stringify(value).length;
    const referenceLength = JSON.stringify(reference).length;
    const savedCharacters = occurrences.length * (recordLength - referenceLength)
      - recordLength - dataRef.length - 4;
    if (savedCharacters < 48 && !occurrences.some(occurrence => ownerRecords.has(occurrence))) continue;
    sharedData[dataRef] = value;
    for (const occurrence of occurrences) references.set(occurrence, reference);
  }

  if (Object.keys(sharedData).length === 0) {
    return { text: originalText, instructions: ownerInstructions };
  }

  let usedTable = false;
  for (const rows of [
    request.tactics?.defensiveCoverage,
    request.tactics?.unconditionalSpeedOrder,
    request.diagnostics.defensiveMatchups,
  ]) {
    const table = rows && packTable(rows);
    if (table) {
      references.set(rows, table);
      usedTable = true;
    }
  }

  const compactRequest = JSON.parse(JSON.stringify(evidence, (_key, value: unknown) =>
    value !== null && typeof value === "object"
      ? references.get(value) ?? value
      : value,
  )) as Record<string, unknown>;
  // Serialize the table separately so its records remain complete, never references.
  const text = JSON.stringify({ ...owners, sharedData, ...compactRequest });
  const instructions = [sharedDataInstructions, ownerInstructions, usedTable && !inventoryTable && tableInstructions]
    .filter(Boolean).join("\n\n");
  if (!bound.linked && text.length + instructions.length + 64 >= originalText.length) {
    return { text: originalText, instructions: ownerInstructions };
  }
  return { text, instructions };
}
