import { afterEach, describe, expect, it, vi } from "vitest";
import { validRequest } from "../src/test/fixtures/teamAnalysisRequest";
import { handleWebPokePilotApi } from "./webPokePilotApi";
import {
  createSignedPokePilotClientToken,
  POKEPILOT_CLIENT_COOKIE,
} from "./pokepilotIdentity";
import { InMemoryPokePilotOperations } from "./pokepilotOperations";
import { POKEPILOT_API_MAX_BODY_BYTES } from "./pokepilotApi";
import { logValidationReview, summarizeUpstreamError } from "./analysisDiagnostics";
import { analyzeWithOpenAiLuna } from "./openAiLuna";

function createRequest(
  headers: Record<string, string> = {},
  body: unknown = validRequest,
) {
  return new Request("https://pokepilot.example/api/pokepilot/analyze", {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
    method: "POST",
  });
}

describe("PokePilot web API boundary", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("does not fall back to an ambient key or a supplied site key for personal billing", async () => {
    vi.stubEnv("OPENAI_API_KEY", "ambient-test-key");
    vi.stubEnv("OPENAI_ADMIN_KEY", "ambient-admin-test-key");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const response = await handleWebPokePilotApi(createRequest({ origin: "https://pokepilot.example" }), {
      apiKey: "explicit-site-key", billingSource: "personal", clientSecret: "test-secret",
      operations: new InMemoryPokePilotOperations(),
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "PERSONAL_KEY_REQUIRED", providerAttempted: false } });
    await expect(analyzeWithOpenAiLuna(validRequest, { maxRetries: 0 })).rejects.toThrow(/credentials/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("pins hosted requests to OpenAI and excludes private data from diagnostics", async () => {
    vi.stubEnv("OPENAI_BASE_URL", "https://local-proxy.example");
    vi.stubEnv("OPENAI_PROJECT_ID", "private-test-project");
    vi.stubEnv("OPENAI_LOG", "debug");
    const logs = (["debug", "info", "warn", "error"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}));
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockResolvedValue(Response.json({
      error: { message: "private-test-message", code: "private-test-code" },
    }, { status: 401, headers: { "x-request-id": "private-test-request" } }));
    vi.stubGlobal("fetch", fetch);
    const result = await handleWebPokePilotApi(createRequest(), {
      apiKey: "private-test-key", clientSecret: "test-secret",
      operations: new InMemoryPokePilotOperations(),
    });
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe("https://api.openai.com/v1/responses");
    expect(init.redirect).toBe("manual");
    expect(new Headers(init.headers).has("OpenAI-Project")).toBe(false);
    expect(result.status).toBe(502);
    expect(await result.text()).not.toContain("private-test-");
    expect(logs[3]).toHaveBeenCalledWith("[PokePilot API] Hosted analysis failed.", { kind: "http", status: 401 });
    logValidationReview({
      requestKey: "private-test-request", scope: "team", rawAuditErrorCount: 1,
      auditErrorCount: 0, auditNormalized: true, suppliedRecommendations: 0,
      retainedRecommendations: 0, qualityWarnings: [], proseVerified: false,
    });
    expect(JSON.stringify(logs.map((log) => log.mock.calls))).not.toMatch(/private-test-|Test Team/);
  });

  it("never serializes provider messages, nested causes, or arbitrary thrown values", () => {
    const error = Object.assign(new Error("private", { cause: { authorization: "private" } }), {
      name: "private", status: 403, code: "private", type: "private", request_id: "private",
    });
    expect(summarizeUpstreamError(error)).toEqual({ kind: "http", status: 403 });
    expect(summarizeUpstreamError("private")).toEqual({ kind: "internal" });
    expect(summarizeUpstreamError({ status: "private" })).toEqual({ kind: "internal" });
  });

  it.each([true, false])("rejects expanded payload overflow with content-length=%s", async (withLength) => {
    const body = JSON.stringify({ padding: "x".repeat(POKEPILOT_API_MAX_BODY_BYTES) });
    const response = await handleWebPokePilotApi(new Request("https://pokepilot.example/api/pokepilot/analyze", {
      method: "POST", body,
      headers: { "content-type": "application/json", ...(withLength ? { "content-length": String(body.length) } : {}) },
    }));
    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toMatchObject({ error: { providerAttempted: false } });
  });

  it("accepts transport payloads above the previous cap without calling the provider", async () => {
    const body = JSON.stringify(validRequest) + " ".repeat(300_000);
    const response = await handleWebPokePilotApi(new Request("https://pokepilot.example/api/pokepilot/analyze", {
      method: "POST", body, headers: { "content-type": "application/json" },
    }), { apiKey: "", clientSecret: "test-secret", onOperationalEvent: vi.fn() });
    expect(response.status).toBe(503);
  });
  it("rejects cross-origin browser requests before resolving a requester", async () => {
    const response = await handleWebPokePilotApi(
      createRequest({ origin: "https://attacker.example" }),
      { apiKey: "unused-test-key", clientSecret: "test-secret" },
    );

    expect(response.status).toBe(403);
    expect(response.headers.has("set-cookie")).toBe(false);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_REQUEST" },
    });
  });

  it("requires JSON requests", async () => {
    const response = await handleWebPokePilotApi(
      createRequest({ "content-type": "text/plain" }),
      { apiKey: "unused-test-key", clientSecret: "test-secret" },
    );

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_REQUEST" },
    });
  });

  it("issues an HttpOnly secure signed anonymous-client cookie", async () => {
    const response = await handleWebPokePilotApi(createRequest(), {
      apiKey: "",
      clientSecret: "test-secret",
      onOperationalEvent: vi.fn(),
    });

    expect(response.status).toBe(503);
    expect(response.headers.get("set-cookie")).toEqual(
      expect.stringContaining(`${POKEPILOT_CLIENT_COOKIE}=`),
    );
    expect(response.headers.get("set-cookie")).toEqual(
      expect.stringContaining("HttpOnly; SameSite=Lax; Secure"),
    );
  });

  it("returns Retry-After when the request admission limit is reached", async () => {
    const operations = new InMemoryPokePilotOperations();
    const clientId = "client-a";
    const secret = "test-secret";
    const requester = { clientId, ipHash: "preload-ip" };
    for (let index = 0; index < 20; index += 1) {
      operations.admitRequest(requester, 0);
    }
    const token = createSignedPokePilotClientToken(clientId, secret);
    const response = await handleWebPokePilotApi(
      createRequest({ cookie: `${POKEPILOT_CLIENT_COOKIE}=${token}` }),
      {
        apiKey: "unused-test-key",
        clientSecret: secret,
        clock: () => 0,
        onOperationalEvent: vi.fn(),
        operations,
        requesterIp: "127.0.0.1",
      },
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: {
        code: "AI_RATE_LIMITED",
        retryAfterSeconds: 60,
      },
    });
  });
});
