import OpenAI from "openai";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { createPokePilotPromptParts } from "./pokepilotPromptParts.js";
import { SITE_ANALYSIS } from "./siteAnalysisPolicy.js";
import type { CopilotAnalysisRequest } from "../src/utils/copilotContracts.js";
import { copilotGroundedModelOutputJsonSchema } from "../src/utils/copilotModelSchema.js";
import {
  POKEPILOT_AI_CORE_PROMPT_VERSION,
  POKEPILOT_AI_PROMPT_VERSION,
} from "./pokepilotPrompts.js";
import {
  createLunaStandardUsage,
  type LunaUsage,
} from "./openAiLunaUsage.js";

export {
  getPokePilotLocaleInstructions,
  getPokePilotScopeInstructions,
  POKEPILOT_AI_PROMPT_VERSION,
  pokepilotCommonInstructions,
} from "./pokepilotPrompts.js";
export {
  createLunaStandardUsage,
  type LunaUsage,
} from "./openAiLunaUsage.js";

export const OPENAI_LUNA_MODEL_ID = "gpt-6-luna";
const POKEPILOT_AI_MAX_OUTPUT_TOKENS = SITE_ANALYSIS.maxOutputTokens;
const POKEPILOT_AI_MEDIUM_MAX_OUTPUT_TOKENS = 16_000;

export type LunaReasoningEffort = "none" | "low" | "medium" | "high";
export type PokePilotEvaluationModel = "gpt-5.6-luna" | "gpt-5.6-terra" | "gpt-5.6-sol" | "gpt-6-luna" | "gpt-6-sol";
export const POKEPILOT_AI_DEFAULT_REASONING_EFFORT = "low" as const;

export type LunaAnalysisResult = {
  output: unknown;
  usage: LunaUsage;
  responseMetadata: {
    responseId: string;
    serviceTier: string;
    reasoningEffort: LunaReasoningEffort;
    promptVersion: number;
  };
};

export class LunaStructuredOutputError extends Error {
  constructor(
    message: string,
    readonly usage: LunaUsage,
    readonly responseMetadata: LunaAnalysisResult["responseMetadata"],
  ) {
    super(message);
    this.name = "LunaStructuredOutputError";
  }
}

type LunaResponsesClient = Pick<OpenAI, "responses">;

type AnalyzeWithOpenAiLunaOptions = {
  preparedPrompt?: ReturnType<typeof createPokePilotPromptParts>;
  modelId?: PokePilotEvaluationModel;
  maxOutputTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
  client?: LunaResponsesClient;
  apiKey?: string;
  cacheNamespace?: "evaluation" | "production";
  reasoningEffort?: LunaReasoningEffort;
  safetyIdentifier?: string;
  signal?: AbortSignal;
};

function parseStructuredOutput(outputText: string) {
  if (!outputText.trim()) {
    throw new Error("Model returned no structured output.");
  }

  try {
    return JSON.parse(outputText) as unknown;
  } catch {
    throw new Error("Model returned output that could not be parsed as JSON.");
  }
}

const encoder = new TextEncoder();
const schemaBytes = encoder.encode(JSON.stringify(copilotGroundedModelOutputJsonSchema)).length;

export function prepareSitePrompt(request: CopilotAnalysisRequest) {
  const prompt = createPokePilotPromptParts(request);
  // Conservative byte fallback for text BPE plus schema and message framing.
  // Do not trust a client estimate or load the browser tokenizer into workerd.
  const inputBound = Object.values(prompt).reduce((n, text) => n + encoder.encode(text).length, schemaBytes + 1024);
  return { prompt, inputBound };
}

export async function analyzeWithOpenAiLuna(
  request: CopilotAnalysisRequest,
  {
    modelId = OPENAI_LUNA_MODEL_ID,
    preparedPrompt,
    maxOutputTokens,
    timeoutMs,
    maxRetries = 1,
    client,
    apiKey,
    cacheNamespace = "production",
    reasoningEffort = POKEPILOT_AI_DEFAULT_REASONING_EFFORT,
    safetyIdentifier,
    signal,
  }: AnalyzeWithOpenAiLunaOptions = {},
): Promise<LunaAnalysisResult> {
  const prompt = preparedPrompt ?? createPokePilotPromptParts(request);
  const openAiClient =
    client ??
    new OpenAI({
      apiKey: cacheNamespace === "production" ? apiKey ?? null : apiKey,
      // Hosted calls must not inherit a local proxy, project or debug logging settings.
      ...(cacheNamespace === "production" ? {
        baseURL: "https://api.openai.com/v1",
        adminAPIKey: null,
        organization: null,
        project: null,
        fetchOptions: { redirect: "manual" as const },
        logLevel: "warn" as const,
      } : {}),
      maxRetries,
      timeout: timeoutMs ?? (reasoningEffort === "medium" ? 180_000 : 60_000),
    });
  const responseParams: ResponseCreateParamsNonStreaming = {
    model: modelId,
    service_tier: "default",
    store: false,
    ...(safetyIdentifier ? { safety_identifier: safetyIdentifier } : {}),
    prompt_cache_key: `pokepilot-${cacheNamespace}-core-v${POKEPILOT_AI_CORE_PROMPT_VERSION}-${reasoningEffort}`,
    prompt_cache_options: {
      mode: "explicit",
      ttl: "30m",
    },
    input: [
      {
        type: "message",
        role: "developer",
        content: [
          {
            type: "input_text",
            text: prompt.common,
            prompt_cache_breakpoint: { mode: "explicit" },
          },
        ],
      },
      {
        type: "message",
        role: "developer",
        content: [
          {
            type: "input_text",
            text: prompt.scope,
            prompt_cache_breakpoint: { mode: "explicit" },
          },
        ],
      },
      {
        type: "message",
        role: "developer",
        content: [
          {
            type: "input_text",
            text: prompt.locale,
          },
        ],
      },
      {
        type: "message",
        role: "user",
        content: [
          {
            type: "input_text",
            text: prompt.data,
          },
        ],
      },
    ],
    reasoning: {
      effort: reasoningEffort,
      context: "current_turn",
    },
    max_output_tokens: maxOutputTokens ?? (reasoningEffort === "high" ? 16_000 : reasoningEffort === "medium"
      ? POKEPILOT_AI_MEDIUM_MAX_OUTPUT_TOKENS
      : POKEPILOT_AI_MAX_OUTPUT_TOKENS),
    text: {
      verbosity: "low",
      format: {
        type: "json_schema",
        name: "pokepilot_grounded_analysis",
        description:
          "A natural prose PokePilot analysis with recommendations and a private, machine-verifiable strategy audit.",
        strict: true,
        schema: copilotGroundedModelOutputJsonSchema,
      },
    },
  };
  const response = await (signal
    ? openAiClient.responses.create(responseParams, { signal })
    : openAiClient.responses.create(responseParams));

  const usage = createLunaStandardUsage(response.usage, modelId);
  const responseMetadata = {
    responseId: response.id,
    serviceTier: response.service_tier ?? "default",
    reasoningEffort,
    promptVersion: POKEPILOT_AI_PROMPT_VERSION,
  };
  let output: unknown;

  try {
    if (response.status === "incomplete") {
      throw new Error(`Model response incomplete: ${response.incomplete_details?.reason ?? "unknown"}.`);
    }
    output = parseStructuredOutput(response.output_text);
  } catch (error) {
    throw new LunaStructuredOutputError(
      error instanceof Error ? error.message : "Model returned invalid output.",
      usage,
      responseMetadata,
    );
  }

  return {
    output,
    usage,
    responseMetadata,
  };
}
