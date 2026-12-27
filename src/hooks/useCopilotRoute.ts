import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  checkPlanAccess, isAnalysisModelId, isReasoningEffort, planModelLabel, siteAnalysisRoute, siteModelLabel,
  type ChatGPTChoice, type ChatGPTConnection,
} from "../utils/copilotAnalysisRoute";

type PlanSelection = { accountId: string; signal: AbortSignal; choice: ChatGPTChoice; active: boolean };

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
  const saved = selection?.accountId === accountId ? selection : null;
  const selected = saved?.active ? saved : null;
  const route = selected?.choice ?? siteAnalysisRoute;
  const canRestore = saved && saved.signal === signal && !revoked &&
    typeof checkPlanAccess(accountId, grant, saved.choice) !== "string";
  const blocked = Boolean(selected && !canRestore);

  function choose(choice: ChatGPTChoice | null) {
    if (!choice) setSelection(saved && { ...saved, active: false });
    else if (accountId && grant && typeof checkPlanAccess(accountId, grant, choice) !== "string") {
      setSelection({ accountId, signal: grant.signal, choice, active: true });
    }
  }

  function enablePlan() {
    const first = models[0];
    if (!first) return;
    choose(canRestore ? saved.choice : {
      funding: "chatgpt", modelId: first.id, reasoningEffort: first.efforts[0],
    });
  }

  return {
    route, blocked, choose, enablePlan, models,
    grant: selected && !blocked ? grant : undefined,
    modelLabel: selected ? planModelLabel(models, route.modelId) : siteModelLabel,
  };
}
