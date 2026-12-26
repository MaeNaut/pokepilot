import { lunaStandardRates } from "./openAiLunaUsage.js";

// Server-only policy for the PokePilot project's standard Luna low calls.
export const SITE_ANALYSIS = {
  requestsPerMinute: 5_000,
  tokensPerMinute: 2_000_000,
  dailyMicroUsd: 3_000_000,
  ownerDailyMicroUsd: 1_000_000,
  dailyCallsPerAccount: 5,
  cooldownMs: 10_000,
  ownerCooldownMs: 3_000,
  maxOutputTokens: 8_000,
} as const;

export function reserveMicroUsd(inputTokens: number) {
  // Assume a full cache write and maximum output, including reasoning.
  const price = lunaStandardRates(inputTokens);
  return Math.ceil(inputTokens * price.cacheWrite + SITE_ANALYSIS.maxOutputTokens * price.output);
}

export class SiteLimitError extends Error {
  constructor(readonly retryAfterMs: number) {
    super("Site analysis limit reached.");
  }
}
