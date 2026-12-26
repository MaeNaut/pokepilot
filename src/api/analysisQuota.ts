import { rejectChangedAccount, requestAccountRefresh } from "./accountSessionBoundary";

export type AnalysisQuota =
  | { owner?: false; limit: number; remaining: number; resetsAt: number }
  | { owner: true; calls: number; usedMicroUsd: number; reservedMicroUsd: number; limitMicroUsd: number; resetsAt: number };

export async function readAnalysisQuota(accountId: string, signal: AbortSignal): Promise<AnalysisQuota> {
  const response = await fetch("/api/pokepilot/analysis-quota", {
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    headers: { "X-PokePilot-Account-Id": accountId },
  });
  if (response.status === 401) requestAccountRefresh();
  await rejectChangedAccount(response);
  if (!response.ok) throw new Error("QUOTA_UNAVAILABLE");
  const data = await response.json() as AnalysisQuota;
  const { resetsAt } = data;
  if (!Number.isSafeInteger(resetsAt)) throw new Error("INVALID_QUOTA");
  if (data.owner === true) {
    const { calls, usedMicroUsd, reservedMicroUsd, limitMicroUsd } = data;
    if (![calls, usedMicroUsd, reservedMicroUsd, limitMicroUsd].every(n => Number.isSafeInteger(n) && n >= 0) ||
        limitMicroUsd === 0 || reservedMicroUsd > usedMicroUsd) throw new Error("INVALID_QUOTA");
    return { owner: true, calls, usedMicroUsd, reservedMicroUsd, limitMicroUsd, resetsAt };
  }
  const { limit, remaining } = data;
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(remaining) ||
      remaining < 0 || remaining > limit) {
    throw new Error("INVALID_QUOTA");
  }
  return { limit, remaining, resetsAt };
}
