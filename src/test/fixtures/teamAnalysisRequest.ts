import {
  createCopilotTypeLabels,
  type CopilotAnalysisRequest,
} from "../../utils/copilotAnalysis";
import { createCopilotResponsibilityCounts } from "../../utils/copilotResponsibilities";

export const validRequest = {
  version: 34,
  locale: "ko",
  scope: "team",
  battleFormat: "doubles",
  teamName: "Test Team",
  selectedSlot: 0,
  typeLabels: createCopilotTypeLabels("ko"),
  sets: [],
  megaOptions: [],
  candidateFilters: [],
  recommendationCandidates: [],
  mechanics: { moves: [], abilities: [], items: [] },
  diagnostics: {
    filledSlots: 0,
    coverageCount: 0,
    coverageGaps: [],
    defensiveMatchups: [],
    alerts: [],
    roleCounts: {
      "physical-attacker": 0,
      "special-attacker": 0,
      "physical-wall": 0,
      "special-wall": 0,
      supporter: 0,
      setter: 0,
    },
    responsibilityCounts: createCopilotResponsibilityCounts([]),
    moveSources: {},
    defensiveProfile: { weakTo: {}, resists: {}, immuneTo: {} },
    offensiveProfile: {
      physicalMoveCount: 0,
      specialMoveCount: 0,
      spreadMoveCount: 0,
      physicalSources: {},
      specialSources: {},
      spreadSources: {},
    },
    concepts: [],
    validity: { status: "valid", errorCount: 0, unavailableCount: 0 },
  },
} satisfies CopilotAnalysisRequest;
