import { CopilotApiError, readCopilotResult, requestHostedCopilotAnalysis } from "../api/copilotApi";
import type { CopilotAnalysisRequest, CopilotAnalysisResponse } from "./copilotContracts";
import {
  checkPlanAccess, siteAnalysisRoute,
  type AnalysisRoute, type ChatGPTChoice, type ChatGPTConnection, type PlanFailure,
} from "./copilotAnalysisRoute";

const planErrors: Record<PlanFailure, string> = {
  "identity-only": "PLAN_PERMISSION_REQUIRED",
  expired: "PLAN_EXPIRED",
  limited: "PLAN_LIMIT",
  unsupported: "AI_MODEL_UNAVAILABLE",
  failed: "AI_UPSTREAM_ERROR",
};

function planError(reason: PlanFailure, attempted?: false) {
  const code = Object.prototype.hasOwnProperty.call(planErrors, reason) ? planErrors[reason] : planErrors.failed;
  return new CopilotApiError("ChatGPT plan analysis unavailable.", code, 0, undefined, attempted);
}

async function requestPlanAnalysis(
  request: CopilotAnalysisRequest, accountId: string | undefined,
  choice: ChatGPTChoice, connection?: ChatGPTConnection,
) {
  const grant = checkPlanAccess(accountId, connection, choice);
  if (typeof grant === "string") throw planError(grant, false);

  // No credentials or raw provider errors enter the hosted API, UI or history.
  let revoke: (() => void) | undefined;
  const revoked = new Promise<never>((_, reject) => {
    revoke = () => reject(planError("expired"));
    grant.signal.addEventListener("abort", revoke, { once: true });
  });
  let result;
  try {
    result = await Promise.race([grant.analyze(request, choice), revoked]);
  } catch {
    throw planError(grant.signal.aborted ? "expired" : "failed");
  } finally {
    if (revoke) grant.signal.removeEventListener("abort", revoke);
  }
  if (grant.signal.aborted) throw planError("expired");
  if (result?.ok !== true) throw planError(result?.reason ?? "failed");
  return readCopilotResult(request.scope, "chatgpt", result.analysis, result);
}

function requestAnalysis(
  request: CopilotAnalysisRequest, accountId: string | undefined,
  route: AnalysisRoute, connection?: ChatGPTConnection,
) {
  if (route.funding === "chatgpt") return requestPlanAnalysis(request, accountId, route, connection);
  if (route.funding !== "site" || route.modelId !== siteAnalysisRoute.modelId ||
      route.reasoningEffort !== siteAnalysisRoute.reasoningEffort) {
    throw new CopilotApiError("Invalid analysis selection.", "INVALID_REQUEST", 0, undefined, false);
  }
  return requestHostedCopilotAnalysis(request, undefined, accountId);
}

export async function executeCopilotAnalysis(
  request: CopilotAnalysisRequest,
  accountId?: string,
  route: AnalysisRoute = siteAnalysisRoute,
  connection?: ChatGPTConnection,
) {
  const result = await requestAnalysis(request, accountId, route, connection);
  let nextResponse: CopilotAnalysisResponse = result.qualityWarnings?.length
    ? {
        ...result.analysis,
        qualityWarnings: result.qualityWarnings,
      }
    : result.analysis;

  if (
    (request.scope === "optimization" || request.scope === "matchup") &&
    request.optimization
  ) {
    const selectedCandidateIds = new Set(
      nextResponse.recommendations.map((recommendation) => recommendation.id),
    );
    nextResponse = {
      ...nextResponse,
      optimizationCandidates: request.optimization.candidates.filter(
        (candidate) => candidate.id === "set-current" || selectedCandidateIds.has(candidate.id),
      ),
    };
  }

  return {
    response: nextResponse,
    ...(result.execution ? { execution: result.execution } : {}),
    usedFallback: false,
    fallbackReason: undefined,
  };
}
