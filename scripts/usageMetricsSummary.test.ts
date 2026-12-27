import { describe, expect, it } from "vitest";
import { summarizeUsageMetrics, type UsageMetricRow } from "./usageMetricsSummary";

describe("functional API operation report", () => {
  it("preserves the operation total without attributing earlier analysis or non-analysis traffic to members", () => {
    const base = { day: "2026-12-27", status: 200, latency_bucket: "lt_10s", requests: 1, duration_ms: 4000 };
    const rows = ["analysis", "analysis:owner", "analysis:member", "analysis:unclassified", "history_read"].map(
      operation => ({ ...base, operation }),
    );
    const result = summarizeUsageMetrics([...rows, { ...base, operation: "analysis:member", status: 429 }]);
    expect(result.byOperation.analysis).toMatchObject({ attempts: 5, successfulResponses: 4 });
    expect(Object.keys(result.byOperation)).toEqual(["analysis", "history_read"]);
    expect(result.analysisByPool).toMatchObject({
      owner: { attempts: 1 }, member: { attempts: 2, successfulResponses: 1, rejectedRequests: 1 },
      unclassified: { attempts: 1 }, legacy: { attempts: 1 },
    });
  });
  it("separates attempts, successes, failures, HTTP conflicts and mean duration", () => {
    const base: UsageMetricRow = { day: "2026-11-12", operation: "team_update", status: 200, latency_bucket: "lt_500ms", requests: 2, duration_ms: 100 };
    const result = summarizeUsageMetrics([base,
      { ...base, status: 409, requests: 1, duration_ms: 10 },
      { ...base, operation: "analysis", status: 503, requests: 1, duration_ms: 20 },
    ]);
    expect(result).toMatchObject({ attempts: 4, successfulResponses: 2, rejectedRequests: 1, serverErrors: 1, conflicts: 1, meanDurationMs: 32.5 });
    expect(result.byOperation.team_update).toMatchObject({ attempts: 3, successfulResponses: 2, conflicts: 1 });
    expect(result.byOperation.analysis).toMatchObject({ attempts: 1, successfulResponses: 0, serverErrors: 1 });
  });
  it("does not invent observations for an empty report", () => {
    expect(summarizeUsageMetrics([])).toMatchObject({ attempts: 0, meanDurationMs: null, byOperation: {} });
  });
});
