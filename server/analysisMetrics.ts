// These two aggregate keys already participate in their respective D1 primary
// keys. Suffixing only analysis values keeps one atomic write per enabled table.
export type AnalysisPool = "owner" | "member" | "unclassified";
export type ReportPool = AnalysisPool | "legacy";
type AnalysisKey = "miss" | "hit" | "shared" | "failed" | "none" | "analysis";

export function analysisMetricKey(key: AnalysisKey, pool?: AnalysisPool) {
  const label = pool === "owner" || pool === "member" ? pool : "unclassified";
  return `${key}:${label}`;
}

export function readAnalysisMetricKey(value: string): { key: AnalysisKey; pool: ReportPool } | null {
  const [key, pool, extra] = value.split(":");
  if (extra !== undefined || (pool !== undefined && pool !== "owner" && pool !== "member" && pool !== "unclassified")) return null;
  if (key !== "miss" && key !== "hit" && key !== "shared" && key !== "failed" && key !== "none" && key !== "analysis") return null;
  return { key, pool: pool ?? "legacy" };
}

export function summarizeByPool<T>(summarize: (pool: ReportPool) => T): Record<ReportPool, T> {
  return {
    owner: summarize("owner"),
    member: summarize("member"),
    unclassified: summarize("unclassified"),
    legacy: summarize("legacy"),
  };
}
