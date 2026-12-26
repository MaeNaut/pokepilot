import type { PokePilotOperationalEvent, PokePilotValidationReview } from "./pokepilotApi.js";

// SDK errors can include request data, credentials and arbitrary nested causes.
// Only emit known fields; do not try to redact free-form provider messages.
export function summarizeUpstreamError(error: unknown) {
  const status = typeof error === "object" && error !== null && "status" in error
    ? error.status : undefined;
  if (typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599) {
    return { kind: "http", status };
  }
  if (error instanceof Error && (error.name === "AbortError" || error.name === "APIConnectionTimeoutError")) {
    return { kind: "cancelled-or-timeout" };
  }
  return { kind: "internal" };
}

export function logOperationalEvent(event: PokePilotOperationalEvent) {
  console.info("[PokePilot API] Analysis finished.", {
    type: event.type,
    scope: event.scope,
    model: event.modelId,
    effort: event.reasoningEffort,
    ...(event.type === "analysis" ? { cacheStatus: event.cacheStatus, durationMs: event.durationMs } : {}),
  });
}

export function logValidationReview(review: PokePilotValidationReview) {
  if (review.qualityWarnings.length || review.auditNormalized || review.rawAuditErrorCount) {
    console.warn("[PokePilot API] Analysis validation review.", {
      scope: review.scope,
      warningCount: review.qualityWarnings.length,
      auditNormalized: review.auditNormalized,
      rawAuditErrorCount: review.rawAuditErrorCount,
      auditErrorCount: review.auditErrorCount,
    });
  }
}
