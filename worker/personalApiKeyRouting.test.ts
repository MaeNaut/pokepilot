import { beforeEach, describe, expect, it, vi } from "vitest";
import { readAccountSession } from "./accountAuth";
import { readPersonalApiKey } from "./personalApiKey";
import { handleWebPokePilotApi } from "../server/webPokePilotApi";
import { analyzeWithOpenAiLuna, createLunaStandardUsage } from "../server/openAiLuna";
import { validRequest } from "../src/test/fixtures/teamAnalysisRequest";
import worker from "./index";
import type { WorkerEnvironment } from "./env";

vi.mock("./accountAuth.js", async (original) => ({
  ...await original<typeof import("./accountAuth")>(),
  readAccountSession: vi.fn(),
}));
vi.mock("./personalApiKey.js", async (original) => ({
  ...await original<typeof import("./personalApiKey")>(),
  readPersonalApiKey: vi.fn(),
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
    getByName: () => ({ admit: async () => ({ allowed: true }), acquire: async () => true, release: async () => {} }),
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
  vi.mocked(readPersonalApiKey).mockResolvedValue(null);
  vi.mocked(analyzeWithOpenAiLuna).mockRejectedValue({ status: 401 });
});

describe("Worker analysis key routing", () => {
  it.each([null, "null", "http://pokepilot.app", "https://other.example"])(
    "requires the exact origin before reading a key: %s", async (origin) => {
      const request = analyzeRequest("low");
      if (origin === null) request.headers.delete("Origin");
      else request.headers.set("Origin", origin);
      expect((await worker.fetch(request, env)).status).toBe(403);
      expect(readPersonalApiKey).not.toHaveBeenCalled();
      expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
    },
  );

  it("checks the payload and request admission before decrypting a key", async () => {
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
    expect(readPersonalApiKey).not.toHaveBeenCalled();
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it("fails closed when the key store is unavailable", async () => {
    vi.mocked(readPersonalApiKey).mockRejectedValueOnce(new Error("private diagnostic"));
    const result = await worker.fetch(analyzeRequest("low"), env);
    expect(result.status).toBe(502);
    expect(await result.json()).toMatchObject({ error: { providerAttempted: false } });
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it("pauses analysis without reading account data, keys or invoking the model", async () => {
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_PAUSED: "true" });
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("30");
    expect(await response.json()).toMatchObject({ error: { providerAttempted: false } });
    expect(readAccountSession).not.toHaveBeenCalled();
    expect(readPersonalApiKey).not.toHaveBeenCalled();
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
    const accountResponse = await worker.fetch(new Request("https://pokepilot.app/api/pokepilot/account"), {
      ...env, POKEPILOT_ANALYSIS_PAUSED: "true",
    });
    expect(accountResponse.status).not.toBe(503);
  });
  it("fails closed before invoking analysis when the Cloudflare gate binding is missing", async () => {
    vi.mocked(readPersonalApiKey).mockResolvedValue("personal-key-test");
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE: undefined });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "AI_UPSTREAM_ERROR", providerAttempted: false } });
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("keeps separate gate bindings isolated across environments", async () => {
    vi.mocked(readPersonalApiKey).mockResolvedValue("personal-key-test");
    await worker.fetch(analyzeRequest("low"), env);
    const otherGate = { getByName: env.POKEPILOT_ANALYSIS_GATE!.getByName };
    await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE: otherGate });
    const options = vi.mocked(handleWebPokePilotApi).mock.calls.map((call) => call[1]);
    expect(options[0]?.operations).not.toBe(options[1]?.operations);
  });

  it("isolates QA even when an aliased version shares the production namespace", async () => {
    vi.mocked(readPersonalApiKey).mockResolvedValue("personal-key-test");
    await worker.fetch(analyzeRequest("low"), env);
    await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE_SCOPE: "qa" });
    const options = vi.mocked(handleWebPokePilotApi).mock.calls.map((call) => call[1]);
    expect(options[0]?.operations).not.toBe(options[1]?.operations);
  });

  it.each([undefined, "", "unrecognized"])("fails closed with an invalid gate scope: %s", async (scope) => {
    vi.mocked(readPersonalApiKey).mockResolvedValue("personal-key-test");
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_ANALYSIS_GATE_SCOPE: scope });
    expect(response.status).toBe(503);
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });
  it.each(["low", "medium"])("blocks %s without a personal key even with a site key configured", async (effort) => {
    const response = await worker.fetch(analyzeRequest(effort), env);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "PERSONAL_KEY_REQUIRED", providerAttempted: false } });
    expect(analyzeWithOpenAiLuna).not.toHaveBeenCalled();
  });

  it("requires login even if the legacy auth flag is disabled", async () => {
    vi.mocked(readAccountSession).mockResolvedValue(null);
    const response = await worker.fetch(analyzeRequest("low"), { ...env, POKEPILOT_AUTH_REQUIRED: "false" });
    expect(response.status).toBe(401);
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
    expect(readPersonalApiKey).not.toHaveBeenCalled();
  });

  it("blocks a stale tab before reading a personal key or invoking the model", async () => {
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
    expect(readPersonalApiKey).not.toHaveBeenCalled();
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("uses fresh personal-key analysis with server resource protection for both efforts", async () => {
    vi.mocked(readPersonalApiKey).mockResolvedValue("personal-key-test");
    await worker.fetch(analyzeRequest("medium"), env);
    await worker.fetch(analyzeRequest("low"), env);
    for (const call of vi.mocked(handleWebPokePilotApi).mock.calls) {
      expect(call[1]).toMatchObject({
        billingSource: "personal",
        billingIdentity: "account-a", safeguardMode: "personal",
      });
      expect(call[1]?.apiKey).toBeUndefined();
    }
    expect(vi.mocked(analyzeWithOpenAiLuna).mock.calls.map((call) => call[1]?.apiKey))
      .toEqual(["personal-key-test", "personal-key-test"]);
    expect(vi.mocked(handleWebPokePilotApi).mock.calls.map((call) => call[1]?.reasoningEffort)).toEqual(["medium", "low"]);
  });

  it("rejects unrecognized reasoning levels", async () => {
    expect((await worker.fetch(analyzeRequest("high"), env)).status).toBe(400);
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("keeps IP protection stable instead of deriving it from each user's key", async () => {
    const withoutClientSecret = { ...env, POKEPILOT_CLIENT_SECRET: " " };
    vi.mocked(readPersonalApiKey).mockResolvedValueOnce("first-personal-key").mockResolvedValueOnce("second-personal-key");
    await worker.fetch(analyzeRequest("low"), withoutClientSecret);
    vi.mocked(readAccountSession).mockResolvedValue({ account: { id: "account-b" } });
    const secondAccountRequest = analyzeRequest("medium");
    secondAccountRequest.headers.set("X-PokePilot-Account-Id", "account-b");
    await worker.fetch(secondAccountRequest, withoutClientSecret);
    expect(vi.mocked(handleWebPokePilotApi).mock.calls.map((call) => call[1]?.clientSecret))
      .toEqual([env.POKEPILOT_SESSION_SECRET, env.POKEPILOT_SESSION_SECRET]);
  });

  it("blocks the next request immediately after the registered key is removed", async () => {
    vi.mocked(readPersonalApiKey).mockResolvedValueOnce("personal-key-test").mockResolvedValueOnce(null);
    vi.mocked(analyzeWithOpenAiLuna).mockResolvedValueOnce({
      output: { version: 2, scope: "team", title: "Test Team", paragraphs: ["A complete analysis paragraph."], recommendations: [] },
      usage: createLunaStandardUsage(null),
      responseMetadata: { responseId: "test", serviceTier: "default", reasoningEffort: "low", promptVersion: 118 },
    });
    const first = await worker.fetch(analyzeRequest("low"), env);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, analysis: { title: "Test Team" } });
    expect(first.headers.get("set-cookie")).toBeNull();
    expect((await worker.fetch(analyzeRequest("low"), env)).status).toBe(403);
    expect(analyzeWithOpenAiLuna).toHaveBeenCalledOnce();
  });

  it("rejects a retired model without a personal key before the provider call", async () => {
    const response = await worker.fetch(analyzeRequest("low", "gpt-6-sol"), env);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_REQUEST", providerAttempted: false } });
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("rejects a retired model even with a registered key", async () => {
    vi.mocked(readPersonalApiKey).mockResolvedValue("personal-key-test");
    expect((await worker.fetch(analyzeRequest("low", "gpt-6-sol"), env)).status).toBe(400);
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });

  it("rejects unsupported models and Sol medium before the provider call", async () => {
    expect((await worker.fetch(analyzeRequest("low", "gpt-5.6-sol"), env)).status).toBe(400);
    expect((await worker.fetch(analyzeRequest("medium", "gpt-6-sol"), env)).status).toBe(400);
    expect(handleWebPokePilotApi).not.toHaveBeenCalled();
  });
});
