import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CopilotAnalysisRequest } from "./copilotContracts";
import { executeCopilotAnalysis } from "./copilotAnalysisExecution";
import { siteAnalysisRoute, type AnalysisRoute, type ChatGPTChoice, type ChatGPTConnection } from "./copilotAnalysisRoute";

const request = { scope: "team" } as CopilotAnalysisRequest;
const choice: ChatGPTChoice = { funding: "chatgpt", modelId: "example-model", reasoningEffort: "high" };
const analysis = {
  version: 2, scope: "team", title: "Team", paragraphs: ["A finding."], recommendations: [],
};
const connection = () => ({
  accountId: "a", status: "ready", signal: new AbortController().signal,
  models: [{ id: "example-model", label: "Example", efforts: ["low", "high"] }],
  analyze: vi.fn(async () => ({ ok: true as const, analysis })),
} satisfies ChatGPTConnection);

describe("ChatGPT plan dispatch", () => {
  beforeEach(() => { vi.stubGlobal("fetch", vi.fn()); });
  afterEach(() => {
    const network = fetch;
    vi.unstubAllGlobals();
    expect(network).not.toHaveBeenCalled();
  });

  it("uses only the approved adapter and keeps measured stats, not billed dollars or opaque fields", async () => {
    const grant = connection();
    const reply = {
      ok: true as const, analysis, execution: { durationMs: 8, totalTokens: 90, estimatedCostUsd: 1, privateField: true },
      qualityWarnings: ["grounding-incomplete", "unknown"], extra: true,
    };
    grant.analyze.mockResolvedValue(reply);
    const result = await executeCopilotAnalysis(request, "a", choice, grant);
    expect(grant.analyze).toHaveBeenCalledExactlyOnceWith(request, choice);
    expect(result).toEqual({
      response: { ...analysis, source: "chatgpt", qualityWarnings: ["grounding-incomplete"] },
      execution: { durationMs: 8, totalTokens: 90 }, usedFallback: false,
    });
  });

  it.each(["expired", "identity-only", "limited"] as const)("does not treat %s as authorization", async status => {
    await expect(executeCopilotAnalysis(request, "a", choice, { status, accountId: "a" }))
      .rejects.toMatchObject({ providerAttempted: false });
  });

  it("rejects an absent, foreign or revoked grant, and unavailable model/effort pairs", async () => {
    const grant = connection();
    const controller = new AbortController();
    controller.abort();
    const attempts = [
      executeCopilotAnalysis(request, "a", choice),
      executeCopilotAnalysis(request, "b", choice, grant),
      executeCopilotAnalysis(request, undefined, choice, grant),
      executeCopilotAnalysis(request, "a", choice, { ...grant, signal: controller.signal }),
      executeCopilotAnalysis(request, "a", { ...choice, modelId: "other" }, grant),
      executeCopilotAnalysis(request, "a", { ...choice, reasoningEffort: "medium" }, grant),
    ];
    for (const attempt of attempts) await expect(attempt).rejects.toMatchObject({ providerAttempted: false });
    expect(grant.analyze).not.toHaveBeenCalled();
  });

  it("does not send a malformed route through the operator endpoint", async () => {
    for (const override of [{ funding: "unknown" }, { modelId: "other" }, { reasoningEffort: "high" }]) {
      const route = { ...siteAnalysisRoute, ...override } as AnalysisRoute;
      await expect(executeCopilotAnalysis(request, "a", route)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    }
  });

  it.each([
    ["expired", "PLAN_EXPIRED"], ["limited", "PLAN_LIMIT"], ["identity-only", "PLAN_PERMISSION_REQUIRED"],
    ["unsupported", "AI_MODEL_UNAVAILABLE"], ["failed", "AI_UPSTREAM_ERROR"],
  ] as const)("never falls back or retries when the grant reports %s", async (reason, code) => {
    const analyze = vi.fn(async () => ({ ok: false as const, reason }));
    await expect(executeCopilotAnalysis(request, "a", choice, { ...connection(), analyze })).rejects.toMatchObject({ code });
    expect(analyze).toHaveBeenCalledOnce();
  });

  it("discards a result if the grant expired during inference", async () => {
    const controller = new AbortController();
    const pending = executeCopilotAnalysis(request, "a", choice, { ...connection(), signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "PLAN_EXPIRED" });
  });

  it("stops waiting immediately if the runtime is disconnected during a request", async () => {
    const controller = new AbortController();
    const analyze = vi.fn(() => new Promise<never>(() => {}));
    const pending = executeCopilotAnalysis(request, "a", choice, { ...connection(), signal: controller.signal, analyze });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "PLAN_EXPIRED" });
    expect(analyze).toHaveBeenCalledOnce();
  });

  it("does not expose an adapter's error details", async () => {
    const grant = connection();
    grant.analyze.mockRejectedValue(new Error("private detail"));
    await expect(executeCopilotAnalysis(request, "a", choice, grant)).rejects.toMatchObject({
      code: "AI_UPSTREAM_ERROR", message: expect.not.stringContaining("private detail"),
    });
  });

  it.each([{ scope: "pokemon" }, { title: "" }, { unexpected: "private" }])("validates product responses: %j", async override => {
    const grant = connection();
    grant.analyze.mockResolvedValue({ ok: true, analysis: { ...analysis, ...override } });
    await expect(executeCopilotAnalysis(request, "a", choice, grant)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
