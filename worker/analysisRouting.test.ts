import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readAccountSession } from "./accountAuth";
import type { PokePilotAnalysisGateClient } from "../server/durablePokePilotOperations";
import { handleWebPokePilotApi } from "../server/webPokePilotApi";
import { analyzeWithOpenAiLuna, createLunaStandardUsage, LunaStructuredOutputError } from "../server/openAiLuna";
import { validRequest } from "../src/test/fixtures/teamAnalysisRequest";
import worker from "./index";
import type { WorkerEnvironment } from "./env";
import { summarizeMetrics, type MetricRow } from "../scripts/metricsSummary";
import { summarizeUsageMetrics, type UsageMetricRow } from "../scripts/usageMetricsSummary";

vi.mock("./accountAuth.js", async (original) => ({
  ...await original<typeof import("./accountAuth")>(),
  readAccountSession: vi.fn(),
}));
vi.mock("../server/webPokePilotApi.js", { spy: true });
vi.mock("../server/openAiLuna.js", async (original) => ({
  ...await original<typeof import("../server/openAiLuna")>(),
  analyzeWithOpenAiLuna: vi.fn(),
}));

const env = {
  OPENAI_API_KEY: "site-key-test",
  POKEPILOT_AUTH_REQUIRED: "true",
  POKEPILOT_SESSION_SECRET: "test-session-secret",
  POKEPILOT_CLIENT_SECRET: "test-client-secret",
  POKEPILOT_ANALYSIS_GATE_SCOPE: "production",
  POKEPILOT_ANALYSIS_GATE: {
    getByName: () => ({ admit: async () => ({ allowed: true }), acquire: async () => true, release: async () => {},
      reserveSite: async () => 0, settleSite: async () => {},
      dailyQuota: async () => ({ limit: 5, remaining: 4, resetsAt: 86400000 }) }),
  },
} as unknown as WorkerEnvironment;

function analyzeRequest(effort: string, modelId = "gpt-6-luna") {
  return new Request("https://pokepilot.app/api/pokepilot/analyze", {
    method: "POST",
    body: JSON.stringify(validRequest),
    headers: { "Content-Type": "application/json",
      "X-PokePilot-Reasoning-Effort": effort, "X-PokePilot-Model": modelId,
      "X-PokePilot-Account-Id": "account-a", Origin: "https://pokepilot.app" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readAccountSession).mockResolvedValue({ account: { id: "account-a" } });
  vi.mocked(analyzeWithOpenAiLuna).mockRejectedValue({ status: 401 });
});

describe("Hosted analysis", () => {
  function siteSetup() {
    const gate = {
      ...env.POKEPILOT_ANALYSIS_GATE!.getByName("test"),
      dailyQuota: vi.fn<PokePilotAnalysisGateClient["dailyQuota"]>().mockResolvedValue({ limit: 5, remaining: 4, resetsAt: 86400000 }),
      reserveSite: vi.fn<PokePilotAnalysisGateClient["reserveSite"]>().mockResolvedValue(0),
      settleSite: vi.fn(async () => {}),
    };
    return {
      gate,
      siteEnv: { ...env, POKEPILOT_ANALYSIS_GATE: { getByName: () => gate } },
    };
  }
  const result = {
    output: { version: 2, scope: "team", title: "Test Team", paragraphs: ["A complete analysis paragraph."], recommendations: [] },
    usage: { ...createLunaStandardUsage(null), inputTokens: 12_000, costUsd: 0.0012345 },
    responseMetadata: { responseId: "test", serviceTier: "default", reasoningEffort: "low" as const, promptVersion: 118 },
  };

  it("keeps concurrent accounts separate from authentication failures in both daily reports", async () => {
    const sqlite = new DatabaseSync(":memory:");
    try {
      for (const migration of ["0003_operational_metrics", "0005_usage_metrics"]) {
        sqlite.exec(readFileSync(new URL(`../migrations/${migration}.sql`, import.meta.url), "utf8"));
      }
      const writes: Promise<unknown>[] = [];
      const ctx = { waitUntil: (pending: Promise<unknown>) => { writes.push(pending); } };
      const settings = {
        ...siteSetup().siteEnv, POKEPILOT_OWNER_ACCOUNT_ID: " account-a ",
        POKEPILOT_METRICS_ENABLED: "true", POKEPILOT_USAGE_METRICS_ENABLED: "true",
        DB: { prepare: (sql: string) => ({
          bind: (...values: SQLInputValue[]) => ({ run: async () => sqlite.prepare(sql).run(...values) }),
        }) } as unknown as D1Database,
      };
      const memberRequest = () => {
        const request = analyzeRequest("low");
        request.headers.set("X-PokePilot-Account-Id", "account-b");
        request.headers.set("X-PokePilot-Owner", "true");
        return request;
      };
      const member = { account: { id: "account-b" } };
      vi.mocked(analyzeWithOpenAiLuna).mockResolvedValue(result);
      vi.mocked(readAccountSession).mockResolvedValueOnce({ account: { id: "account-a" } })
        .mockResolvedValueOnce(member);
      const responses = await Promise.all([
        worker.fetch(analyzeRequest("low"), settings, ctx),
        worker.fetch(memberRequest(), settings, ctx),
      ]);
      expect(responses.map(response => response.status)).toEqual([200, 200]);
      vi.mocked(readAccountSession).mockResolvedValueOnce(member);
      expect((await worker.fetch(memberRequest(), settings, ctx)).status).toBe(200);
      const optedOut = analyzeRequest("low");
      optedOut.headers.set("X-PokePilot-Usage-Opt-Out", "1");
      expect((await worker.fetch(optedOut, settings, ctx)).status).toBe(200);
      expect(analyzeWithOpenAiLuna).toHaveBeenCalledTimes(2);
      vi.mocked(readAccountSession).mockResolvedValueOnce(null).mockResolvedValueOnce(member);
      expect((await worker.fetch(analyzeRequest("low"), settings, ctx)).status).toBe(401);
      expect((await worker.fetch(analyzeRequest("low"), settings, ctx)).status).toBe(403);
      expect((await worker.fetch(analyzeRequest("low"), {
        ...settings, POKEPILOT_OWNER_ACCOUNT_ID: " ",
      }, ctx)).status).toBe(200);
      await Promise.all(writes);
      const operational = sqlite.prepare("SELECT * FROM operational_metrics").all() as MetricRow[];
      const usage = sqlite.prepare("SELECT * FROM service_usage_metrics").all() as UsageMetricRow[];
      expect(JSON.stringify([operational, usage])).not.toMatch(/account-[ab]|site-key-test|Test Team|private|secret/);
      expect(summarizeMetrics(operational)).toMatchObject({
        analysisRequests: 7, completedAnalyses: 5, freshAnalyses: 2, inputTokens: 24_000,
        analysisByPool: {
          owner: { completedAnalyses: 2, cacheHits: 1, inputTokens: 12_000 },
          member: { completedAnalyses: 2, cacheHits: 1, inputTokens: 12_000 },
          unclassified: { analysisRequests: 3, rejectedRequests: 2, cacheHits: 1 },
          legacy: { analysisRequests: 0 },
        },
      });
      expect(summarizeUsageMetrics(usage)).toMatchObject({
        byOperation: { analysis: { attempts: 6, successfulResponses: 4 } },
        analysisByPool: {
          owner: { attempts: 1, successfulResponses: 1 },
          member: { attempts: 2, successfulResponses: 2 },
          unclassified: { attempts: 3, rejectedRequests: 2 },
          legacy: { attempts: 0 },
        },
      });
    } finally { sqlite.close(); }
  });

  it("uses a single prepaid site dispatch for Luna low, settles rounded up and reuses cache", async () => {
    const { siteEnv, gate } = siteSetup();
    vi.mocked(analyzeWithOpenAiLuna).mockResolvedValueOnce(result);
    for (let i = 0; i < 2; i++) expect((await worker.fetch(analyzeRequest("low"), siteEnv)).status).toBe(200);
    expect(gate.reserveSite).toHaveBeenCalledOnce();
    expect(gate.reserveSite).toHaveBeenCalledBefore(vi.mocked(analyzeWithOpenAiLuna));
    expect(gate.reserveSite).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.any(Number), false);
    expect(gate.settleSite).toHaveBeenCalledExactlyOnceWith(expect.any(String), 12_000, 1_235);
    expect(analyzeWithOpenAiLuna).toHaveBeenCalledOnce();
    expect(vi.mocked(analyzeWithOpenAiLuna).mock.calls[0][1]).toMatchObject({
      apiKey: env.OPENAI_API_KEY, reasoningEffort: "low", maxRetries: 0,
    });
  });

  it("uses the same site key and the verified owner's budget for both quota and dispatch", async () => {
    const { siteEnv, gate } = siteSetup();
    const ownerEnv = { ...siteEnv, POKEPILOT_OWNER_ACCOUNT_ID: "account-a" };
    const usage = {
      owner: true as const, calls: 6, usedMicroUsd: 20_000, reservedMicroUsd: 0,
      limitMicroUsd: 1_000_000, resetsAt: 86400000,
    };
    gate.dailyQuota.mockResolvedValueOnce(usage);
    const response = await worker.fetch(new Request("https://pokepilot.app/api/pokepilot/analysis-quota", {
      headers: { "X-PokePilot-Account-Id": "account-a" },
    }), ownerEnv);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({ ok: true, ...usage });
    expect(gate.dailyQuota).toHaveBeenCalledWith(expect.any(String), true);
    vi.mocked(analyzeWithOpenAiLuna).mockResolvedValueOnce(result);
    for (let i = 0; i < 2; i++) expect((await worker.fetch(analyzeRequest("low"), ownerEnv)).status).toBe(200);
    expect(gate.reserveSite).toHaveBeenCalledExactlyOnceWith(
      gate.dailyQuota.mock.calls[0][0], expect.any(String), expect.any(Number), true,
    );
    expect(vi.mocked(analyzeWithOpenAiLuna).mock.calls[0][1]).toMatchObject({ apiKey: env.OPENAI_API_KEY });
    expect(analyzeWithOpenAiLuna).toHaveBeenCalledOnce();
  });

  it("does not fall back to the public budget or let a client claim owner status", async () => {
    const { siteEnv, gate } = siteSetup();
    const ownerEnv = { ...siteEnv, POKEPILOT_OWNER_ACCOUNT_ID: "account-a" };
    gate.reserveSite.mockResolvedValue(10_000);
    expect((await worker.fetch(analyzeRequest("low"), ownerEnv)).status).toBe(429);
    expect(gate.reserveSite.mock.calls.map(call => call[3])).toEqual([true]);
    vi.mocked(readAccountSession).mockResolvedValue({ account: { id: "account-b" } });
    expect((await worker.fetch(analyzeRequest("low"), ownerEnv)).status).toBe(403);
    const request = analyzeRequest("low");
    request.headers.set("X-PokePilot-Account-Id", "account-b");
    request.headers.set("X-PokePilot-Owner", "true");
    expect((await worker.fetch(request, ownerEnv)).status).toBe(429);
    expect(gate.reserveSite.mock.calls.map(call => call[3])).toEqual([true, false]);
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it("never falls back or accepts an anonymous, cross-origin or expensive site request", async () => {
    const { siteEnv, gate } = siteSetup();
    const noOrigin = analyzeRequest("low");
    noOrigin.headers.delete("Origin");
    expect((await worker.fetch(noOrigin, siteEnv)).status).toBe(403);
    expect((await worker.fetch(analyzeRequest("medium"), siteEnv)).status).toBe(400);
    expect((await worker.fetch(analyzeRequest("low", "gpt-6-sol"), siteEnv)).status).toBe(400);
    expect((await worker.fetch(analyzeRequest("low"), { ...siteEnv, OPENAI_API_KEY: "" })).status).toBe(503);
    vi.mocked(readAccountSession).mockResolvedValueOnce(null);
    expect((await worker.fetch(analyzeRequest("low"), siteEnv)).status).toBe(401);
    expect(gate.reserveSite).not.toHaveBeenCalled();
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it("does not dispatch when the reservation is denied or unavailable", async () => {
    const { siteEnv, gate } = siteSetup();
    gate.reserveSite.mockResolvedValueOnce(10_001).mockRejectedValueOnce(new Error("gate offline"));
    const denied = await worker.fetch(analyzeRequest("low"), siteEnv);
    expect(denied.status).toBe(429);
    expect(denied.headers.get("Retry-After")).toBe("11");
    expect(await denied.json()).toMatchObject({ error: { providerAttempted: false } });
    expect((await worker.fetch(analyzeRequest("low"), siteEnv)).status).toBe(502);
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it("retains reservations on ambiguous failures and settles billable malformed responses", async () => {
    const { siteEnv, gate } = siteSetup();
    vi.mocked(analyzeWithOpenAiLuna).mockRejectedValueOnce(new Error("timeout"))
      .mockRejectedValueOnce(new LunaStructuredOutputError("invalid", result.usage, result.responseMetadata));
    expect((await worker.fetch(analyzeRequest("low"), siteEnv)).status).toBe(502);
    expect(gate.settleSite).not.toHaveBeenCalled();
    expect((await worker.fetch(analyzeRequest("low"), siteEnv)).status).toBe(502);
    expect(gate.settleSite).toHaveBeenCalledExactlyOnceWith(expect.any(String), 12_000, 1_235);
  });

  it("preserves paid results even when settlement is unavailable", async () => {
    const { siteEnv, gate } = siteSetup();
    gate.settleSite.mockRejectedValueOnce(new Error("offline"));
    vi.mocked(analyzeWithOpenAiLuna).mockResolvedValueOnce(result);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect((await worker.fetch(analyzeRequest("low"), siteEnv)).status).toBe(200);
      expect(gate.settleSite).toHaveBeenCalledOnce();
      expect(analyzeWithOpenAiLuna).toHaveBeenCalledOnce();
      expect(warning).toHaveBeenCalledWith("[PokePilot API] Site analysis settlement unavailable.");
    } finally {
      warning.mockRestore();
    }
  });

  it.each([null, "null", "http://pokepilot.app", "https://other.example"])(
    "requires the exact origin before dispatch: %s", async (origin) => {
      const request = analyzeRequest("low");
      if (origin === null) request.headers.delete("Origin");
      else request.headers.set("Origin", origin);
      expect((await worker.fetch(request, env)).status).toBe(403);
      expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
    },
  );

  it("checks the payload and request admission before dispatch", async () => {
    const headers = analyzeRequest("low").headers;
    const url = "https://pokepilot.app/api/pokepilot/analyze";
    for (const body of ["{", "{}"]) {
      const result = await worker.fetch(new Request(url, { headers, method: "POST", body }), env);
      expect(result.status).toBe(400);
    }
    const gate = {
      getByName: () => ({
        ...env.POKEPILOT_ANALYSIS_GATE!.getByName("test"),
        admit: async () => ({ allowed: false as const, scope: "client" as const, retryAfterMs: 1_000 }),
      }),
    };
    const result = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE: gate });
    expect(result.status).toBe(429);
    expect(result.headers.get("set-cookie")).toBeNull();
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it("pauses analysis without reading account data, keys or invoking the model", async () => {
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_PAUSED: "true" });
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("30");
    expect(await response.json()).toMatchObject({ error: { providerAttempted: false } });
    expect(readAccountSession).not.toHaveBeenCalled();
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
    const accountResponse = await worker.fetch(new Request("https://pokepilot.app/api/pokepilot/account"), {
      ...env, POKEPILOT_ANALYSIS_PAUSED: "true",
    });
    expect(accountResponse.status).not.toBe(503);
  });
  it("fails closed before invoking analysis when the Cloudflare gate binding is missing", async () => {
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE: undefined });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "AI_UPSTREAM_ERROR", providerAttempted: false } });
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("keeps separate gate bindings isolated across environments", async () => {
    await worker.fetch(analyzeRequest("low"), env);
    const otherGate = { getByName: env.POKEPILOT_ANALYSIS_GATE!.getByName };
    await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE: otherGate });
    const options = vi.mocked(handleWebPokePilotApi).mock.calls.map((call) => call[1]);
    expect(options[0]?.operations).not.toBe(options[1]?.operations);
  });

  it("isolates QA even when an aliased version shares the production namespace", async () => {
    await worker.fetch(analyzeRequest("low"), env);
    await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE_SCOPE: "qa" });
    const options = vi.mocked(handleWebPokePilotApi).mock.calls.map((call) => call[1]);
    expect(options[0]?.operations).not.toBe(options[1]?.operations);
  });

  it.each([undefined, "", "unrecognized"])("fails closed with an invalid gate scope: %s", async (scope) => {
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE_SCOPE: scope });
    expect(response.status).toBe(503);
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("requires login even if the legacy auth flag is disabled", async () => {
    vi.mocked(readAccountSession).mockResolvedValue(null);
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_AUTH_REQUIRED: "false" });
    expect(response.status).toBe(401);
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("blocks a stale tab before invoking the model", async () => {
    const original = analyzeRequest("low");
    const headers = new Headers(original.headers);
    headers.set("X-PokePilot-Account-Id", "previous-account");
    const response = await worker.fetch(new Request(original, { headers }), env);
    expect(response.status).toBe(403);
    expect((await worker.fetch(new Request("https://pokepilot.app/api/pokepilot/analyze", {
      method: "POST", headers: { Origin: "https://pokepilot.app" },
    }), env)).status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { code: "ACCOUNT_SESSION_CHANGED", providerAttempted: false },
    });
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("keeps identical requests separate between accounts", async () => {
    const { siteEnv, gate } = siteSetup();
    vi.mocked(analyzeWithOpenAiLuna).mockResolvedValue(result);
    expect((await worker.fetch(analyzeRequest("low"), siteEnv)).status).toBe(200);
    vi.mocked(readAccountSession).mockResolvedValueOnce({ account: { id: "account-b" } });
    const next = analyzeRequest("low");
    next.headers.set("X-PokePilot-Account-Id", "account-b");
    expect((await worker.fetch(next, siteEnv)).status).toBe(200);
    expect(analyzeWithOpenAiLuna).toHaveBeenCalledTimes(2);
    expect(gate.reserveSite.mock.calls[0][0]).not.toBe(gate.reserveSite.mock.calls[1][0]);
  });

  it("only shows the current account's daily allowance, without a reservation", async () => {
    const { siteEnv, gate } = siteSetup();
    const quota = (id: string) => worker.fetch(new Request("https://pokepilot.app/api/pokepilot/analysis-quota", {
      headers: { "X-PokePilot-Account-Id": id },
    }), siteEnv);
    vi.mocked(readAccountSession).mockResolvedValueOnce(null);
    expect((await quota("account-a")).status).toBe(401);
    expect((await quota("previous-account")).status).toBe(403);
    const response = await quota("account-a");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({ ok: true, remaining: 4, limit: 5, resetsAt: 86400000 });
    expect(gate.dailyQuota).toHaveBeenCalledExactlyOnceWith(expect.any(String), false);
    expect(gate.reserveSite).not.toHaveBeenCalled();
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it.each(["GET", "PUT", "DELETE"])("returns 404 for the retired credential endpoint (%s)", async (method) => {
    const request = new Request("https://pokepilot.app/api/pokepilot/personal-api-key", {
      method, headers: { Origin: "https://pokepilot.app" },
    });
    expect((await worker.fetch(request, env)).status).toBe(404);
    expect(readAccountSession).not.toHaveBeenCalled();
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });
});
