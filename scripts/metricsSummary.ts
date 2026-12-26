export type MetricRow = Record<string, string | number>;

export function readAnalysisDimensions(value: string) {
  if (["hit", "miss", "shared", "failed"].includes(value)) {
    return { cacheStatus: value };
  }
  return null;
}

export function summarizeMetrics(rows: MetricRow[]) {
  const sum = (key: string, selected = rows) => selected.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const requests = sum("requests");
  // Ignore retired aggregate formats when attributing usage to the service.
  const analysis = rows.filter((row) => row.route === "/api/pokepilot/analyze" &&
    (row.cache_status === "none" || readAnalysisDimensions(String(row.cache_status))));
  const completed = analysis.filter((row) => Number(row.status) >= 200 && Number(row.status) < 300 && readAnalysisDimensions(String(row.cache_status)));
  const dimensions = (row: MetricRow) => readAnalysisDimensions(String(row.cache_status));
  const billed = analysis.filter((row) => ["miss", "failed"].includes(dimensions(row)?.cacheStatus ?? ""));
  const configurations = new Map<string, {
    scope: string; model: string; rows: MetricRow[];
  }>();
  for (const row of analysis) {
    const configuration = {
      scope: String(row.scope ?? "unknown"), model: String(row.model ?? "unknown"),
    };
    const key = JSON.stringify(configuration);
    const group = configurations.get(key) ?? { ...configuration, rows: [] };
    group.rows.push(row);
    configurations.set(key, group);
  }
  const completedSet = new Set(completed);
  const analysisByConfiguration = [...configurations.values()].map(({ rows: selected, ...configuration }) => {
    const attempts = sum("requests", selected);
    return {
      ...configuration, attempts,
      completedAnalyses: sum("requests", selected.filter(row => completedSet.has(row))),
      serverErrors: sum("requests", selected.filter(row => Number(row.status) >= 500)),
      meanDurationMs: attempts ? sum("duration_ms", selected) / attempts : null,
      inputTokens: sum("input_tokens", selected), outputTokens: sum("output_tokens", selected),
      cachedInputTokens: sum("cached_input_tokens", selected),
      estimatedCostUsd: sum("estimated_cost_usd", selected),
      latencyBuckets: Object.fromEntries([...new Set(selected.map(row => String(row.latency_bucket ?? "unknown")))].sort()
        .map(bucket => [bucket, sum("requests", selected.filter(row => String(row.latency_bucket ?? "unknown") === bucket))])),
    };
  });
  return {
    requests,
    serverErrors: sum("requests", rows.filter((row) => Number(row.status) >= 500)),
    meanDurationMs: requests ? sum("duration_ms") / requests : null,
    analysisRequests: sum("requests", analysis),
    completedAnalyses: sum("requests", completed),
    cacheHits: sum("requests", completed.filter((row) => dimensions(row)?.cacheStatus === "hit")),
    sharedResults: sum("requests", completed.filter((row) => dimensions(row)?.cacheStatus === "shared")),
    inputTokens: sum("input_tokens", billed), outputTokens: sum("output_tokens", billed),
    cachedInputTokens: sum("cached_input_tokens", billed), cacheWriteTokens: sum("cache_write_tokens", billed),
    estimatedSuccessfulCallCostUsd: sum("estimated_cost_usd", completed),
    estimatedFailedCallCostUsd: sum("estimated_cost_usd", billed.filter((row) => dimensions(row)?.cacheStatus === "failed")),
    estimatedTotalCallCostUsd: sum("estimated_cost_usd", billed),
    analysisByConfiguration,
  };
}
