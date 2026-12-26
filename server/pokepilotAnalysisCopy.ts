import type { CopilotAnalysisRequest } from "../src/utils/copilotContracts.js";
import type { CopilotModelOutput } from "../src/utils/copilotModelTypes.js";
import { describeSampleChanges } from "./pokepilotSampleExplanation.js";
import { describeCandidateDefense, describeDefenses, groundDefensiveClaims } from "./pokepilotTypeExplanation.js";

// Compose only after auditing the unmodified model output. The v2 text and
// recommendation IDs travel together through delivery, cache and history.
export function composePokePilotAnalysis(analysis: CopilotModelOutput, request: CopilotAnalysisRequest): CopilotModelOutput {
  const summary = describeDefenses(request);
  const ground = (text: string) => groundDefensiveClaims(text, request);
  const paragraphs = analysis.paragraphs.map(ground);
  if (summary && !paragraphs[paragraphs.length - 1]?.endsWith(summary)) {
    if (paragraphs.length < 4) paragraphs.push(summary);
    else paragraphs[3] += ` ${summary}`;
  }

  const recommendations = analysis.recommendations.map(raw => {
    const card = { ...raw, title: ground(raw.title), reason: ground(raw.reason) };
    if ((request.scope === "optimization" || request.scope === "matchup") && request.optimization) {
      return describeSampleChanges(card, request);
    }
    if (request.scope === "recommendation") {
      const defense = describeCandidateDefense(request, card.id);
      if (defense && !card.reason.endsWith(defense)) return { ...card, reason: `${card.reason} ${defense}` };
    }
    return card;
  });
  return { ...analysis, paragraphs, recommendations };
}
