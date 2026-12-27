import type { CopilotAnalysisRequest } from "./copilotContracts";

export const siteAnalysisRoute = {
  funding: "site", modelId: "gpt-6-luna", reasoningEffort: "low",
} as const;
export const siteModelLabel = "GPT 6 Luna";

const efforts = ["none", "minimal", "low", "medium", "high", "xhigh"] as const;
export type ReasoningEffort = typeof efforts[number];
export type ChatGPTChoice = {
  funding: "chatgpt";
  modelId: string;
  reasoningEffort: ReasoningEffort;
};
export type AnalysisRoute = typeof siteAnalysisRoute | ChatGPTChoice;

export type ChatGPTModel = {
  id: string;
  label: string;
  efforts: readonly ReasoningEffort[];
};

export function planModelLabel(models: readonly ChatGPTModel[], id: string | undefined) {
  return models.find(model => model.id === id)?.label || id || "";
}

export type PlanFailure = "identity-only" | "expired" | "limited" | "unsupported" | "failed";

// A plan grant belongs to one signed-in PokePilot account. Revoke the signal
// before replacing the grant, including on workspace changes. Never persist it.
export type ChatGPTConnection = { accountId: string } & (
  | { status: "identity-only" | "expired" | "limited" }
  | {
      status: "ready";
      signal: AbortSignal;
      models: readonly ChatGPTModel[];
      analyze: (request: CopilotAnalysisRequest, choice: ChatGPTChoice) => Promise<
        | { ok: true; analysis: unknown; execution?: unknown; qualityWarnings?: unknown }
        | { ok: false; reason: PlanFailure }
      >;
    }
);

export function isReasoningEffort(value: unknown): value is ReasoningEffort {
  return efforts.some((effort) => effort === value);
}

export function isAnalysisModelId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(value);
}

export function checkPlanAccess(
  accountId: string | null | undefined,
  connection: ChatGPTConnection | undefined,
  choice: ChatGPTChoice,
) {
  if (!accountId || connection?.accountId !== accountId) return "expired";
  if (connection.status !== "ready") return connection.status;
  if (connection.signal.aborted) return "expired";
  if (!isAnalysisModelId(choice.modelId) || !isReasoningEffort(choice.reasoningEffort) ||
      !connection.models.some(model => model.id === choice.modelId && model.efforts.includes(choice.reasoningEffort))) {
    return "unsupported";
  }
  return connection;
}
