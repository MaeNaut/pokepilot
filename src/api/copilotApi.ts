import type {
  CopilotAnalysisRequest,
  CopilotAnalysisResponse,
  CopilotExecutionStats,
  CopilotQualityWarningCode,
} from "../utils/copilotContracts";
import { isCopilotQualityWarningCode, normalizeCopilotExecutionInfo, normalizeCopilotExecutionStats } from "../utils/copilotContracts";
import { siteAnalysisRoute } from "../utils/copilotAnalysisRoute";
import { validateCopilotModelOutput } from "../utils/copilotModelValidation";
import { requestAccountRefresh } from "./accountSessionBoundary";
import { withUsageMetricsPreference } from "../utils/usageMetrics";

type HostedAnalysisEnvelope = {
  ok?: unknown;
  analysis?: unknown;
  metadata?: {
    qualityWarnings?: unknown;
    execution?: unknown;
  };
  error?: {
    code?: unknown;
    message?: unknown;
    retryAfterSeconds?: unknown;
    providerAttempted?: unknown;
  };
};

export type CopilotAnalysisResult = {
  analysis: CopilotAnalysisResponse;
  qualityWarnings?: CopilotQualityWarningCode[];
  execution?: CopilotExecutionStats;
};

export class CopilotApiError extends Error {
  readonly code: string;
  readonly retryAfterSeconds?: number;
  readonly status: number;
  readonly providerAttempted?: false;

  constructor(
    message: string,
    code: string,
    status: number,
    retryAfterSeconds?: number,
    providerAttempted?: false,
  ) {
    super(message);
    this.name = "CopilotApiError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.providerAttempted = providerAttempted;
  }
}

async function readEnvelope(response: Response) {
  try {
    const value: unknown = await response.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid analysis envelope.");
    return value as HostedAnalysisEnvelope;
  } catch {
    throw new CopilotApiError(
      "Hosted analysis returned an unreadable response.",
      "INVALID_RESPONSE",
      response.status,
    );
  }
}

async function fetchHostedCopilotAnalysis(
  request: CopilotAnalysisRequest,
  signal?: AbortSignal,
  accountId?: string,
): Promise<CopilotAnalysisResult> {
  let response: Response;

  try {
    response = await fetch("/api/pokepilot/analyze", withUsageMetricsPreference({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-PokePilot-Reasoning-Effort": siteAnalysisRoute.reasoningEffort,
        "X-PokePilot-Model": siteAnalysisRoute.modelId,
        ...(accountId ? { "X-PokePilot-Account-Id": accountId } : {}),
      },
      body: JSON.stringify(request),
      signal,
    }));
  } catch {
    throw new CopilotApiError(
      "Unable to reach the hosted analysis server.",
      "NETWORK_ERROR",
      0,
    );
  }
  const envelope = await readEnvelope(response);
  if (signal?.aborted) throw new CopilotApiError("Analysis request was cancelled.", "REQUEST_CANCELLED", 0);
  if (envelope.error?.code === "ACCOUNT_SESSION_CHANGED") requestAccountRefresh();

  if (!response.ok || envelope.ok !== true) {
    throw new CopilotApiError(
      typeof envelope.error?.message === "string"
        ? envelope.error.message
        : "Hosted analysis is unavailable.",
      typeof envelope.error?.code === "string"
        ? envelope.error.code
        : "REQUEST_FAILED",
      response.status,
      typeof envelope.error?.retryAfterSeconds === "number"
        ? Math.max(1, Math.ceil(envelope.error.retryAfterSeconds))
        : undefined,
      envelope.error?.providerAttempted === false ? false : undefined,
    );
  }

  return readCopilotResult(request.scope, "hosted", envelope.analysis, envelope.metadata, response.status);
}

export function readCopilotResult(
  scope: CopilotAnalysisRequest["scope"],
  source: "hosted" | "chatgpt",
  analysis: unknown,
  metadata?: HostedAnalysisEnvelope["metadata"],
  status = 0,
): CopilotAnalysisResult {
  const validation = validateCopilotModelOutput(analysis);
  if (!validation.success || validation.data.scope !== scope) {
    throw new CopilotApiError(
      "Analysis returned invalid product data.",
      "INVALID_RESPONSE",
      status,
    );
  }
  const qualityWarnings = Array.isArray(metadata?.qualityWarnings)
    ? [...new Set(
        metadata.qualityWarnings.filter(
          isCopilotQualityWarningCode,
        ),
      )]
    : [];
  const execution = source === "chatgpt"
    ? normalizeCopilotExecutionStats(metadata?.execution)
    : normalizeCopilotExecutionInfo(metadata?.execution);

  return {
    analysis: {
      ...validation.data,
      source,
    },
    ...(qualityWarnings.length === 0 ? {} : { qualityWarnings }),
    ...(execution ? { execution } : {}),
  };
}

export async function requestHostedCopilotAnalysis(
  request: CopilotAnalysisRequest,
  signal?: AbortSignal,
  accountId?: string,
): Promise<CopilotAnalysisResult> {
  if (signal?.aborted) {
    throw new CopilotApiError("Analysis request was cancelled before sending.", "REQUEST_CANCELLED", 0, undefined, false);
  }
  const controller = new AbortController();
  // Includes transport and response-body reads. The server does not retry.
  const timeoutMs = 150_000;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      reject(new CopilotApiError("Timed out waiting for the analysis response.", "REQUEST_TIMEOUT", 0));
      controller.abort();
    }, timeoutMs);
    cancel = () => {
      reject(new CopilotApiError("Analysis request was cancelled.", "REQUEST_CANCELLED", 0));
      controller.abort();
    };
    signal?.addEventListener("abort", cancel, { once: true });
  });
  try {
    return await Promise.race([
      fetchHostedCopilotAnalysis(request, controller.signal, accountId),
      deadline,
    ]);
  } finally {
    clearTimeout(timeout);
    if (cancel) signal?.removeEventListener("abort", cancel);
  }
}
