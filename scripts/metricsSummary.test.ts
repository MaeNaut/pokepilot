import { describe, expect, it } from "vitest";
import { readAnalysisDimensions, summarizeMetrics, type MetricRow } from "./metricsSummary";

describe("metrics reporting", () => {
  it("keeps untagged history and probes out of member totals, even on the same UTC day", () => {
    const base = { route: "/api/pokepilot/analyze", day: "2026-12-27", status: 200, requests: 1, duration_ms: 10 };
    const rows = [
      { ...base, cache_status: "miss", estimated_cost_usd: 0.01 },
      { ...base, cache_status: "miss:owner", input_tokens: 30, estimated_cost_usd: 0.02 },
      { ...base, cache_status: "failed:owner", status: 502, input_tokens: 20, estimated_cost_usd: 0.03 },
      { ...base, cache_status: "miss:member", input_tokens: 40, cache_write_tokens: 5, estimated_cost_usd: 0.04 },
      { ...base, cache_status: "hit:member", requests: 2 },
      { ...base, cache_status: "shared:member" },
      { ...base, cache_status: "none:member", status: 429 },
      { ...base, cache_status: "none:unclassified", status: 401, requests: 3 },
      { ...base, cache_status: "failed:member", status: 502, input_tokens: 7, estimated_cost_usd: 0.05 },
      { ...base, cache_status: "retired-miss", estimated_cost_usd: 10 },
      { ...base, cache_status: "miss:member:unexpected", estimated_cost_usd: 10 },
      { ...base, cache_status: "none", route: "/api/pokepilot/account" },
    ];
    const summary = summarizeMetrics(rows);
    expect(summary).toMatchObject({
      analysisRequests: 12, completedAnalyses: 6, freshAnalyses: 3,
      analysisByPool: {
        owner: { analysisRequests: 2, freshAnalyses: 1, serverErrors: 1, inputTokens: 50, estimatedTotalCallCostUsd: 0.05 },
        member: { analysisRequests: 6, completedAnalyses: 4, freshAnalyses: 1, cacheHits: 2, sharedResults: 1,
          rejectedRequests: 1, serverErrors: 1, inputTokens: 47, cacheWriteTokens: 5,
          estimatedSuccessfulCallCostUsd: 0.04, estimatedFailedCallCostUsd: 0.05 },
        unclassified: { analysisRequests: 3, completedAnalyses: 0, rejectedRequests: 3 },
        legacy: { analysisRequests: 1, completedAnalyses: 1, estimatedTotalCallCostUsd: 0.01 },
      },
    });
    expect(summary.estimatedTotalCallCostUsd).toBeCloseTo(0.15);
    expect(summary.analysisByPool.member.analysisByConfiguration[0]).toMatchObject({ attempts: 6, inputTokens: 47 });
  });
  it("groups existing model/scope metrics without inventing rejected-call settings", () => {
    const rows: MetricRow[] = [
      { route: "/api/pokepilot/analyze", status: 200, model: "gpt-6-luna", scope: "team", requests: 2,
        cache_status: "miss", duration_ms: 200, input_tokens: 1000, output_tokens: 300,
        cached_input_tokens: 20, estimated_cost_usd: 0.01, latency_bucket: "lt_500ms" },
      { route: "/api/pokepilot/analyze", status: 403, model: "unknown", scope: "unknown", requests: 1,
        cache_status: "none", duration_ms: 2, latency_bucket: "lt_500ms" },
    ];
    expect(summarizeMetrics(rows).analysisByConfiguration).toEqual([
      { model: "gpt-6-luna", scope: "team", attempts: 2,
        completedAnalyses: 2, serverErrors: 0, meanDurationMs: 100, inputTokens: 1000, outputTokens: 300,
        cachedInputTokens: 20, estimatedCostUsd: 0.01, latencyBuckets: { lt_500ms: 2 } },
      { model: "unknown", scope: "unknown", attempts: 1,
        completedAnalyses: 0, serverErrors: 0, meanDurationMs: 2, inputTokens: 0, outputTokens: 0,
        cachedInputTokens: 0, estimatedCostUsd: 0, latencyBuckets: { lt_500ms: 1 } },
    ]);
  });
  it("does not charge cached, shared or retired aggregate rows", () => {
    const rows = ["miss", "retired-miss", "hit", "shared"].map((cache_status) => ({
      route: "/api/pokepilot/analyze", status: 200, requests: 2, duration_ms: 20,
      cache_status, estimated_cost_usd: cache_status.endsWith("miss") ? 0.01 : 0,
    }));
    expect(summarizeMetrics(rows)).toMatchObject({ completedAnalyses: 6, cacheHits: 2, sharedResults: 2,
      estimatedSuccessfulCallCostUsd: 0.01, estimatedTotalCallCostUsd: 0.01 });
  });
  it("does not count errors as completed", () => {
    expect(readAnalysisDimensions("miss")?.cacheStatus).toBe("miss");
    expect(readAnalysisDimensions("error")).toBeNull();
    expect(summarizeMetrics([{ route: "/api/pokepilot/analyze", status: 500, cache_status: "miss", requests: 1 }]))
      .toMatchObject({ completedAnalyses: 0, serverErrors: 1 });
    expect(summarizeMetrics([])).toMatchObject({ requests: 0, meanDurationMs: null });
  });
  it("separates known failed-call cost from successful analysis cost", () => {
    const rows = [
      { route: "/api/pokepilot/analyze", status: 200, cache_status: "miss", requests: 1, estimated_cost_usd: 0.01 },
      { route: "/api/pokepilot/analyze", status: 502, cache_status: "failed", requests: 1, estimated_cost_usd: 0.03 },
    ];
    expect(summarizeMetrics(rows)).toMatchObject({
      completedAnalyses: 1, estimatedSuccessfulCallCostUsd: 0.01,
      estimatedFailedCallCostUsd: 0.03, estimatedTotalCallCostUsd: 0.04,
    });
  });
});
