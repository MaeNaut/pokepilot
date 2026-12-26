import { rejectChangedAccount, requestAccountRefresh } from "./accountSessionBoundary";

export type AnalysisQuota = { limit: number; remaining: number; resetsAt: number };

export async function readAnalysisQuota(accountId: string, signal: AbortSignal): Promise<AnalysisQuota> {
  const response = await fetch("/api/pokepilot/analysis-quota", {
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    headers: { "X-PokePilot-Account-Id": accountId },
  });
  if (response.status === 401) requestAccountRefresh();
  await rejectChangedAccount(response);
  if (!response.ok) throw new Error("QUOTA_UNAVAILABLE");
  const { limit, remaining, resetsAt } = await response.json() as AnalysisQuota;
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(remaining) ||
      remaining < 0 || remaining > limit || !Number.isSafeInteger(resetsAt)) {
    throw new Error("INVALID_QUOTA");
  }
  return { limit, remaining, resetsAt };
}
