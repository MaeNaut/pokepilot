import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  checkPlanAccess, isAnalysisModelId, isReasoningEffort, siteAnalysisRoute,
  type ChatGPTChoice, type ChatGPTConnection,
} from "../utils/copilotAnalysisRoute";

type PlanSelection = { accountId: string; signal: AbortSignal; choice: ChatGPTChoice };

export function useCopilotRoute(accountId: string | null, connection?: ChatGPTConnection) {
  const [selection, setSelection] = useState<PlanSelection | null>(null);
  useEffect(() => { setSelection(null); }, [accountId]);

  const grant = connection?.accountId === accountId && connection.status === "ready" ? connection : undefined;
  const signal = grant?.signal;
  const subscribe = useCallback((notify: () => void) => {
    signal?.addEventListener("abort", notify);
    return () => signal?.removeEventListener("abort", notify);
  }, [signal]);
  const revoked = useSyncExternalStore(subscribe, () => !signal || signal.aborted, () => true);
  const models = !grant || revoked ? [] : grant.models.flatMap((model) => {
    const efforts = [...new Set(model.efforts.filter(isReasoningEffort))];
    return isAnalysisModelId(model.id) && efforts.length ? [{ ...model, efforts }] : [];
  });

  // Never silently transfer a user's selection to a replacement grant or to site billing.
  const selected = selection?.accountId === accountId ? selection : null;
  const route = selected?.choice ?? siteAnalysisRoute;
  const blocked = Boolean(selected && (selected.signal !== signal || revoked ||
    typeof checkPlanAccess(accountId, grant, selected.choice) === "string"));

  function choose(choice: ChatGPTChoice | null) {
    if (!choice) setSelection(null);
    else if (accountId && grant && typeof checkPlanAccess(accountId, grant, choice) !== "string") {
      setSelection({ accountId, signal: grant.signal, choice });
    }
  }

  return {
    route, blocked, choose, models,
    grant: selected && !blocked ? grant : undefined,
    modelLabel: models.find(model => model.id === route.modelId)?.label || route.modelId,
  };
}
