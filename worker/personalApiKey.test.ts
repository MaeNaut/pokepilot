import { beforeEach, describe, expect, it, vi } from "vitest";
import { readAccountSession } from "./accountAuth";
import { handlePersonalApiKey, readPersonalApiKey } from "./personalApiKey";
import type { WorkerEnvironment } from "./env";

vi.mock("./accountAuth.js", async (original) => ({
  ...await original<typeof import("./accountAuth")>(),
  readAccountSession: vi.fn(),
}));

const rows = new Map<string, { ciphertext: string; iv: string }>();
const env = {
  POKEPILOT_SESSION_SECRET: "test-only-session-secret",
  DB: {
    prepare: (statement: string) => ({
      bind: (...args: unknown[]) => ({
        first: async () => {
          const row = rows.get(String(args[0]));
          if (statement.includes("SELECT 1 AS present")) return row ? { present: 1 } : null;
          return row ?? null;
        },
        run: async () => {
          if (statement.startsWith("DELETE")) rows.delete(String(args[0]));
          else rows.set(String(args[0]), { ciphertext: String(args[1]), iv: String(args[2]) });
          return { success: true };
        },
      }),
    }),
  },
} as unknown as WorkerEnvironment;

const endpoint = "https://pokepilot.app/api/pokepilot/personal-api-key";
const testKey = "sk-proj-test-user-key-1234567890";

function request(method: string, body?: unknown, origin = "https://pokepilot.app") {
  return new Request(endpoint, {
    method,
    headers: { Origin: origin, "Content-Type": "application/json", "X-PokePilot-Account-Id": "account-a" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

beforeEach(() => {
  rows.clear();
  vi.mocked(readAccountSession).mockReset();
  vi.mocked(readAccountSession).mockResolvedValue({ account: { id: "account-a" } });
});

describe("personal API key storage", () => {
  it("rejects non-JSON types and invalid header characters without replacing a saved key", async () => {
    await handlePersonalApiKey(request("PUT", { apiKey: testKey }), env);
    const wrongType = request("PUT", { apiKey: testKey });
    wrongType.headers.set("Content-Type", "application/jsonp");
    expect((await handlePersonalApiKey(wrongType, env)).status).toBe(415);
    for (const suffix of ["\u0000", "\u000b", "\u2028"]) {
      expect((await handlePersonalApiKey(request("PUT", { apiKey: testKey + suffix }), env)).status).toBe(400);
    }
    expect(await readPersonalApiKey("account-a", env)).toBe(testKey);
  });

  it("preserves valid Unicode envelopes within the original character limit", async () => {
    const body = { apiKey: testKey, note: "\uac00".repeat(900) };
    expect(JSON.stringify(body).length).toBeLessThan(1_024);
    expect(new TextEncoder().encode(JSON.stringify(body)).length).toBeGreaterThan(1_024);
    expect((await handlePersonalApiKey(request("PUT", body), env)).status).toBe(204);
    expect(await readPersonalApiKey("account-a", env)).toBe(testKey);
  });

  it("keeps the original key-envelope character cap after bounded byte reading", async () => {
    const response = await handlePersonalApiKey(request("PUT", { apiKey: testKey, note: "a".repeat(1_100) }), env);
    expect(response.status).toBe(413);
    expect(rows.size).toBe(0);
  });

  it("rejects a stale tab before altering the newly signed-in account's key", async () => {
    const stale = new Request(endpoint, {
      method: "PUT",
      headers: {
        Origin: "https://pokepilot.app", "Content-Type": "application/json",
        "X-PokePilot-Account-Id": "previous-account",
      },
      body: JSON.stringify({ apiKey: testKey }),
    });
    const response = await handlePersonalApiKey(stale, env);
    expect(response.status).toBe(403);
    expect((await handlePersonalApiKey(new Request(endpoint), env)).status).toBe(403);
    expect(rows.size).toBe(0);
    expect(await response.json()).toMatchObject({ error: { code: "ACCOUNT_SESSION_CHANGED" } });
  });

  it("encrypts the key for one account and never returns plaintext to the browser", async () => {
    const save = await handlePersonalApiKey(request("PUT", { apiKey: testKey }), env);
    expect(save.status).toBe(204);
    expect(rows.get("account-a")?.ciphertext).not.toContain(testKey);
    expect(await readPersonalApiKey("account-a", env)).toBe(testKey);
    expect(await readPersonalApiKey("account-b", env)).toBeNull();

    const status = await handlePersonalApiKey(request("GET"), env);
    const statusText = await status.clone().text();
    expect(await status.json()).toEqual({ hasKey: true });
    expect(statusText).not.toContain(testKey);

    rows.set("account-b", rows.get("account-a")!);
    await expect(readPersonalApiKey("account-b", env)).rejects.toThrow();

    expect((await handlePersonalApiKey(request("DELETE"), env)).status).toBe(204);
    expect(await readPersonalApiKey("account-a", env)).toBeNull();

    const replacementKey = "sk-proj-replacement-user-key-1234567890";
    expect((await handlePersonalApiKey(request("PUT", { apiKey: replacementKey }), env)).status).toBe(204);
    expect(await readPersonalApiKey("account-a", env)).toBe(replacementKey);
    await expect(readPersonalApiKey("account-b", env)).rejects.toThrow();
  });

  it("requires a session and same-origin writes", async () => {
    vi.mocked(readAccountSession).mockResolvedValueOnce(null);
    expect((await handlePersonalApiKey(request("GET"), env)).status).toBe(401);
    await expect(handlePersonalApiKey(request("PUT", { apiKey: testKey }, "https://evil.example"), env)).rejects.toMatchObject({ status: 403 });
    expect((await handlePersonalApiKey(request("PUT", { apiKey: "invalid" }), env)).status).toBe(400);
    expect(rows.size).toBe(0);
  });
});
