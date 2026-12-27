import { handleWebPokePilotApi } from "../server/webPokePilotApi.js";
import {
  createPokePilotOperationsRuntime,
  type PokePilotOperationsRuntime,
} from "../server/pokepilotOperationsRuntime.js";
import {
  AccountAuthError,
  accountUsageId,
  completeGoogleAuthorization,
  createGoogleAuthorizationResponse,
  logoutCurrentAccount,
  readAccountSession,
} from "./accountAuth.js";
import { handleAccount } from "./accountEndpoint.js";
import { emptyResponse, jsonResponse, withSessionRefresh } from "./http.js";
import { handleAccountStorage } from "./accountStorage.js";
import { handleTeamLibrary } from "./teamLibrary.js";
import type { WorkerEnvironment } from "./env.js";
import type { PokePilotOperationalEvent } from "../server/pokepilotApi.js";
import type { AnalysisPool } from "../server/analysisMetrics.js";
import { metricRoute, recordMetric, pruneMetrics } from "./metrics.js";
import { handleCachedBattleUsage } from "./battleUsage.js";
import { allowsUsageMetrics, serviceOperation, recordUsageMetric, pruneUsageMetrics, type TeamUsageOperation } from "./usageMetrics.js";

const operationsRuntimes = new WeakMap<object, Map<string, PokePilotOperationsRuntime>>();

function accountErrorResponse(error: unknown) {
  const status = error instanceof AccountAuthError ? error.status : 503;
  const code = error instanceof AccountAuthError ? error.code : "AUTH_UNAVAILABLE";
  return jsonResponse(status, { ok: false, error: { code, message: code } });
}

function gateBinding(env: WorkerEnvironment) {
  const namespace = env.POKEPILOT_ANALYSIS_GATE;
  if (!namespace) throw new Error("PokePilot analysis gate binding is missing.");
  const scope = env.POKEPILOT_ANALYSIS_GATE_SCOPE;
  if (scope !== "production" && scope !== "qa") throw new Error("PokePilot analysis gate scope is missing or invalid.");
  return { namespace, scope };
}

function getOperationsRuntime(env: WorkerEnvironment) {
  const { namespace, scope } = gateBinding(env);
  let scoped = operationsRuntimes.get(namespace);
  if (!scoped) {
    scoped = new Map();
    operationsRuntimes.set(namespace, scoped);
  }
  let runtime = scoped.get(scope);
  if (!runtime) {
    runtime = createPokePilotOperationsRuntime(namespace, `analysis-v1:${scope}`);
    scoped.set(scope, runtime);
  }
  return runtime;
}

type RequestMetrics = {
  event?: PokePilotOperationalEvent;
  teamOperation?: TeamUsageOperation;
  analysisPool?: AnalysisPool;
};

async function handleAnalyze(request: Request, env: WorkerEnvironment, metrics: RequestMetrics) {
  if (env.POKEPILOT_ANALYSIS_PAUSED === "true") {
    const response = jsonResponse(503, {
      ok: false,
      error: { code: "AI_UPSTREAM_ERROR", message: "Analysis is temporarily paused for maintenance.", providerAttempted: false },
    });
    response.headers.set("Retry-After", "30");
    return response;
  }
  const session = await readAccountSession(request, env);
  if (!session) {
    return jsonResponse(401, {
      ok: false,
      error: { code: "AUTH_REQUIRED", message: "AUTH_REQUIRED", providerAttempted: false },
    });
  }
  const expectedAccountId = request.headers.get("X-PokePilot-Account-Id");
  if (expectedAccountId !== session.account.id) {
    return jsonResponse(403, {
      ok: false,
      error: { code: "ACCOUNT_SESSION_CHANGED", message: "Account session changed.", providerAttempted: false },
    });
  }
  // Only the session identifies the owner. The request header just detects stale tabs.
  const ownerId = env.POKEPILOT_OWNER_ACCOUNT_ID?.trim();
  const isOwner = Boolean(ownerId && session.account.id === ownerId);
  // A missing owner setting cannot distinguish staff tests from member activity.
  if (ownerId && request.method === "POST" && new URL(request.url).pathname === "/api/pokepilot/analyze") {
    metrics.analysisPool = isOwner ? "owner" : "member";
  }
  const authenticatedAccountId = await accountUsageId(session.account, env);
  if (new URL(request.url).pathname === "/api/pokepilot/analysis-quota") {
    if (request.method !== "GET") return jsonResponse(405, { ok: false });
    if (!env.OPENAI_API_KEY?.trim()) return jsonResponse(503, { ok: false });
    const { namespace, scope } = gateBinding(env);
    const quota = await namespace.getByName(`analysis-v1:${scope}`).dailyQuota(authenticatedAccountId, isOwner);
    return withSessionRefresh(jsonResponse(200, { ok: true, ...quota }), session.refreshCookie);
  }
  const refreshCookie = session.refreshCookie;
  const effort = request.headers.get("X-PokePilot-Reasoning-Effort") ?? "low";
  const modelId = request.headers.get("X-PokePilot-Model") ?? "gpt-6-luna";
  if (effort !== "low") {
    return jsonResponse(400, { ok: false, error: { code: "INVALID_REQUEST", message: "Invalid reasoning effort.", providerAttempted: false } });
  }
  if (modelId !== "gpt-6-luna") {
    return jsonResponse(400, { ok: false, error: { code: "INVALID_REQUEST", message: "Invalid model selection.", providerAttempted: false } });
  }
  let operations: PokePilotOperationsRuntime["operations"];
  try {
    operations = getOperationsRuntime(env).operations;
  } catch {
    return withSessionRefresh(jsonResponse(503, {
      ok: false,
      error: { code: "AI_UPSTREAM_ERROR", message: "Analysis service is temporarily unavailable.", providerAttempted: false },
    }), refreshCookie);
  }
  const response = await handleWebPokePilotApi(request, {
    apiKey: env.OPENAI_API_KEY?.trim(),
    reasoningEffort: effort,
    modelId,
    onOperationalEvent: (event) => { metrics.event = event; },
    authenticatedAccountId,
    isOwner,
    clientSecret: env.POKEPILOT_CLIENT_SECRET?.trim() || env.POKEPILOT_SESSION_SECRET,
    operations,
    requesterIp: request.headers.get("CF-Connecting-IP") ?? undefined,
    safeguardMode: "site",
  });
  return withSessionRefresh(response, refreshCookie);
}

const router = {
  async fetch(request: Request, env: WorkerEnvironment, metrics: RequestMetrics): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/auth/google" && request.method === "GET") {
        return await createGoogleAuthorizationResponse(request, env);
      }
      if (url.pathname === "/api/auth/google/callback" && request.method === "GET") {
        return await completeGoogleAuthorization(request, env);
      }
      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        const expectedAccountId = request.headers.get("X-PokePilot-Account-Id");
        const session = await readAccountSession(request, env, { refresh: false });
        if (!session) return jsonResponse(401, { ok: false, error: { code: "AUTH_REQUIRED" } });
        if (session.account.id !== expectedAccountId) {
          return jsonResponse(403, { ok: false, error: { code: "ACCOUNT_SESSION_CHANGED" } });
        }
        const setCookie = await logoutCurrentAccount(request, env);
        return emptyResponse({ "Set-Cookie": setCookie });
      }
      if (url.pathname === "/api/pokepilot/account") return await handleAccount(request, env);
      if (url.pathname === "/api/pokepilot/team-library") {
        return await handleTeamLibrary(request, env, (operation) => { metrics.teamOperation = operation; });
      }
      if (url.pathname === "/api/pokepilot/teams") {
        return await handleAccountStorage(request, env, "teams");
      }
      if (url.pathname === "/api/pokepilot/analysis-history") {
        return await handleAccountStorage(request, env, "analysis-history");
      }
      if (url.pathname === "/api/pokepilot/preferences") {
        return await handleAccountStorage(request, env, "preferences");
      }
      if (url.pathname === "/api/pokepilot/analyze" || url.pathname === "/api/pokepilot/analysis-quota") {
        return await handleAnalyze(request, env, metrics);
      }
      if (url.pathname.startsWith("/api/battle-usage/")) return await handleCachedBattleUsage(request);
      if (url.pathname.startsWith("/api/")) {
        return jsonResponse(404, { ok: false, error: { code: "NOT_FOUND" } });
      }
      return await env.ASSETS.fetch(request);
    } catch (error) {
      return accountErrorResponse(error);
    }
  },
};

export default {
  async fetch(request: Request, env: WorkerEnvironment, ctx?: ExecutionContext): Promise<Response> {
    const started = Date.now();
    const metrics: RequestMetrics = {};
    const response = await router.fetch(request, env, metrics);
    const elapsed = Date.now() - started;
    const route = metricRoute(new URL(request.url).pathname);
    if (route && ctx && env.POKEPILOT_METRICS_ENABLED === "true") {
      ctx.waitUntil(recordMetric(env, route, response.status, elapsed, metrics.event, metrics.analysisPool));
    }
    if (ctx && env.POKEPILOT_USAGE_METRICS_ENABLED === "true" && allowsUsageMetrics(request)) {
      const operation = metrics.teamOperation ?? serviceOperation(request);
      if (operation) ctx.waitUntil(recordUsageMetric(env, operation, response.status, elapsed, metrics.analysisPool));
    }
    return response;
  },
  async scheduled(_controller: ScheduledController, env: WorkerEnvironment) {
    await pruneMetrics(env);
    await pruneUsageMetrics(env);
  },
} satisfies ExportedHandler<WorkerEnvironment>;
