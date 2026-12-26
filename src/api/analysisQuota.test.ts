// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { ACCOUNT_REFRESH_EVENT } from "../utils/accountCrossTab";
import { readAnalysisQuota } from "./analysisQuota";

const quota = { limit: 5, remaining: 3, resetsAt: Date.now() + 60_000 };

afterEach(() => vi.unstubAllGlobals());

it("requests a fresh quota for the displayed account and returns only the allowance", async () => {
  const fetchQuota = vi.fn().mockResolvedValue(Response.json({ ok: true, ...quota }));
  vi.stubGlobal("fetch", fetchQuota);
  await expect(readAnalysisQuota("current", new AbortController().signal)).resolves.toEqual(quota);
  expect(fetchQuota).toHaveBeenCalledExactlyOnceWith("/api/pokepilot/analysis-quota", expect.objectContaining({
    cache: "no-store", headers: { "X-PokePilot-Account-Id": "current" },
  }));
});

it.each([401, 403])("refreshes a missing or changed session on %i", async (status) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
    error: { code: status === 403 ? "ACCOUNT_SESSION_CHANGED" : "AUTH_REQUIRED" },
  }, { status })));
  const refresh = vi.fn();
  window.addEventListener(ACCOUNT_REFRESH_EVENT, refresh, { once: true });
  await expect(readAnalysisQuota("old", new AbortController().signal)).rejects.toThrow(
    status === 403 ? "ACCOUNT_SESSION_CHANGED" : "QUOTA_UNAVAILABLE",
  );
  expect(refresh).toHaveBeenCalledOnce();
});

it.each([-1, 6, 0.5, "5"])("rejects invalid remaining allowance %j", async (remaining) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...quota, remaining })));
  await expect(readAnalysisQuota("current", new AbortController().signal)).rejects.toThrow("INVALID_QUOTA");
});

it("parses owner usage without extra fields and rejects inconsistent reservations", async () => {
  const usage = {
    owner: true, calls: 7, usedMicroUsd: 12_345, reservedMicroUsd: 3_000,
    limitMicroUsd: 1_000_000, resetsAt: quota.resetsAt,
  };
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ ...usage, remaining: 5 }))
    .mockResolvedValueOnce(Response.json({ ...usage, reservedMicroUsd: 12_346 })));
  const signal = new AbortController().signal;
  await expect(readAnalysisQuota("owner", signal)).resolves.toEqual(usage);
  await expect(readAnalysisQuota("owner", signal)).rejects.toThrow("INVALID_QUOTA");
});
