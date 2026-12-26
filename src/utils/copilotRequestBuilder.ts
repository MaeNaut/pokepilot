import type { ShowdownDataSnapshot } from "../api/showdownData";
import { formatIdLabel, normalizeShowdownId } from "../api/showdownIds";
import { getAutomaticFieldReference } from "../calculator/automaticEnvironment";
import { calculateChampionsStats, defaultEvs, getNatureById, statKeys, } from "../data/natures";
import { translateGameName, translatePokemonName, type Locale, } from "../i18n/gameTranslations";
import { type PokemonIndexEntry, type PokemonItem, type PokemonMove, type PokemonType, type TeamSlot } from "../types";
import type { CopilotAnalysisRequest, CopilotMegaEvolutionSnapshot, CopilotMegaOptionSnapshot, CopilotMoveSnapshot, CopilotMoveSpreadTarget, CopilotSetOffensiveProfile, CopilotSetSnapshot, CopilotTeamDefensiveProfile, CopilotTeamOffensiveProfile, CreateCopilotRequestInput } from "./copilotContracts";
import { compactCopilotMechanicEffect, createCopilotMechanicsSnapshot, type CopilotMechanicsSetInput } from "./copilotMechanics";
import { createCopilotTypeLabels, localizeType } from "./copilotRequestLabels";
import { createCopilotExactMatchupSnapshot, createCopilotMetaMatchupSnapshot, filterPersistentMatchupOptimization } from "./copilotRequestMatchupSnapshots";
import { createCopilotOptimizationSnapshot, normalizeMoveCategory } from "./copilotRequestOptimizationSnapshot";
import { createCopilotResponsibilityCounts, inferCopilotResponsibilities, type CopilotResponsibilityId, } from "./copilotResponsibilities";
import { createCopilotTeamTactics } from "./copilotTeamTactics";
import { selectRecommendationUsageOptions } from "./copilotRecommendationUsageSelection";
import { getMegaEvolutionIndexEntry } from "./megaEvolution";
import { hasPokemonCandidateFilters } from "./pokemonCandidateFilters";
import { getPokemonNameFallback, } from "./pokemonDisplay";
import type { CopilotRecommendationCandidateSnapshot } from "./pokemonRecommendations";
import { createPokemonDefensiveProfile, type TeamDiagnosticsResult, type TeamRoleId, } from "./teamDiagnostics";

function localizeRecommendationCandidates(
  locale: Locale,
  candidates: CopilotRecommendationCandidateSnapshot[],
  pokemonIndex: PokemonIndexEntry[],
  showdownData: ShowdownDataSnapshot | null | undefined,
  sets: CopilotSetSnapshot[],
  abilityIndex: NonNullable<CreateCopilotRequestInput["abilityIndex"]>,
) {
  const findForm = (id: string) =>
    pokemonIndex.find((pokemon) => normalizeShowdownId(pokemon.name) === normalizeShowdownId(id));
  const formAbilities = (candidate: CopilotRecommendationCandidateSnapshot) => {
    // Search includes other Mega branches; the model gets only this form and the held-stone projection.
    const abilities = findForm(candidate.pokemonId)?.abilities;
    if (!abilities?.length) return candidate.abilities;
    const ids = abilities.map(normalizeShowdownId);
    return candidate.abilities.filter((ability) => ids.includes(normalizeShowdownId(ability.id)));
  };
  const pokemonName = (id: string, fallback: string) => {
    const entry = findForm(id);
    return translatePokemonName(locale, {
      id,
      fallback: entry ? getPokemonNameFallback(entry, true) :
        showdownData?.speciesById[normalizeShowdownId(id)]?.name ??
        (/[\uac00-\ud7a3]/u.test(fallback) ? formatIdLabel(id) : fallback),
      speciesId: entry?.speciesKey,
      formKind: entry?.formKind,
      formLabel: entry?.formLabel,
      includeForm: true,
    });
  };
  return candidates.map((candidate) => ({
    ...candidate,
    displayName: pokemonName(candidate.pokemonId, candidate.displayName),
    typeDisplayNames: candidate.types.map((type) => localizeType(locale, type)),
    abilities: formAbilities(candidate).map((ability) => ({
      ...ability,
      displayName: translateGameName(locale, "abilities", ability.id,
        abilityIndex.find((entry) => normalizeShowdownId(entry.id) === normalizeShowdownId(ability.id))?.name ??
          (/[\uac00-\ud7a3]/u.test(ability.displayName) ? formatIdLabel(ability.id) : ability.displayName)),
    })),
    megaEvolution: createRecommendationMegaEvolution(candidate, pokemonIndex, abilityIndex, locale),
    target: {
      ...candidate.target,
      currentDisplayName: candidate.target.currentPokemonId
        ? sets.find((set) => set.slotIndex === candidate.target.slotIndex)?.displayName ??
          pokemonName(candidate.target.currentPokemonId, candidate.target.currentDisplayName ?? candidate.target.currentPokemonId)
        : null,
    },
    commonSet: candidate.commonSet
      ? {
          ...candidate.commonSet,
          moves: candidate.commonSet.moves.map((move) => ({
            ...move,
            effect: compactCopilotMechanicEffect(
              showdownData?.movesById[normalizeShowdownId(move.id)]?.detailedDescription ?? move.effect,
            ),
            displayName: translateGameName(
              locale,
              "moves",
              move.id,
              showdownData?.movesById[normalizeShowdownId(move.id)]?.name ??
                (/[\uac00-\ud7a3]/u.test(move.displayName) ? formatIdLabel(move.id) : move.displayName),
            ),
          })),
        }
      : null,
    ...(candidate.usageOptions ? { usageOptions: {
      ...candidate.usageOptions,
      alternativeMoves: candidate.usageOptions.alternativeMoves.map((move) => ({
        ...move,
        displayName: translateGameName(locale, "moves", move.id, move.displayName),
      })),
      items: candidate.usageOptions.items.map((item) => ({
        ...item,
        displayName: translateGameName(locale, "items", item.id, item.displayName),
      })),
      natures: candidate.usageOptions.natures.map((nature) => ({
        ...nature,
        displayName: translateGameName(locale, "natures", nature.id, nature.displayName),
      })),
    } } : {}),
  }));
}

function createRecommendationMegaEvolution(
  candidate: CopilotRecommendationCandidateSnapshot,
  pokemonIndex: PokemonIndexEntry[],
  abilityIndex: NonNullable<CreateCopilotRequestInput["abilityIndex"]>,
  locale: Locale,
): CopilotRecommendationCandidateSnapshot["megaEvolution"] {
  const item = candidate.commonSet?.item;
  const entry = item ? getMegaEvolutionIndexEntry(candidate.pokemonId, { id: item, name: item }, pokemonIndex) : null;
  if (!entry) return null;
  const abilityId = entry.abilities[0];
  const ability = abilityIndex.find((value) => normalizeShowdownId(value.id) === normalizeShowdownId(abilityId ?? ""));
  const effect = compactCopilotMechanicEffect(ability?.effect);
  return {
    pokemonId: entry.name,
    displayName: translatePokemonName(locale, {
      id: entry.name, fallback: entry.displayName, speciesId: entry.speciesKey,
      formKind: entry.formKind, formLabel: entry.formLabel,
    }),
    types: [...entry.types],
    typeDisplayNames: entry.types.map((type) => localizeType(locale, type)),
    ability: abilityId ? {
      id: normalizeShowdownId(abilityId),
      displayName: translateGameName(locale, "abilities", abilityId, ability?.name ?? abilityId),
      ...(effect ? { effect } : {}),
    } : null,
    baseStats: entry.baseStats ? { ...entry.baseStats } : null,
  };
}

function getSelectedMoves(
  memberMoves: PokemonMove[] | undefined,
  configuredMoveIds: string[] | undefined,
  locale: Locale,
  showdownData: ShowdownDataSnapshot | null | undefined,
) {
  const moveLookup = new Map<string, PokemonMove>();

  for (const move of memberMoves ?? []) {
    moveLookup.set(normalizeShowdownId(move.id), move);
    moveLookup.set(normalizeShowdownId(move.name), move);
  }

  const moveIds = configuredMoveIds?.length
    ? configuredMoveIds
    : (memberMoves ?? []).slice(0, 4).map((move) => move.id);

  const selectedMoves = moveIds.flatMap((moveId) => {
    if (!moveId) {
      return [];
    }

    const memberMove = moveLookup.get(normalizeShowdownId(moveId));
    const canonicalMove = showdownData?.movesById[normalizeShowdownId(moveId)];
    // Saved teams can retain an older move snapshot. Canonical Showdown fields
    // deliberately override stale mechanics while unknown custom moves remain intact.
    const move = canonicalMove
      ? { ...memberMove, ...canonicalMove }
      : memberMove;

    const snapshot = move
      ? {
            id: move.id,
            name: move.name,
            displayName: translateGameName(
              locale,
              "moves",
              move.id,
              move.name,
            ),
            type: move.type,
            category: normalizeMoveCategory(move.category),
            power: move.power,
            spreadTarget: getMoveSpreadTarget(move),
          }
      : {
            id: moveId,
            name: formatIdLabel(moveId),
            displayName: translateGameName(
              locale,
              "moves",
              moveId,
              formatIdLabel(moveId),
            ),
            type: "normal" as const,
            category: "unknown" as const,
            power: null,
            spreadTarget: null,
          };

    return [{ snapshot, source: move }];
  });

  return {
    snapshots: selectedMoves.map(({ snapshot }) => snapshot),
    mechanics: selectedMoves.map(({ snapshot, source }) => ({
      id: snapshot.id,
      displayName: snapshot.displayName,
      description: source?.detailedDescription ?? source?.description,
      tags: source?.tags,
      target: source?.target,
      priority: source?.priority,
      targetStatChanges: source?.targetStatChanges,
      fieldEffects: source?.fieldEffects,
    })),
  };
}

function getMoveSpreadTarget(
  move: Pick<PokemonMove, "tags">,
): CopilotMoveSpreadTarget | null {
  if (move.tags?.includes("Spread: All")) {
    return "all";
  }

  if (move.tags?.includes("Spread: Adjacent")) {
    return "adjacent";
  }

  if (move.tags?.includes("Spread: Foes")) {
    return "foes";
  }

  return null;
}

function createSetOffensiveProfile(
  moves: CopilotMoveSnapshot[],
): CopilotSetOffensiveProfile {
  return {
    physicalMoveIds: moves
      .filter((move) => move.category === "physical")
      .map((move) => move.id),
    specialMoveIds: moves
      .filter((move) => move.category === "special")
      .map((move) => move.id),
    statusMoveIds: moves
      .filter((move) => move.category === "status")
      .map((move) => move.id),
    spreadMoveIds: moves
      .filter((move) => move.spreadTarget)
      .map((move) => move.id),
  };
}

function createTeamOffensiveProfile(
  sets: CopilotSetSnapshot[],
): CopilotTeamOffensiveProfile {
  const physicalSources = Object.fromEntries(
    sets.flatMap((set) =>
      set.moves.some((move) => move.category === "physical")
        ? [[
            set.displayName,
            set.moves
              .filter((move) => move.category === "physical")
              .map((move) => move.displayName),
          ]]
        : [],
    ),
  );
  const specialSources = Object.fromEntries(
    sets.flatMap((set) =>
      set.moves.some((move) => move.category === "special")
        ? [[
            set.displayName,
            set.moves
              .filter((move) => move.category === "special")
              .map((move) => move.displayName),
          ]]
        : [],
    ),
  );
  const spreadSources = Object.fromEntries(
    sets.flatMap((set) =>
      set.moves.some((move) => move.spreadTarget)
        ? [[
            set.displayName,
            set.moves
              .filter((move) => move.spreadTarget)
              .map((move) => move.displayName),
          ]]
        : [],
    ),
  );

  return {
    physicalMoveCount: Object.values(physicalSources).flat().length,
    specialMoveCount: Object.values(specialSources).flat().length,
    spreadMoveCount: Object.values(spreadSources).flat().length,
    physicalSources,
    specialSources,
    spreadSources,
  };
}

function createTeamMoveSources(sets: CopilotSetSnapshot[]) {
  return Object.fromEntries(
    sets.map((set) => [
      set.displayName,
      set.moves.map((move) => move.displayName),
    ]),
  );
}

function appendDefensiveProfileEntry(
  profile: Partial<Record<PokemonType, string[]>>,
  type: PokemonType,
  pokemonId: string,
) {
  profile[type] = [...(profile[type] ?? []), pokemonId];
}

function createTeamDefensiveProfile(
  sets: CopilotSetSnapshot[],
): CopilotTeamDefensiveProfile {
  const profile: CopilotTeamDefensiveProfile = {
    weakTo: {},
    resists: {},
    immuneTo: {},
  };

  for (const set of sets) {
    for (const weakness of set.defensiveProfile.weaknesses) {
      appendDefensiveProfileEntry(profile.weakTo, weakness.type, set.displayName);
    }

    for (const resistance of set.defensiveProfile.resistances) {
      appendDefensiveProfileEntry(profile.resists, resistance.type, set.displayName);
    }

    for (const immunity of set.defensiveProfile.immunities) {
      appendDefensiveProfileEntry(profile.immuneTo, immunity.type, set.displayName);
    }
  }

  return profile;
}

function createRoleCounts(diagnostics: TeamDiagnosticsResult) {
  return diagnostics.roles.reduce(
    (counts, role) => ({
      ...counts,
      [role.id]: role.slotIndexes.length,
    }),
    {
      "physical-attacker": 0,
      "special-attacker": 0,
      "physical-wall": 0,
      "special-wall": 0,
      supporter: 0,
      setter: 0,
    } satisfies Record<TeamRoleId, number>,
  );
}

function createMegaEvolutionSnapshot(
  member: NonNullable<TeamSlot>,
  item: PokemonItem | null | undefined,
  pokemonIndex: PokemonIndexEntry[],
  locale: Locale,
  evs: typeof defaultEvs,
  natureId: string,
): CopilotMegaEvolutionSnapshot | null {
  const megaEntry = getMegaEvolutionIndexEntry(member.id, item, pokemonIndex);

  if (!megaEntry) {
    return null;
  }

  const ability = megaEntry.abilities[0] ?? null;

  return {
    pokemonId: megaEntry.name,
    pokemonName: megaEntry.displayName,
    displayName: translatePokemonName(locale, {
      id: megaEntry.name,
      fallback: megaEntry.displayName,
      speciesId: megaEntry.speciesKey,
      formLabel: megaEntry.formLabel,
      formKind: megaEntry.formKind,
    }),
    types: [...megaEntry.types],
    typeDisplayNames: megaEntry.types.map((type) => localizeType(locale, type)),
    ability,
    abilityDisplayName: ability
      ? translateGameName(locale, "abilities", ability, ability)
      : null,
    baseStats: megaEntry.baseStats ? { ...megaEntry.baseStats } : null,
    stats: megaEntry.baseStats
      ? calculateChampionsStats(
          megaEntry.baseStats,
          evs,
          getNatureById(natureId),
        )
      : null,
    defensiveProfile: createPokemonDefensiveProfile(
      { types: megaEntry.types },
      ability ?? "",
    ),
  };
}

function createMegaOptions(
  sets: CopilotSetSnapshot[],
): CopilotMegaOptionSnapshot[] {
  return sets.flatMap((set) => {
    if (set.megaEvolution) {
      return [
        {
          slotIndex: set.slotIndex,
          pokemonId: set.megaEvolution.pokemonId,
          pokemonName: set.megaEvolution.pokemonName,
          displayName: set.megaEvolution.displayName,
          types: [...set.megaEvolution.types],
          typeDisplayNames: [...set.megaEvolution.typeDisplayNames],
          ability: set.megaEvolution.ability,
          abilityDisplayName: set.megaEvolution.abilityDisplayName,
          baseStats: set.megaEvolution.baseStats
            ? { ...set.megaEvolution.baseStats }
            : null,
          stats: set.megaEvolution.stats
            ? { ...set.megaEvolution.stats }
            : null,
        },
      ];
    }

    if (!set.isMegaForm) {
      return [];
    }

    return [
      {
        slotIndex: set.slotIndex,
        pokemonId: set.pokemonId,
        pokemonName: set.pokemonName,
        displayName: set.displayName,
        types: [...set.types],
        typeDisplayNames: [...set.typeDisplayNames],
        ability: set.ability,
        abilityDisplayName: set.abilityDisplayName,
        baseStats: set.baseStats ? { ...set.baseStats } : null,
        stats: set.stats ? { ...set.stats } : null,
      },
    ];
  });
}

export function createCopilotAnalysisRequest({
  scope,
  locale = "en",
  battleFormat = "doubles",
  teamName,
  team,
  pokemonIndex = [],
  abilityIndex = [],
  showdownData,
  selectedSlot,
  buildState,
  diagnostics,
  validity,
  recommendationCandidates = [],
  calculatorContext,
  optimizationPlan,
  matchupPlan,
  threatPlan,
  threatReplacementCandidates = [],
}: CreateCopilotRequestInput): CopilotAnalysisRequest {
  const mechanicsSets: CopilotMechanicsSetInput[] = [];
  const responsibilityGroups: CopilotResponsibilityId[][] = [];
  const abilityById = new Map(
    abilityIndex.map((ability) => [normalizeShowdownId(ability.id), ability]),
  );
  const abilityEffect = (ability: string) => {
    const id = normalizeShowdownId(ability);
    const effect = abilityById.get(id)?.effect;
    // Field setters need canonical rules too, without inventing a selected move.
    const field = getAutomaticFieldReference(id);
    if (!field) return effect;
    const move = showdownData?.movesById[field.moveId];
    // The move's failure condition is not an activation condition of the ability.
    const rules = (move?.detailedDescription ?? move?.description)
      ?.replace(/ Fails if the current (?:weather|terrain) is [^.]+\.$/, "");
    return rules ? [effect, `${field.kind} rules: ${rules}`].filter(Boolean).join(" ") : effect;
  };
  const sets = team.flatMap((member, slotIndex) => {
    if (!member) {
      return [];
    }

    const evs = buildState.evsBySlot[slotIndex] ?? defaultEvs;
    const slotValidity = validity.slotResults[slotIndex];
    const pokemonEntry = pokemonIndex.find((entry) => entry.name === member.id);
    const includeForm = true;
    const pokemonName = pokemonEntry
      ? getPokemonNameFallback(pokemonEntry, includeForm)
      : member.name;
    const displayName = translatePokemonName(locale, {
      id: pokemonEntry?.name ?? member.id,
      fallback: pokemonName,
      speciesId: pokemonEntry?.speciesKey,
      formLabel: pokemonEntry?.formLabel,
      formKind: pokemonEntry?.formKind,
      includeForm,
    });
    const ability =
      buildState.abilityBySlot[slotIndex] ?? member.abilities?.[0] ?? null;
    const item = buildState.itemBySlot[slotIndex];
    const natureId = buildState.natureBySlot[slotIndex] ?? "hardy";
    const selectedNature = getNatureById(natureId);
    const nature = selectedNature.label;
    const baseStats = member.baseStats ? { ...member.baseStats } : null;
    const stats = member.baseStats
      ? calculateChampionsStats(member.baseStats, evs, selectedNature)
      : null;
    const selectedMoves = getSelectedMoves(
      member.moves,
      buildState.moveIdsBySlot[slotIndex],
      locale,
      showdownData,
    );
    const moves = selectedMoves.snapshots;
    const itemDisplayName = item
      ? translateGameName(
          locale,
          "items",
          item.showdownId ?? item.id,
          item.name,
        )
      : null;
    const abilityDisplayName = ability
      ? translateGameName(locale, "abilities", ability, ability)
      : null;
    const megaEvolution = createMegaEvolutionSnapshot(
      member,
      item,
      pokemonIndex,
      locale,
      evs,
      natureId,
    );

    const mechanicsSet: CopilotMechanicsSetInput = {
      abilities: [
        ...(ability && abilityDisplayName
          ? [
              {
                id: ability,
                displayName: abilityDisplayName,
                effect: abilityEffect(ability),
              },
            ]
          : []),
        ...(megaEvolution?.ability && megaEvolution.abilityDisplayName
          ? [
              {
                id: megaEvolution.ability,
                displayName: megaEvolution.abilityDisplayName,
                effect: abilityEffect(megaEvolution.ability),
              },
            ]
          : []),
      ],
      itemId: item?.showdownId ?? item?.id ?? null,
      itemDisplayName,
      itemEffect: item?.effect,
      moves: selectedMoves.mechanics,
    };
    mechanicsSets.push(mechanicsSet);
    responsibilityGroups.push(
      inferCopilotResponsibilities({
        abilities: mechanicsSet.abilities,
        moves: mechanicsSet.moves.map((move) => ({
          id: move.id,
          effect: move.description,
          tags: move.tags,
        })),
      }),
    );

    return [
      {
        slotIndex,
        pokemonId: member.id,
        pokemonName,
        displayName,
        isMegaForm: pokemonEntry?.formKind === "mega",
        types: member.types,
        typeDisplayNames: member.types.map((type) => localizeType(locale, type)),
        item: item?.name ?? null,
        itemDisplayName,
        ability,
        abilityDisplayName,
        nature,
        natureDisplayName: translateGameName(
          locale,
          "natures",
          natureId,
          nature,
        ),
        baseStats,
        stats,
        evs,
        evTotal: statKeys.reduce((total, stat) => total + evs[stat], 0),
        moves,
        defensiveProfile: createPokemonDefensiveProfile(member, ability ?? ""),
        megaEvolution,
        offensiveProfile: createSetOffensiveProfile(moves),
        roleIds: diagnostics.roles
          .filter((role) => role.slotIndexes.includes(slotIndex))
          .map((role) => role.id),
        setterConceptIds: diagnostics.concepts
          .filter((concept) => concept.setterSlots.includes(slotIndex))
          .map((concept) => concept.id),
        aceConceptIds: diagnostics.concepts
          .filter((concept) => concept.aceSlots.includes(slotIndex))
          .map((concept) => concept.id),
        validityStatus: slotValidity?.status ?? "unavailable",
        validityIssues:
          slotValidity?.issues.map((issue) => {
            const { slotIndex: issueSlotIndex, values, ...required } = issue;
            return {
              ...required,
              ...(values === undefined ? {} : { values: { ...values } }),
              ...(issueSlotIndex === undefined
                ? {}
                : { slotIndex: issueSlotIndex }),
            };
          }) ?? [],
      },
    ];
  });
  const candidateFilters = Object.entries(buildState.candidateFiltersBySlot).flatMap(
    ([slotIndexValue, filters]) => {
      const slotIndex = Number(slotIndexValue);

      if (team[slotIndex] || !hasPokemonCandidateFilters(filters)) {
        return [];
      }

      return [
        {
          slotIndex,
          types: [...filters.types],
          ability: filters.ability ? { ...filters.ability } : null,
          moves: filters.moves.map((move) => ({ ...move })),
        },
      ];
    },
  );

  const matchup = scope === "matchup"
    ? createCopilotMetaMatchupSnapshot(
        threatPlan,
        threatReplacementCandidates,
        locale,
        pokemonIndex,
        sets,
        abilityById,
      ) ?? createCopilotExactMatchupSnapshot(
          calculatorContext,
          matchupPlan,
          locale,
          pokemonIndex,
          sets,
          abilityById,
        )
    : null;
  const metaOptimizationContext =
    scope === "matchup" && threatPlan?.status === "ready"
      ? threatPlan.optimizationContext
      : null;
  const preparedOptimizationPlan =
    scope === "matchup" && threatPlan?.status === "ready"
      ? threatPlan.optimizationPlan
      : optimizationPlan;
  const preparedOptimizationContext = metaOptimizationContext ?? calculatorContext;
  const optimizationSlot = preparedOptimizationPlan?.slotIndex ?? selectedSlot;
  const unfilteredOptimization =
    scope === "optimization" || scope === "matchup"
      ? createCopilotOptimizationSnapshot(
          preparedOptimizationPlan?.mode !== "general" &&
            preparedOptimizationContext?.selectedSlot === optimizationSlot
            ? preparedOptimizationContext
            : null,
          locale,
          pokemonIndex,
          preparedOptimizationPlan,
          {
            member: team[optimizationSlot],
            item: buildState.itemBySlot[optimizationSlot] ?? null,
            natureId: buildState.natureBySlot[optimizationSlot] ?? "hardy",
            evs: buildState.evsBySlot[optimizationSlot] ?? defaultEvs,
            moveIds: [
              ...(sets.find((set) => set.slotIndex === optimizationSlot)?.moves.map(
                (move) => move.id,
              ) ?? []),
              "",
              "",
              "",
              "",
            ].slice(0, 4),
          },
        )
      : null;
  const optimization = scope === "matchup"
    ? filterPersistentMatchupOptimization(unfilteredOptimization, matchup)
    : unfilteredOptimization;
  const mechanics = createCopilotMechanicsSnapshot(mechanicsSets);
  const tactics = createCopilotTeamTactics(sets, mechanics, battleFormat);

  const localizedCandidates = scope === "recommendation" || scope === "matchup"
    ? localizeRecommendationCandidates(
        locale,
        scope === "matchup" ? threatReplacementCandidates.map(({ candidate }) => candidate) : recommendationCandidates,
        pokemonIndex, showdownData, sets, abilityIndex,
      )
    : [];

  return {
    version: 35,
    locale,
    scope,
    battleFormat,
    teamName: teamName.trim() || "Untitled Team",
    selectedSlot,
    typeLabels: createCopilotTypeLabels(locale),
    sets,
    megaOptions: createMegaOptions(sets),
    candidateFilters,
    recommendationCandidates: scope === "recommendation"
      ? selectRecommendationUsageOptions(localizedCandidates, { sets, mechanics, battleFormat })
      : localizedCandidates,
    optimization,
    matchup,
    mechanics,
    tactics,
    diagnostics: {
      filledSlots: diagnostics.filledSlots,
      coverageCount: diagnostics.coveredDefendingTypes.length,
      coverageGaps: diagnostics.uncoveredDefendingTypes,
      defensiveMatchups: diagnostics.defensiveMatchups,
      alerts: diagnostics.alerts,
      roleCounts: createRoleCounts(diagnostics),
      responsibilityCounts:
        createCopilotResponsibilityCounts(responsibilityGroups),
      moveSources: createTeamMoveSources(sets),
      defensiveProfile: createTeamDefensiveProfile(sets),
      offensiveProfile: createTeamOffensiveProfile(sets),
      concepts: diagnostics.concepts,
      validity: {
        status: validity.status,
        errorCount: validity.errorCount,
        unavailableCount: validity.unavailableCount,
      },
    },
  };
}
