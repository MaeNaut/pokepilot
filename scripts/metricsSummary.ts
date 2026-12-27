import { readAnalysisMetricKey, summarizeByPool, type ReportPool } from "../server/analysisMetrics";

export type MetricRow = Record<string, string | number>;
type AnalysisRow = MetricRow & { cache_status: string; pool: ReportPool };

export function readAnalysisDimensions(value: string) {
  const tag = readAnalysisMetricKey(value);
  return tag && tag.key !== "analysis" ? { cacheStatus: tag.key, pool: tag.pool } : null;
}

function sum(rows: MetricRow[], key: string) {
  return rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
}

function responseTotals(rows: MetricRow[]) {
  const requests = sum(rows, "requests");
  return {
    requests,
    serverErrors: sum(rows.filter(row => Number(row.status) >= 500), "requests"),
    meanDurationMs: requests ? sum(rows, "duration_ms") / requests : null,
  };
}

function completed(row: AnalysisRow) {
  return Number(row.status) >= 200 && Number(row.status) < 300
    && ["miss", "hit", "shared"].includes(row.cache_status);
}

function analysisTotals(rows: AnalysisRow[]) {
  const successful = rows.filter(completed);
  const misses = successful.filter(row => row.cache_status === "miss");
  const billed = rows.filter(row => row.cache_status === "miss" || row.cache_status === "failed");
  return {
    analysisRequests: sum(rows, "requests"),
    completedAnalyses: sum(successful, "requests"),
    freshAnalyses: sum(misses, "requests"),
    cacheHits: sum(successful.filter(row => row.cache_status === "hit"), "requests"),
    sharedResults: sum(successful.filter(row => row.cache_status === "shared"), "requests"),
    inputTokens: sum(billed, "input_tokens"), outputTokens: sum(billed, "output_tokens"),
    cachedInputTokens: sum(billed, "cached_input_tokens"), cacheWriteTokens: sum(billed, "cache_write_tokens"),
    estimatedSuccessfulCallCostUsd: sum(misses, "estimated_cost_usd"),
    estimatedFailedCallCostUsd: sum(billed.filter(row => row.cache_status === "failed"), "estimated_cost_usd"),
    estimatedTotalCallCostUsd: sum(billed, "estimated_cost_usd"),
  };
}

function byConfiguration(analysis: AnalysisRow[]) {
  const configurations = new Map<string, { scope: string; model: string; rows: AnalysisRow[] }>();
  for (const row of analysis) {
    const configuration = {
      scope: String(row.scope ?? "unknown"), model: String(row.model ?? "unknown"),
    };
    const key = JSON.stringify(configuration);
    const group = configurations.get(key) ?? { ...configuration, rows: [] };
    group.rows.push(row);
    configurations.set(key, group);
  }
  return [...configurations.values()].map(({ rows, ...configuration }) => {
    const { requests: attempts, ...response } = responseTotals(rows);
    const usage = analysisTotals(rows);
    return {
      ...configuration, attempts, ...response,
      completedAnalyses: usage.completedAnalyses,
      inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
      cachedInputTokens: usage.cachedInputTokens, estimatedCostUsd: usage.estimatedTotalCallCostUsd,
      latencyBuckets: Object.fromEntries([...new Set(rows.map(row => String(row.latency_bucket ?? "unknown")))].sort()
        .map(bucket => [bucket, sum(rows.filter(row => String(row.latency_bucket ?? "unknown") === bucket), "requests")])),
    };
  });
}

export function summarizeMetrics(rows: MetricRow[]) {
  const analysis: AnalysisRow[] = [];
  for (const row of rows) {
    if (row.route !== "/api/pokepilot/analyze") continue;
    const dimensions = readAnalysisDimensions(String(row.cache_status));
    // Exclude retired formats instead of crediting them to a current pool.
    if (dimensions) analysis.push({ ...row, cache_status: dimensions.cacheStatus, pool: dimensions.pool });
  }
  return {
    ...responseTotals(rows),
    ...analysisTotals(analysis),
    analysisByConfiguration: byConfiguration(analysis),
    analysisByPool: summarizeByPool(pool => {
      const selected = analysis.filter(row => row.pool === pool);
      const { serverErrors, meanDurationMs } = responseTotals(selected);
      return {
        ...analysisTotals(selected),
        rejectedRequests: sum(selected.filter(row => Number(row.status) >= 400 && Number(row.status) < 500), "requests"),
        serverErrors, meanDurationMs,
        analysisByConfiguration: byConfiguration(selected),
      };
    }),
  };
}
