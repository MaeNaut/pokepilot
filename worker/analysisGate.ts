import { DurableObject } from "cloudflare:workers";
import { SITE_ANALYSIS, reserveMicroUsd } from "../server/siteAnalysisPolicy.js";
import type { DurableObjectState } from "@cloudflare/workers-types/index";
import {
  POKEPILOT_ANALYSIS_LEASE_MS,
  POKEPILOT_CLIENT_REQUEST_LIMIT,
  POKEPILOT_IP_REQUEST_LIMIT,
  POKEPILOT_MAX_ACCOUNT_ANALYSES,
  POKEPILOT_MAX_ACTIVE_ANALYSES,
  POKEPILOT_REQUEST_WINDOW_MS,
  type PokePilotRequester,
  type PokePilotRequestAdmissionDecision,
} from "../server/pokepilotOperations.js";

const dayMs = 86_400_000;

function validateIdentity(value: string) {
  if (typeof value !== "string" || !value || value.length > 256) throw new Error("Invalid analysis identity.");
}

function validateToken(value: string) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value)) {
    throw new Error("Invalid analysis token.");
  }
}

export class PokePilotAnalysisGate extends DurableObject<unknown> {
  protected now() { return Date.now(); }

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS requests (
      token TEXT PRIMARY KEY, client TEXT NOT NULL, ip TEXT NOT NULL, at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS requests_client ON requests(client, at);
    CREATE INDEX IF NOT EXISTS requests_ip ON requests(ip, at);
    CREATE INDEX IF NOT EXISTS requests_at ON requests(at);
    CREATE TABLE IF NOT EXISTS permits (
      token TEXT PRIMARY KEY, client TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS permits_client ON permits(client);
    CREATE INDEX IF NOT EXISTS permits_expires ON permits(expires);
    CREATE TABLE IF NOT EXISTS site_calls (
      token TEXT PRIMARY KEY, client TEXT NOT NULL, at INTEGER NOT NULL,
      input_bound INTEGER NOT NULL, tokens INTEGER NOT NULL,
      micro_usd INTEGER NOT NULL, settled INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS site_calls_at ON site_calls(at);
    CREATE INDEX IF NOT EXISTS site_calls_client ON site_calls(client, at);`);
    // Preserve the original budget for every dispatch made before this upgrade.
    const columns = ctx.storage.sql.exec<{ name: string }>("PRAGMA table_info(site_calls)").toArray();
    if (!columns.some(column => column.name === "owner")) {
      ctx.storage.sql.exec("ALTER TABLE site_calls ADD COLUMN owner INTEGER NOT NULL DEFAULT 0");
    }
  }

  async admit(requester: PokePilotRequester, token: string): Promise<PokePilotRequestAdmissionDecision> {
    validateIdentity(requester.clientId);
    validateIdentity(requester.ipHash);
    validateToken(token);
    const now = this.now();
    const decision = this.ctx.storage.transactionSync((): PokePilotRequestAdmissionDecision => {
      this.prune(now);
      const existing = this.ctx.storage.sql.exec<{ client: string; ip: string }>(
        "SELECT client, ip FROM requests WHERE token = ?", token,
      ).toArray()[0];
      if (existing) {
        if (existing.client !== requester.clientId || existing.ip !== requester.ipHash) throw new Error("Analysis token owner changed.");
        return { allowed: true };
      }
      const clientRetry = this.retryAfter("client", requester.clientId, POKEPILOT_CLIENT_REQUEST_LIMIT, now);
      const ipRetry = this.retryAfter("ip", requester.ipHash, POKEPILOT_IP_REQUEST_LIMIT, now);
      if (clientRetry || ipRetry) {
        return clientRetry >= ipRetry
          ? { allowed: false, retryAfterMs: clientRetry, scope: "client" }
          : { allowed: false, retryAfterMs: ipRetry, scope: "ip" };
      }
      this.ctx.storage.sql.exec("INSERT INTO requests VALUES (?, ?, ?, ?)", token, requester.clientId, requester.ipHash, now);
      return { allowed: true };
    });
    await this.scheduleCleanup(now);
    return decision;
  }

  async acquire(requesterId: string, token: string, site = false): Promise<boolean> {
    validateIdentity(requesterId);
    validateToken(token);
    const now = this.now();
    const acquired = this.ctx.storage.transactionSync(() => {
      this.prune(now);
      const existing = this.ctx.storage.sql.exec<{ client: string }>("SELECT client FROM permits WHERE token = ?", token).toArray()[0];
      if (existing) {
        if (existing.client !== requesterId) throw new Error("Analysis token owner changed.");
        return true;
      }
      const { total, own } = this.ctx.storage.sql.exec<{ total: number; own: number }>(
        "SELECT COUNT(*) AS total, COALESCE(SUM(client = ?), 0) AS own FROM permits", requesterId,
      ).one();
      if (own >= (site ? 1 : POKEPILOT_MAX_ACCOUNT_ANALYSES) || total >= POKEPILOT_MAX_ACTIVE_ANALYSES) return false;
      this.ctx.storage.sql.exec("INSERT INTO permits VALUES (?, ?, ?)", token, requesterId, now + POKEPILOT_ANALYSIS_LEASE_MS);
      return true;
    });
    await this.scheduleCleanup(now);
    return acquired;
  }

  dailyQuota(client: string, isOwner = false) {
    validateIdentity(client);
    const now = this.now();
    const today = now - now % dayMs;
    if (isOwner === true) {
      const usage = this.ctx.storage.sql.exec<{ calls: number; usedMicroUsd: number; reservedMicroUsd: number }>(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(micro_usd), 0) AS usedMicroUsd,
          COALESCE(SUM(micro_usd) FILTER (WHERE settled = 0), 0) AS reservedMicroUsd
         FROM site_calls WHERE owner = 1 AND at >= ?`, today,
      ).one();
      return { owner: true as const, ...usage, limitMicroUsd: SITE_ANALYSIS.ownerDailyMicroUsd, resetsAt: today + dayMs };
    }
    const { calls } = this.ctx.storage.sql.exec<{ calls: number }>(
      "SELECT COUNT(*) AS calls FROM site_calls WHERE owner = 0 AND client = ? AND at >= ?", client, today,
    ).one();
    const limit = SITE_ANALYSIS.dailyCallsPerAccount;
    return { remaining: Math.max(0, limit - calls), limit, resetsAt: today + dayMs };
  }

  // Zero admits a dispatch; otherwise return the delay before retrying. The
  // day is fixed at dispatch, even if settlement arrives after UTC midnight.
  async reserveSite(client: string, token: string, inputBound: number, isOwner = false): Promise<number> {
    validateIdentity(client);
    validateToken(token);
    const policy = SITE_ANALYSIS;
    const owner = isOwner === true ? 1 : 0;
    const cooldownMs = owner ? policy.ownerCooldownMs : policy.cooldownMs;
    const dailyBudget = owner ? policy.ownerDailyMicroUsd : policy.dailyMicroUsd;
    const tokens = inputBound + policy.maxOutputTokens;
    if (!Number.isSafeInteger(inputBound) || inputBound <= 0 || tokens > policy.tokensPerMinute) {
      throw new Error("Invalid analysis size.");
    }
    const now = this.now();
    const today = now - now % dayMs;
    const sql = this.ctx.storage.sql;
    const delay = this.ctx.storage.transactionSync(() => {
      this.prune(now);
      const existing = sql.exec<{ client: string; input_bound: number; settled: number; owner: number }>(
        "SELECT client, input_bound, settled, owner FROM site_calls WHERE token = ?", token,
      ).toArray()[0];
      if (existing) {
        if (existing.client !== client || existing.owner !== owner || existing.input_bound !== inputBound || existing.settled) {
          throw new Error("Invalid repeat reservation.");
        }
        return 0;
      }
      const account = sql.exec<{ calls: number; latest: number | null }>(
        "SELECT COUNT(*) FILTER (WHERE owner = 0 AND at >= ?) AS calls, MAX(at) AS latest FROM site_calls WHERE client = ?",
        today, client,
      ).one();
      if (!owner && account.calls >= policy.dailyCallsPerAccount) return today + dayMs - now;
      if (account.latest !== null && now - account.latest < cooldownMs) {
        return account.latest + cooldownMs - now;
      }
      const minute = sql.exec<{ calls: number; tokens: number; oldest: number }>(
        "SELECT COUNT(*) AS calls, COALESCE(SUM(tokens), 0) AS tokens, MIN(at) AS oldest FROM site_calls WHERE at > ?",
        now - POKEPILOT_REQUEST_WINDOW_MS,
      ).one();
      if (minute.calls >= policy.requestsPerMinute || minute.tokens + tokens > policy.tokensPerMinute) {
        return Math.max(1, minute.oldest + POKEPILOT_REQUEST_WINDOW_MS - now);
      }
      const cost = reserveMicroUsd(inputBound);
      const { spent } = sql.exec<{ spent: number }>(
        "SELECT COALESCE(SUM(micro_usd), 0) AS spent FROM site_calls WHERE owner = ? AND at >= ?", owner, today,
      ).one();
      if (spent + cost > dailyBudget) return today + dayMs - now;
      sql.exec("INSERT INTO site_calls(token, client, at, input_bound, tokens, micro_usd, owner) VALUES (?, ?, ?, ?, ?, ?, ?)",
        token, client, now, inputBound, tokens, cost, owner);
      return 0;
    });
    await this.scheduleCleanup(now);
    return delay;
  }

  settleSite(token: string, inputTokens: number, microUsd: number): void {
    validateToken(token);
    if (![inputTokens, microUsd].every(n => Number.isSafeInteger(n) && n > 0)) {
      throw new Error("Invalid analysis usage.");
    }
    // No refund for an ambiguous failure or missing usage. Keep maximum
    // output in the minute window, even when the answer was short.
    this.ctx.storage.sql.exec(
      "UPDATE site_calls SET micro_usd = ?, tokens = ?, settled = 1 WHERE token = ? AND settled = 0",
      microUsd, inputTokens + SITE_ANALYSIS.maxOutputTokens, token,
    );
  }

  release(token: string): void {
    validateToken(token);
    this.ctx.storage.sql.exec("DELETE FROM permits WHERE token = ?", token);
  }

  async alarm(): Promise<void> {
    const now = this.now();
    this.prune(now);
    const { next } = this.ctx.storage.sql.exec<{ next: number | null }>(`SELECT MIN(expiry) AS next FROM (
      SELECT MIN(at) + ? AS expiry FROM requests UNION ALL SELECT MIN(expires) FROM permits
      UNION ALL SELECT MAX((CAST(MIN(at) / ? AS INTEGER) + 1) * ?, MIN(at) + ?) FROM site_calls
    )`, POKEPILOT_REQUEST_WINDOW_MS, dayMs, dayMs, POKEPILOT_REQUEST_WINDOW_MS).one();
    if (next !== null) await this.ctx.storage.setAlarm(Math.max(now + 1_000, next));
  }

  private prune(now: number) {
    this.ctx.storage.sql.exec("DELETE FROM requests WHERE at <= ?", now - POKEPILOT_REQUEST_WINDOW_MS);
    this.ctx.storage.sql.exec("DELETE FROM permits WHERE expires <= ?", now);
    this.ctx.storage.sql.exec("DELETE FROM site_calls WHERE at < ? AND at <= ?", now - now % dayMs, now - POKEPILOT_REQUEST_WINDOW_MS);
  }

  private retryAfter(column: "client" | "ip", identity: string, limit: number, now: number) {
    const { count, oldest } = this.ctx.storage.sql.exec<{ count: number; oldest: number | null }>(
      `SELECT COUNT(*) AS count, MIN(at) AS oldest FROM requests WHERE ${column} = ?`, identity,
    ).one();
    return count < limit ? 0 : Math.max(1, (oldest ?? now) + POKEPILOT_REQUEST_WINDOW_MS - now);
  }

  private async scheduleCleanup(now: number) {
    // Each request prunes first. After traffic stops, an alarm removes the remaining rows.
    await this.ctx.storage.setAlarm(now + POKEPILOT_REQUEST_WINDOW_MS);
  }
}
