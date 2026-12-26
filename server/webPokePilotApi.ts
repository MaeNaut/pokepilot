import {
  handlePokePilotAnalysis,
  POKEPILOT_API_MAX_BODY_BYTES,
  type PokePilotApiResponse,
  type PokePilotOperationalEvent,
  type PokePilotHostedModel,
} from "./pokepilotApi.js";
import {
  resolvePokePilotClientSecret,
  resolvePokePilotIdentity,
} from "./pokepilotIdentity.js";
import {
  type PokePilotOperations,
  type PokePilotSafeguardMode,
} from "./pokepilotOperations.js";
import { getDefaultPokePilotOperationsRuntime } from "./pokepilotOperationsRuntime.js";
import { logOperationalEvent, logValidationReview, summarizeUpstreamError } from "./analysisDiagnostics.js";
import { readBoundedRequestJson } from "./requestBody.js";

type WebPokePilotApiOptions = {
  authenticatedAccountId?: string;
  apiKey?: string;
  loadPersonalKey?: () => Promise<string | null>;
  reasoningEffort?: "low" | "medium";
  modelId?: PokePilotHostedModel;
  billingSource?: "site" | "personal";
  billingIdentity?: string;
  clientSecret?: string;
  clock?: () => number;
  onOperationalEvent?: (event: PokePilotOperationalEvent) => void;
  operations?: PokePilotOperations;
  requesterIp?: string;
  safeguardMode?: PokePilotSafeguardMode;
};

function jsonResponse(
  status: number,
  body: PokePilotApiResponse,
  additionalHeaders: HeadersInit = {},
) {
  const headers = new Headers(additionalHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  if (!body.ok && body.error.retryAfterSeconds) {
    headers.set("Retry-After", String(body.error.retryAfterSeconds));
  }

  return new Response(JSON.stringify(body), { headers, status });
}

function hasJsonContentType(request: Request) {
  return (
    request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() ===
    "application/json"
  );
}

export async function handleWebPokePilotApi(
  request: Request,
  options: WebPokePilotApiOptions = {},
) {
  if (request.method !== "POST") {
    return jsonResponse(
      405,
      {
        ok: false,
        error: {
          code: "METHOD_NOT_ALLOWED",
          message: "Only POST requests are supported.",
          providerAttempted: false,
        },
      },
      { Allow: "POST" },
    );
  }

  const origin = request.headers.get("origin");
  if ((origin !== null || options.billingSource === "personal") && origin !== new URL(request.url).origin) {
    return jsonResponse(403, {
      ok: false,
      error: {
        code: "INVALID_REQUEST",
        message: "Cross-origin analysis requests are not supported.",
        providerAttempted: false,
      },
    });
  }

  if (!hasJsonContentType(request)) {
    return jsonResponse(415, {
      ok: false,
      error: {
        code: "INVALID_REQUEST",
        message: "Content-Type must be application/json.",
        providerAttempted: false,
      },
    });
  }

  let body: unknown;
  try {
    body = await readBoundedRequestJson(request, POKEPILOT_API_MAX_BODY_BYTES);
  } catch (error) {
    const isTooLarge =
      error instanceof RangeError && error.message === "PAYLOAD_TOO_LARGE";
    return jsonResponse(isTooLarge ? 413 : 400, {
      ok: false,
      error: {
        code: isTooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON",
        message: isTooLarge
          ? "Analysis request is too large."
          : "Request body must be valid JSON.",
        providerAttempted: false,
      },
    });
  }

  try {
    const personal = options.billingSource === "personal";
    const clientSecret = resolvePokePilotClientSecret(options.clientSecret);
    const identity = resolvePokePilotIdentity(
      {
        headers: request.headers,
        isSecure: new URL(request.url).protocol === "https:",
        trustedIp: options.requesterIp ?? (personal ? "unknown" : undefined),
      },
      clientSecret,
    );
    const operations =
      options.operations ?? getDefaultPokePilotOperationsRuntime().operations;
    const result = await handlePokePilotAnalysis(body, {
      apiKey: personal ? undefined : options.apiKey,
      loadPersonalKey: personal ? options.loadPersonalKey : undefined,
      reasoningEffort: options.reasoningEffort,
      modelId: options.modelId,
      billingSource: options.billingSource,
      billingIdentity: options.billingIdentity,
      clock: options.clock,
      onOperationalEvent:
        options.onOperationalEvent ?? logOperationalEvent,
      onUpstreamError: (error) => {
        console.error(
          "[PokePilot API] Hosted analysis failed.",
          summarizeUpstreamError(error),
        );
      },
      onValidationReview: logValidationReview,
      operations,
      requester: options.authenticatedAccountId
        ? { ...identity.requester, clientId: options.authenticatedAccountId }
        : identity.requester,
      safeguardMode: options.safeguardMode,
    });
    return jsonResponse(
      result.status,
      result.body,
      !options.authenticatedAccountId && identity.setCookie ? { "Set-Cookie": identity.setCookie } : {},
    );
  } catch (error) {
    console.error(
      "[PokePilot API] Operations layer failed.",
      summarizeUpstreamError(error),
    );
    return jsonResponse(503, {
      ok: false,
      error: {
        code: "AI_UPSTREAM_ERROR",
        message: "Hosted analysis is temporarily unavailable.",
      },
    });
  }
}
