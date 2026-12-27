import type { CopilotAnalysisRequest, CopilotAnalysisResponse, CopilotExecutionInfo } from "../utils/copilotContracts";

export const previewAccountId = "local-chatgpt-preview";
type Example = { response: CopilotAnalysisResponse; execution: CopilotExecutionInfo };

export async function readExample({ locale, scope }: Pick<CopilotAnalysisRequest, "locale" | "scope">): Promise<Example> {
  if (scope === "matchup") throw new Error("No example for this scope");
  const result = await fetch(`/help/analysis-examples/${locale}-${scope}-low.json`);
  if (!result.ok) throw new Error("Missing analysis example");
  return result.json();
}

export async function replay(request: CopilotAnalysisRequest) {
  const [{ response, execution }] = await Promise.all([
    readExample(request), new Promise(resolve => setTimeout(resolve, 900)),
  ]);
  const { version, scope, title, paragraphs, recommendations } = response;
  return { ok: true as const, analysis: { version, scope, title, paragraphs, recommendations }, execution };
}
