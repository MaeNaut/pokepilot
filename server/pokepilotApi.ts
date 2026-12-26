import type { CopilotModelOutput } from "../src/utils/copilotModelTypes.js";
import type {
  CopilotAnalysisScope,
  CopilotExecutionInfo,
  CopilotQualityWarningCode,
} from "../src/utils/copilotContracts.js";
import { getCopilotAnalysisCacheFingerprint } from "../src/utils/copilotRequestFingerprint.js";
import { validateCopilotAnalysisRequest } from "../src/utils/copilotRequestContract.js";
import {
  analyzeWithOpenAiLuna,
  prepareSitePrompt,
  LunaStructuredOutputError,
  OPENAI_LUNA_MODEL_ID,
  POKEPILOT_AI_DEFAULT_REASONING_EFFORT,
  POKEPILOT_AI_PROMPT_VERSION,
  type LunaAnalysisResult,
  type LunaReasoningEffort,
  type LunaUsage,
  type PokePilotEvaluationModel,
} from "./openAiLuna.js";
import { SiteLimitError } from "./siteAnalysisPolicy.js";
import {
  createPokePilotAnalysisCacheKey,
  getPokePilotSafeguardConfig,
  POKEPILOT_ANALYSIS_LEASE_MS,
  POKEPILOT_MAX_ACCOUNT_ANALYSES,
  POKEPILOT_MAX_ACTIVE_ANALYSES,
  POKEPILOT_MAX_SHARED_WAITERS,
  POKEPILOT_MAX_TOTAL_SHARED_WAITERS,
  POKEPILOT_SHARED_WAITER_TIMEOUT_MS,
  PokePilotCapacityError,
  type PokePilotOperations,
  type PokePilotRequester,
  type PokePilotSafeguardMode,
} from "./pokepilotOperations.js";
import {
  reviewHostedCopilotAnalysis,
  type ReviewedHostedCopilotAnalysis,
} from "./pokepilotAnalysisValidation.js";

export const POKEPILOT_API_MAX_BODY_BYTES = 512_000;

class AnalysisExecutionFailure extends Error {
  constructor(readonly original: unknown) {
    super("Analysis execution failed.");
  }
}
export type PokePilotHostedModel = Extract<PokePilotEvaluationModel, "gpt-6-luna">;

export type PokePilotApiErrorCode =
  | "METHOD_NOT_ALLOWED"
  | "INVALID_JSON"
  | "PAYLOAD_TOO_LARGE"
  | "INVALID_REQUEST"
  | "AI_NOT_CONFIGURED"
  | "AI_RATE_LIMITED"
  | "AI_INVALID_RESPONSE"
  | "AI_UPSTREAM_ERROR"
  | "AI_QUOTA_EXCEEDED"
  | "AI_MODEL_UNAVAILABLE";

export type PokePilotApiResponse =
  | {
      ok: true;
      analysis: CopilotModelOutput;
      metadata: {
        cacheStatus: "hit" | "miss" | "shared";
        model: PokePilotHostedModel;
        promptVersion: number;
        execution?: CopilotExecutionInfo;
      };
    }
  | {
      ok: false;
      error: {
        code: PokePilotApiErrorCode;
        message: string;
        retryAfterSeconds?: number;
        providerAttempted?: false;
      };
    };

export type PokePilotApiResult = {
  status: number;
  body: PokePilotApiResponse;
};

type AnalyzeRequest = (
  request: Parameters<typeof analyzeWithOpenAiLuna>[0],
) => Promise<LunaAnalysisResult>;

type HandlePokePilotAnalysisOptions = {
  analyze?: AnalyzeRequest;
  apiKey?: string;
  reasoningEffort?: Extract<LunaReasoningEffort, "low" | "medium">;
  modelId?: PokePilotHostedModel;
  authenticatedAccountId?: string;
  clock?: () => number;
  onUpstreamError?: (error: unknown) => void;
  onQualityWarning?: (warnings: CopilotQualityWarningCode[]) => void;
  onValidationReview?: (review: PokePilotValidationReview) => void;
  onOperationalEvent?: (event: PokePilotOperationalEvent) => void;
  operations?: PokePilotOperations;
  requester?: PokePilotRequester;
  safeguardMode?: PokePilotSafeguardMode;
};

export type PokePilotValidationReview = {
  requestKey: string;
  scope: CopilotAnalysisScope;
  rawAuditErrorCount: number;
  auditErrorCount: number;
  auditNormalized: boolean;
  suppliedRecommendations: number;
  retainedRecommendations: number;
  qualityWarnings: CopilotQualityWarningCode[];
  proseVerified: false;
};

export type PokePilotOperationalEvent =
  | {
      type: "analysis";
      reasoningEffort?: "low" | "medium";
      modelId?: PokePilotHostedModel;
      cacheStatus: "hit" | "miss" | "shared";
      cachedInputTokens?: number;
      cacheWriteTokens?: number;
      costUsd?: number;
      durationMs: number;
      inputTokens?: number;
      outputTokens?: number;
      requestKey: string;
      safeguardMode: PokePilotSafeguardMode;
      scope: CopilotAnalysisScope;
      totalTokens?: number;
    }
  | {
      type: "analysis-failure";
      reasoningEffort: "low" | "medium";
      modelId?: PokePilotHostedModel;
      requestKey: string;
      safeguardMode: PokePilotSafeguardMode;
      scope: CopilotAnalysisScope;
      usage: LunaUsage;
    };

type HostedAnalysisExecution =
  | {
      kind: "completed";
      analysis: CopilotModelOutput;
      qualityWarnings: CopilotQualityWarningCode[];
      result: LunaAnalysisResult;
    };

function errorResult(
  status: number,
  code: PokePilotApiErrorCode,
  message: string,
  retryAfterSeconds?: number,
  providerAttempted?: false,
): PokePilotApiResult {
  return {
    status,
    body: {
      ok: false,
      error: {
        code,
        message,
        ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
        ...(providerAttempted === undefined ? {} : { providerAttempted }),
      },
    },
  };
}

function successResult(
  analysis: CopilotModelOutput,
  cacheStatus: "hit" | "miss" | "shared",
  modelId: PokePilotHostedModel,
  execution?: CopilotExecutionInfo,
): PokePilotApiResult {
  return {
    status: 200,
    body: {
      ok: true,
      analysis,
      metadata: {
        cacheStatus,
        model: modelId,
        promptVersion: POKEPILOT_AI_PROMPT_VERSION,
        ...(execution ? { execution } : {}),
      },
    },
  };
}

function addQualityWarning(
  reviewed: ReviewedHostedCopilotAnalysis,
  warning: CopilotQualityWarningCode,
): ReviewedHostedCopilotAnalysis {
  return reviewed.qualityWarnings.includes(warning)
    ? reviewed
    : {
        ...reviewed,
        qualityWarnings: [...reviewed.qualityWarnings, warning],
      };
}

function getUpstreamStatus(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }

  return null;
}

function getUpstreamIdentifiers(error: unknown): string[] {
  if (!error || typeof error !== "object") return [];
  const outer = error as Record<string, unknown>;
  const inner = outer.error && typeof outer.error === "object"
    ? outer.error as Record<string, unknown> : {};
  return [outer.code, outer.type, inner.code, inner.type]
    .filter((value): value is string => typeof value === "string");
}

function isInvalidResponseError(error: unknown) {
  if (error instanceof LunaStructuredOutputError) return true;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "AI_INVALID_RESPONSE"
  );
}

function reportDiagnostic<T>(callback: ((value: T) => unknown) | undefined, value: T) {
  try {
    void Promise.resolve(callback?.(value)).catch(() => {});
  } catch {
    // Diagnostic sinks must never change an analysis response.
  }
}

export async function handlePokePilotAnalysis(
  value: unknown,
  {
    analyze,
    apiKey,
    reasoningEffort = POKEPILOT_AI_DEFAULT_REASONING_EFFORT,
    modelId = OPENAI_LUNA_MODEL_ID,
    authenticatedAccountId,
    clock = Date.now,
    onOperationalEvent,
    onUpstreamError,
    onQualityWarning,
    onValidationReview,
    operations,
    requester,
    safeguardMode = "enforced",
  }: HandlePokePilotAnalysisOptions = {},
): Promise<PokePilotApiResult> {
  const requestValidation = validateCopilotAnalysisRequest(value);
  const site = safeguardMode === "site";
  if (site && (!authenticatedAccountId || requester?.clientId !== authenticatedAccountId || !operations?.reserveSite ||
    modelId !== OPENAI_LUNA_MODEL_ID || reasoningEffort !== "low")) {
    return errorResult(503, "AI_NOT_CONFIGURED", "Site analysis is unavailable.", undefined, false);
  }
  if (!requestValidation.success) {
    return errorResult(
      400,
      "INVALID_REQUEST",
      requestValidation.errors.join(" "),
      undefined,
      false,
    );
  }

  if (modelId !== OPENAI_LUNA_MODEL_ID) {
    return errorResult(400, "INVALID_REQUEST", "Unsupported model.", undefined, false);
  }

  if (!analyze && !apiKey) {
    return errorResult(
      503,
      "AI_NOT_CONFIGURED",
      "Hosted analysis is not configured.",
      undefined,
      false,
    );
  }

  const requestKey = createPokePilotAnalysisCacheKey(
    {
      cacheVersion: 3,
      fingerprint: getCopilotAnalysisCacheFingerprint(requestValidation.data),
      locale: requestValidation.data.locale,
    },
    modelId,
    POKEPILOT_AI_PROMPT_VERSION,
    reasoningEffort,
  );
  const publicRequestKey = requestKey.slice(0, 12);
  const operationsKey = `${safeguardMode}:${authenticatedAccountId ?? "site"}:${requestKey}`;
  const safeguardConfig = getPokePilotSafeguardConfig(safeguardMode);
  const startedAt = clock();
  let attemptedUsage: LunaUsage | undefined;
  let providerAttempted = false;

  try {
    if (
      operations &&
      requester &&
      safeguardConfig.requestRateLimitEnabled
    ) {
      const admission = await operations.admitRequest(requester, startedAt);
      if (!admission.allowed) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil(admission.retryAfterMs / 1_000),
        );
        return errorResult(
          429,
          "AI_RATE_LIMITED",
          "Request rate limit is active.",
          retryAfterSeconds,
          false,
        );
      }
    }

    const cachedAnalysis = safeguardConfig.cacheEnabled
      ? await operations?.getCached<ReviewedHostedCopilotAnalysis>(
          operationsKey,
          startedAt,
        )
      : null;

    if (cachedAnalysis) {
      reportDiagnostic(onOperationalEvent, {
        type: "analysis",
        modelId,
        reasoningEffort: reasoningEffort === "medium" ? "medium" : "low",
        cacheStatus: "hit",
        durationMs: Math.max(0, clock() - startedAt),
        requestKey: publicRequestKey,
        safeguardMode,
        scope: requestValidation.data.scope,
      });
      return successResult(cachedAnalysis.analysis, "hit", modelId);
    }

    const performAnalysis = async (prepared?: ReturnType<typeof prepareSitePrompt>): Promise<HostedAnalysisExecution> => {
      const controller = new AbortController();
      // SDK per-attempt timeouts end at headers; keep body reads bounded too.
      const timeout = safeguardConfig.requestRateLimitEnabled ? setTimeout(
        () => controller.abort(), reasoningEffort === "medium" ? 390_000 : 140_000,
      ) : undefined;
      let result: LunaAnalysisResult;
      try {
        result = analyze
          ? await analyze(requestValidation.data)
          : await analyzeWithOpenAiLuna(requestValidation.data, {
              apiKey, modelId, cacheNamespace: "production", reasoningEffort,
              ...(prepared ? { preparedPrompt: prepared.prompt, maxRetries: 0 } : {}),
              safetyIdentifier: requester?.clientId, signal: controller.signal,
            });
      } finally {
        clearTimeout(timeout);
      }
      attemptedUsage = result.usage;
      let reviewed = reviewHostedCopilotAnalysis(result.output, requestValidation.data);
      if (safeguardConfig.cacheEnabled) {
        try {
          await operations?.setCached(operationsKey, reviewed, clock());
        } catch (error) {
          reportDiagnostic(onUpstreamError, error);
          reviewed = addQualityWarning(reviewed, "service-degraded");
        }
      }
      if (reviewed.qualityWarnings.length) {
        reportDiagnostic(onQualityWarning, reviewed.qualityWarnings);
      }
      const { diagnostics } = reviewed;
      reportDiagnostic(onValidationReview, {
        requestKey: publicRequestKey,
        scope: requestValidation.data.scope,
        rawAuditErrorCount: diagnostics.rawAuditErrors.length,
        auditErrorCount: diagnostics.auditErrors.length,
        auditNormalized: diagnostics.auditNormalized,
        suppliedRecommendations: diagnostics.suppliedRecommendations,
        retainedRecommendations: diagnostics.retainedRecommendations,
        qualityWarnings: reviewed.qualityWarnings,
        proseVerified: false,
      });
      return { kind: "completed", analysis: reviewed.analysis, qualityWarnings: reviewed.qualityWarnings, result };
    };
    const runAnalysis = async () => {
      // Only the cache-miss leader reserves a dispatch, after acquiring capacity.
      const prepared = site ? prepareSitePrompt(requestValidation.data) : undefined;
      const settle = prepared && requester && operations?.reserveSite
        ? await operations.reserveSite(requester.clientId, prepared.inputBound, requester.isOwner === true)
        : undefined;
      if (site && !settle) throw new Error("Missing site reservation.");
      providerAttempted = true;
      try {
        return await performAnalysis(prepared);
      } catch (error) {
        if (error instanceof LunaStructuredOutputError) attemptedUsage = error.usage;
        // Followers also need to distinguish provider errors from pre-call failures.
        throw new AnalysisExecutionFailure(error);
      } finally {
        if (settle && attemptedUsage && attemptedUsage.inputTokens > 0 &&
          Number.isFinite(attemptedUsage.costUsd) && attemptedUsage.costUsd > 0) {
          try {
            await settle(attemptedUsage.inputTokens, Math.ceil(attemptedUsage.costUsd * 1_000_000));
          } catch {
            // The reservation remains charged. Do not discard an already paid result.
            console.warn("[PokePilot API] Site analysis settlement unavailable.");
          }
        }
      }
    };
    const execution = operations
      ? await operations.runOnce(operationsKey, runAnalysis, {
          capacity: safeguardConfig.requestRateLimitEnabled && requester ? {
            requesterId: requester.clientId,
            maxPerRequester: site ? 1 : POKEPILOT_MAX_ACCOUNT_ANALYSES,
            maxTotal: POKEPILOT_MAX_ACTIVE_ANALYSES,
            leaseMs: POKEPILOT_ANALYSIS_LEASE_MS,
          } : undefined,
          maxTotalWaiters: POKEPILOT_MAX_TOTAL_SHARED_WAITERS,
          maxWaiters: POKEPILOT_MAX_SHARED_WAITERS,
          waitTimeoutMs: POKEPILOT_SHARED_WAITER_TIMEOUT_MS,
        })
      : { shared: false, value: await runAnalysis() };

    const completed = execution.value;

    if (execution.shared) {
      reportDiagnostic(onOperationalEvent, {
        type: "analysis",
        modelId,
        reasoningEffort: reasoningEffort === "medium" ? "medium" : "low",
        cacheStatus: "shared",
        durationMs: Math.max(0, clock() - startedAt),
        requestKey: publicRequestKey,
        safeguardMode,
        scope: requestValidation.data.scope,
      });
      return successResult(completed.analysis, "shared", modelId);
    }

    reportDiagnostic(onOperationalEvent, {
      type: "analysis",
      modelId,
      reasoningEffort: reasoningEffort === "medium" ? "medium" : "low",
      cacheStatus: "miss",
      cachedInputTokens: completed.result.usage.cachedInputTokens,
      cacheWriteTokens: completed.result.usage.cacheWriteTokens,
      costUsd: completed.result.usage.costUsd,
      durationMs: Math.max(0, clock() - startedAt),
      inputTokens: completed.result.usage.inputTokens,
      outputTokens: completed.result.usage.outputTokens,
      requestKey: publicRequestKey,
      safeguardMode,
      scope: requestValidation.data.scope,
      totalTokens: completed.result.usage.totalTokens,
    });
    return successResult(
      completed.analysis,
      "miss",
      modelId,
      completed.result.usage.totalTokens > 0
        ? {
            durationMs: Math.max(0, clock() - startedAt),
            totalTokens: completed.result.usage.totalTokens,
            estimatedCostUsd: completed.result.usage.costUsd,
          }
        : undefined,
    );
  } catch (caughtError) {
    const executionFailure = caughtError instanceof AnalysisExecutionFailure;
    const error = caughtError instanceof AnalysisExecutionFailure ? caughtError.original : caughtError;
    const usage = error instanceof LunaStructuredOutputError
      ? error.usage
      : attemptedUsage;
    if (usage && providerAttempted) {
      reportDiagnostic(onOperationalEvent, {
        type: "analysis-failure",
        modelId,
        reasoningEffort: reasoningEffort === "medium" ? "medium" : "low",
        requestKey: publicRequestKey,
        safeguardMode,
        scope: requestValidation.data.scope,
        usage,
      });
    }
    if (error instanceof SiteLimitError && !executionFailure) {
      return errorResult(429, "AI_RATE_LIMITED", "Site analysis limit reached.",
        Math.ceil(error.retryAfterMs / 1_000), false);
    }
    if (error instanceof PokePilotCapacityError && !executionFailure) {
      return errorResult(
        429,
        "AI_RATE_LIMITED",
        "Too many analyses are already in progress.",
        5,
        false,
      );
    }

    reportDiagnostic(onUpstreamError, error);

    if (!providerAttempted && !executionFailure) {
      return errorResult(502, "AI_UPSTREAM_ERROR", "Analysis safeguards are temporarily unavailable.", undefined, false);
    }

    if (isInvalidResponseError(error)) {
      return errorResult(
        502,
        "AI_INVALID_RESPONSE",
        "Hosted analysis returned an invalid response.",
      );
    }

    const identifiers = getUpstreamIdentifiers(error);
    if (identifiers.some((code) => ["insufficient_quota", "billing_hard_limit_reached", "billing_not_active", "organization_spend_limit_exceeded", "project_spend_limit_exceeded", "organization_usage_limit_exceeded"].includes(code))) {
      return errorResult(429, "AI_QUOTA_EXCEEDED", "Analysis capacity is unavailable. Please try again later.");
    }
    if (identifiers.includes("model_not_found")) {
      return errorResult(403, "AI_MODEL_UNAVAILABLE", "The selected model is unavailable or not accessible to this project.");
    }
    if (getUpstreamStatus(error) === 429) {
      return errorResult(
        429,
        "AI_RATE_LIMITED",
        "Hosted analysis is temporarily rate limited.",
      );
    }

    return errorResult(
      502,
      "AI_UPSTREAM_ERROR",
      "Hosted analysis is temporarily unavailable.",
    );
  }
}
