import type { BattleFormat } from "../battleFormat/battleFormat";
import type { ShowdownDataSnapshot } from "../api/showdownData";
import type {
  CalculatorAnalysisContext,
  SetOptimizationBenchmark,
  SetOptimizationPlan,
  SetOptimizationCandidateProfile,
  SetOptimizationFocus,
  SetOptimizationGeneralEvidence,
  SetOptimizationMoveSource,
  SetOptimizationOutcomeComparison,
  SetOptimizationSpeedBenchmark,
  SetOptimizationSpeedState,
} from "../calculator/setOptimizer";
import type {
  TeamMatchupPersistentSequence,
  TeamMatchupPlan,
  TeamMatchupResponseTier,
} from "../calculator/teamMatchup";
import type { MetaThreatAnalysisPlan } from "../calculator/metaThreatAnalysis";
import type { TeamConceptId } from "../data/teamConcepts";
import type { Locale } from "../i18n/gameTranslations";
import type {
  PokemonCandidateFilterValue,
  PokemonAbility,
  PokemonIndexEntry,
  PokemonMoveFieldEffect,
  PokemonMove,
  PokemonMoveStatChange,
  PokemonMoveTarget,
  PokemonType,
  StatBlock,
  StatKey,
  TeamSlot,
} from "../types";
import type { CopilotMechanicsSnapshot } from "./copilotMechanics";
import type { CopilotResponsibilityId } from "./copilotResponsibilities";
import type { CopilotRecommendationCandidateSnapshot } from "./pokemonRecommendations";
import type { MetaThreatReplacementCandidate } from "./metaThreatRecommendations";
import type {
  DefensiveMatchup,
  PokemonDefensiveProfile,
  TeamDiagnosticAlert,
  TeamDiagnosticsResult,
  TeamRoleId,
} from "./teamDiagnostics";
import type { TeamConceptSummary } from "./teamConcepts";
import type { TeamBuildState } from "./teamBuildState";
import type {
  TeamValidityResult,
  ValidityIssue,
  ValidityStatus,
} from "./teamValidity";

export type CopilotAnalysisScope =
  | "team"
  | "pokemon"
  | "recommendation"
  | "optimization"
  | "matchup";

export type CopilotPriority = "high" | "medium" | "low";

export const copilotQualityWarningCodes = [
  "grounding-incomplete",
  "recommendations-adjusted",
  "content-repaired",
  "service-degraded",
] as const;

export type CopilotQualityWarningCode =
  (typeof copilotQualityWarningCodes)[number];

const copilotQualityWarningCodeSet = new Set<string>(
  copilotQualityWarningCodes,
);

export function isCopilotQualityWarningCode(
  value: unknown,
): value is CopilotQualityWarningCode {
  return (
    typeof value === "string" && copilotQualityWarningCodeSet.has(value)
  );
}

export type CopilotMoveCategory =
  | "physical"
  | "special"
  | "status"
  | "unknown";

export type CopilotMoveSpreadTarget = "all" | "adjacent" | "foes";

export type CopilotMoveSnapshot = Pick<
  PokemonMove,
  "id" | "name" | "type" | "power"
> & {
  displayName: string;
  category: CopilotMoveCategory;
  spreadTarget: CopilotMoveSpreadTarget | null;
};

export type CopilotSetOffensiveProfile = {
  physicalMoveIds: string[];
  specialMoveIds: string[];
  statusMoveIds: string[];
  spreadMoveIds: string[];
};

export type CopilotTeamOffensiveProfile = {
  physicalMoveCount: number;
  specialMoveCount: number;
  spreadMoveCount: number;
  physicalSources: Record<string, string[]>;
  specialSources: Record<string, string[]>;
  spreadSources: Record<string, string[]>;
};

export type CopilotTeamDefensiveProfile = {
  weakTo: Partial<Record<PokemonType, string[]>>;
  resists: Partial<Record<PokemonType, string[]>>;
  immuneTo: Partial<Record<PokemonType, string[]>>;
};

export type CopilotMegaEvolutionSnapshot = {
  pokemonId: string;
  pokemonName: string;
  displayName: string;
  types: PokemonType[];
  typeDisplayNames: string[];
  ability: string | null;
  abilityDisplayName: string | null;
  baseStats: StatBlock | null;
  stats: StatBlock | null;
  defensiveProfile: PokemonDefensiveProfile;
};

export type CopilotMegaOptionSnapshot = {
  slotIndex: number;
  pokemonId: string;
  pokemonName: string;
  displayName: string;
  types: PokemonType[];
  typeDisplayNames: string[];
  ability: string | null;
  abilityDisplayName: string | null;
  baseStats: StatBlock | null;
  stats: StatBlock | null;
};

export type CopilotSetSnapshot = {
  slotIndex: number;
  pokemonId: string;
  pokemonName: string;
  displayName: string;
  isMegaForm: boolean;
  types: PokemonType[];
  typeDisplayNames: string[];
  item: string | null;
  itemDisplayName: string | null;
  ability: string | null;
  abilityDisplayName: string | null;
  nature: string;
  natureDisplayName: string;
  baseStats: StatBlock | null;
  stats: StatBlock | null;
  evs: StatBlock;
  evTotal: number;
  moves: CopilotMoveSnapshot[];
  defensiveProfile: PokemonDefensiveProfile;
  megaEvolution: CopilotMegaEvolutionSnapshot | null;
  offensiveProfile: CopilotSetOffensiveProfile;
  roleIds: TeamRoleId[];
  setterConceptIds: TeamConceptId[];
  aceConceptIds: TeamConceptId[];
  validityStatus: ValidityStatus;
  validityIssues: ValidityIssue[];
};

export type CopilotDiagnosticsSnapshot = {
  filledSlots: number;
  coverageCount: number;
  coverageGaps: PokemonType[];
  defensiveMatchups: DefensiveMatchup[];
  alerts: TeamDiagnosticAlert[];
  roleCounts: Record<TeamRoleId, number>;
  responsibilityCounts: Record<CopilotResponsibilityId, number>;
  moveSources: Record<string, string[]>;
  defensiveProfile: CopilotTeamDefensiveProfile;
  offensiveProfile: CopilotTeamOffensiveProfile;
  concepts: TeamConceptSummary[];
  validity: Pick<
    TeamValidityResult,
    "status" | "errorCount" | "unavailableCount"
  >;
};

export type CopilotAllyTargetOpportunity = {
  sourceSlotIndex: number;
  moveId: string;
  target: PokemonMoveTarget;
  targetSlotIndexes: number[];
};

export type CopilotSharedMoveSequence = {
  moveId: string;
  slotIndexes: number[];
};

export type CopilotAllyStatChangeInteraction = {
  sourceSlotIndex: number;
  targetSlotIndex: number;
  moveId: string;
  abilityId: string;
  state: "current" | "mega";
  mode: "reverse" | "double";
  targetStatChanges: PokemonMoveStatChange[];
};

export type CopilotFieldSetter = {
  sourceSlotIndex: number;
  moveId: string;
  fieldEffect: PokemonMoveFieldEffect;
};

export type CopilotUnconditionalSpeedOrder = {
  fasterSlotIndex: number;
  slowerSlotIndex: number;
};

export type CopilotDefensiveCoverage = {
  protectedSlotIndex: number;
  defenderSlotIndex: number;
  type: PokemonType;
  relation: "resists" | "immune";
};

/** Deterministic team relationships. These are candidates, never inferred strategy. */
export type CopilotTeamTacticsSnapshot = {
  allyTargetOpportunities: CopilotAllyTargetOpportunity[];
  allyStatChangeInteractions: CopilotAllyStatChangeInteraction[];
  sharedMoveSequences: CopilotSharedMoveSequence[];
  fieldSetters: CopilotFieldSetter[];
  unconditionalSpeedOrder: CopilotUnconditionalSpeedOrder[];
  defensiveCoverage: CopilotDefensiveCoverage[];
};

export type CopilotCandidateFilterSnapshot = {
  slotIndex: number;
  types: PokemonType[];
  ability: PokemonCandidateFilterValue | null;
  moves: PokemonCandidateFilterValue[];
};

export type CopilotTypeLabelSnapshot = {
  id: PokemonType;
  displayName: string;
};

export type CopilotSetOptimizationCandidateSnapshot = {
  id: string;
  slotIndex: number;
  focuses: SetOptimizationFocus[];
  profiles: SetOptimizationCandidateProfile[];
  maxedStats: StatKey[];
  natureId: string;
  natureDisplayName: string;
  evs: StatBlock;
  evTotal: number;
  finalStats: StatBlock;
  itemId: string | null;
  itemDisplayName: string | null;
  itemChanged: boolean;
  moveIds: string[];
  moveChanges: Array<{
    slotIndex: number;
    currentMoveId: string;
    currentMoveDisplayName: string;
    optimizedMoveId: string;
    optimizedMoveDisplayName: string;
    sameTypeAndCategory: boolean;
  }>;
  changedStatPoints: number;
  statPointChanges: StatBlock;
  offenseBenchmarks: Array<{
    moveId: string;
    moveDisplayName: string;
    currentMoveId: string;
    currentMoveDisplayName: string;
    moveCategory: "Physical" | "Special";
    source: SetOptimizationMoveSource;
    relevantStat: StatKey;
    optimizedVsCurrent: SetOptimizationOutcomeComparison;
    current: SetOptimizationBenchmark;
    optimized: SetOptimizationBenchmark;
  }>;
  defenseBenchmarks: Array<{
    moveId: string;
    moveDisplayName: string;
    currentMoveId: string;
    currentMoveDisplayName: string;
    moveCategory: "Physical" | "Special";
    source: SetOptimizationMoveSource;
    relevantStat: StatKey;
    optimizedVsCurrent: SetOptimizationOutcomeComparison;
    current: SetOptimizationBenchmark;
    optimized: SetOptimizationBenchmark;
  }>;
  speedBenchmark?: SetOptimizationSpeedBenchmark;
  generalEvidence?: SetOptimizationGeneralEvidence;
};

export type CopilotOptimizationMoveMechanicSnapshot = {
  id: string;
  displayName: string;
  type: PokemonType;
  category: CopilotMoveCategory;
  power: number | null;
  effect?: string;
  tags?: string[];
};

export type CopilotOptimizationItemMechanicSnapshot = {
  id: string;
  displayName: string;
  effect?: string;
};

export type CopilotSetOptimizationSnapshot = {
  mode: "general" | "matchup";
  slotIndex: number;
  configuredDirection: CalculatorAnalysisContext["direction"];
  playerPokemonId: string;
  playerDisplayName: string;
  opponentPokemonId: string | null;
  opponentDisplayName: string | null;
  field: CalculatorAnalysisContext["field"] | null;
  currentBuild: {
    natureId: string;
    natureDisplayName: string;
    evs: StatBlock;
    finalStats: StatBlock;
    itemId: string | null;
    itemDisplayName: string | null;
    moveIds: string[];
  };
  moveMechanics: CopilotOptimizationMoveMechanicSnapshot[];
  itemMechanics: CopilotOptimizationItemMechanicSnapshot[];
  candidates: CopilotSetOptimizationCandidateSnapshot[];
};

export type CopilotMatchupMoveBenchmarkSnapshot = {
  moveId: string;
  moveDisplayName: string;
  moveCategory: "Physical" | "Special";
  source: SetOptimizationMoveSource;
  requiresRecharge: boolean;
  possibleActionTurns: number | null;
  guaranteedActionTurns: number | null;
  result: SetOptimizationBenchmark;
  persistentSequence?: TeamMatchupPersistentSequence;
};

export type CopilotMatchupMemberSnapshot = {
  slotIndex: number;
  pokemonId: string;
  displayName: string;
  state: "current" | "mega";
  roleIds: TeamRoleId[];
  responseTier: TeamMatchupResponseTier;
  offenseBenchmarks: CopilotMatchupMoveBenchmarkSnapshot[];
  defenseBenchmarks: CopilotMatchupMoveBenchmarkSnapshot[];
  speed: SetOptimizationSpeedState;
};

export type CopilotMatchupOpponentSnapshot = {
  pokemonId: string;
  displayName: string;
  types: PokemonType[];
  typeDisplayNames: string[];
  itemId: string | null;
  itemDisplayName: string | null;
  itemEffect: string | null;
  abilityId: string | null;
  abilityDisplayName: string | null;
  abilityEffect: string | null;
  natureId: string;
  natureDisplayName: string;
  evs: StatBlock;
  finalStats: StatBlock;
  selectedMoveIds: string[];
  moves: CopilotOptimizationMoveMechanicSnapshot[];
};

export type CopilotExactMatchupSnapshot = {
  mode: "exact";
  opponent: CopilotMatchupOpponentSnapshot;
  field: CalculatorAnalysisContext["field"];
  teamBaseline: "full-hp-neutral-stages";
  members: CopilotMatchupMemberSnapshot[];
};

export type CopilotMetaThreatSnapshot = {
  usageRank: number;
  opponent: Omit<CopilotMatchupOpponentSnapshot, "selectedMoveIds">;
  field: Pick<
    CalculatorAnalysisContext["field"],
    "weather" | "terrain" | "room" | "gameType"
  >;
  testedMemberCount: number;
  answerCount: number;
  checkCount: number;
  fastPressureCount: number;
  oneHitThreatCount: number;
  hardToBreakCount: number;
  members: CopilotMetaMatchupMemberSnapshot[];
};

export type CopilotMetaMatchupOutcomeSnapshot = Pick<
  SetOptimizationBenchmark,
  "minPercent" | "maxPercent" | "possibleKoHits" | "guaranteedKoHits"
>;

export type CopilotMetaMatchupMoveBenchmarkSnapshot = Omit<
  CopilotMatchupMoveBenchmarkSnapshot,
  "result"
> & {
  outcome: CopilotMetaMatchupOutcomeSnapshot;
};

export type CopilotMetaMatchupMemberSnapshot = Omit<
  CopilotMatchupMemberSnapshot,
  "roleIds" | "offenseBenchmarks" | "defenseBenchmarks"
> & {
  offenseBenchmarks: CopilotMetaMatchupMoveBenchmarkSnapshot[];
  defenseBenchmarks: CopilotMetaMatchupMoveBenchmarkSnapshot[];
};

export type CopilotMetaMatchupSnapshot = {
  mode: "meta";
  sourceMonth: string;
  cutoff: number;
  evaluatedThreatCount: number;
  teamBaseline: "full-hp-neutral-stages";
  threats: CopilotMetaThreatSnapshot[];
  replacementEvidence: CopilotMetaReplacementEvidenceSnapshot[];
};

export type CopilotMetaReplacementEvidenceSnapshot = {
  candidatePokemonId: string;
  targetSlotIndex: number;
  threatPokemonId: string;
  member: CopilotMetaMatchupMemberSnapshot;
};

export type CopilotMatchupSnapshot =
  | CopilotExactMatchupSnapshot
  | CopilotMetaMatchupSnapshot;

export type CopilotAnalysisRequest = {
  version: 34 | 35;
  locale: Locale;
  scope: CopilotAnalysisScope;
  battleFormat: BattleFormat;
  teamName: string;
  selectedSlot: number;
  typeLabels: CopilotTypeLabelSnapshot[];
  sets: CopilotSetSnapshot[];
  megaOptions: CopilotMegaOptionSnapshot[];
  candidateFilters: CopilotCandidateFilterSnapshot[];
  recommendationCandidates: CopilotRecommendationCandidateSnapshot[];
  optimization?: CopilotSetOptimizationSnapshot | null;
  matchup?: CopilotMatchupSnapshot | null;
  mechanics: CopilotMechanicsSnapshot;
  tactics?: CopilotTeamTacticsSnapshot;
  diagnostics: CopilotDiagnosticsSnapshot;
};

export type CopilotRecommendation = {
  id: string;
  title: string;
  reason: string;
  priority: CopilotPriority;
};

export type CopilotAnalysisResponse = {
  version: 2;
  source: "local" | "hosted" | "chatgpt";
  scope: CopilotAnalysisScope;
  title: string;
  paragraphs: string[];
  recommendations: CopilotRecommendation[];
  qualityWarnings?: CopilotQualityWarningCode[];
  recommendationCandidates?: CopilotRecommendationCandidateSnapshot[];
  optimizationCandidates?: CopilotSetOptimizationCandidateSnapshot[];
};

export type CopilotExecutionStats = {
  durationMs: number;
  totalTokens: number;
  estimatedCostUsd?: number;
};

export type CopilotExecutionInfo = Required<CopilotExecutionStats>;

export function normalizeCopilotExecutionStats(value: unknown): CopilotExecutionStats | null {
  if (!value || typeof value !== "object") return null;
  const { durationMs, totalTokens } = value as Record<string, unknown>;
  if (
    typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0 ||
    typeof totalTokens !== "number" || !Number.isSafeInteger(totalTokens) || totalTokens <= 0
  ) return null;
  return { durationMs, totalTokens };
}

export function normalizeCopilotExecutionInfo(value: unknown): CopilotExecutionInfo | null {
  const stats = normalizeCopilotExecutionStats(value);
  if (!stats) return null;
  const { estimatedCostUsd } = value as Record<string, unknown>;
  return typeof estimatedCostUsd === "number" && Number.isFinite(estimatedCostUsd) && estimatedCostUsd >= 0
    ? { ...stats, estimatedCostUsd }
    : null;
}

export type CreateCopilotRequestInput = {
  scope: CopilotAnalysisScope;
  locale?: Locale;
  battleFormat?: BattleFormat;
  teamName: string;
  team: TeamSlot[];
  pokemonIndex?: PokemonIndexEntry[];
  abilityIndex?: PokemonAbility[];
  showdownData?: ShowdownDataSnapshot | null;
  selectedSlot: number;
  buildState: TeamBuildState;
  diagnostics: TeamDiagnosticsResult;
  validity: TeamValidityResult;
  recommendationCandidates?: CopilotRecommendationCandidateSnapshot[];
  calculatorContext?: CalculatorAnalysisContext | null;
  // Undefined keeps the synchronous path for evaluation scripts; null skips search.
  optimizationPlan?: SetOptimizationPlan | null;
  matchupPlan?: TeamMatchupPlan | null;
  threatPlan?: MetaThreatAnalysisPlan | null;
  threatReplacementCandidates?: MetaThreatReplacementCandidate[];
};
