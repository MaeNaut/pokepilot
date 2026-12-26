import type { CopilotAnalysisRequest } from "./copilotContracts";

// Observed Luna low p20-p80 seconds on published teams (v99 fresh).
// Keep a generous margin for different inputs and provider load.
const timings = {
  team: { singles: [13.952, 18.023], doubles: [14.291, 16.728] },
  pokemon: { singles: [9.345, 12.145], doubles: [9.799, 12.028] },
  recommendation: { singles: [12.45, 14.306], doubles: [12.086, 14.251] },
  optimization: { singles: [7.72, 8.518], doubles: [5.816, 9.053] },
} as const;

export function estimateCopilotSeconds({ scope, sets, battleFormat }: CopilotAnalysisRequest): [number, number] | null {
  if (scope === "matchup" || !sets.length) return null;
  const [lower, upper] = timings[scope][battleFormat];
  const members = scope === "recommendation" ? 5 : 6;
  const ratio = Math.min(1.2, sets.length / members);
  const scale = scope === "team" ? 0.5 + ratio * 0.5 : 0.8 + ratio * 0.2;
  return [Math.max(1, Math.floor(lower * scale * 0.75)), Math.ceil(upper * scale * 1.5)];
}
