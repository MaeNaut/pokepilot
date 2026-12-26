import { expect } from "vitest";

export function expandModelInput(text: string, stripModelEvidence = true): unknown {
  const { sharedData = {}, ...request } = JSON.parse(text);
  function expand(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(expand);
    if (value !== null && typeof value === "object") {
      if ("columns" in value && "rows" in value) {
        const { columns, rows } = value as { columns: string[]; rows: unknown[][] };
        return rows.map(row => {
          expect(row).toHaveLength(columns.length);
          return Object.fromEntries(columns.map((key, i) => [key, expand(row[i])]));
        });
      }
      if ("dataRef" in value) {
        expect(Object.keys(value)).toEqual(["dataRef"]);
        const entry = sharedData[String(value.dataRef)];
        expect(entry).toBeDefined();
        expect(entry).not.toHaveProperty("dataRef");
        return entry;
      }
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, expand(entry)]));
    }
    return value;
  }
  const expanded = expand(request) as {
    sets: Array<Record<string, unknown>>;
    currentTeam?: unknown;
    analysisTarget?: unknown;
    currentTeammates?: unknown;
    recommendationCandidates: Array<{ fit: {
      teamThreatDefense?: Array<{ type: string }>;
      resistsTeamThreats?: string[];
    } }>;
    optimization?: { candidates: Array<Record<string, unknown>> };
  };
  if (stripModelEvidence) {
    delete expanded.currentTeam;
    delete expanded.analysisTarget;
    delete expanded.currentTeammates;
    for (const { fit } of expanded.recommendationCandidates) {
      if (!fit.teamThreatDefense) continue;
      fit.resistsTeamThreats = fit.teamThreatDefense.map(entry => entry.type);
      delete fit.teamThreatDefense;
    }
    for (const candidate of expanded.optimization?.candidates ?? []) delete candidate.finalStatChanges;
    for (const set of expanded.sets) {
      delete set.mechanics;
      if (set.megaEvolution && typeof set.megaEvolution === "object") {
        delete (set.megaEvolution as Record<string, unknown>).mechanics;
      }
    }
  }
  return expanded;
}
