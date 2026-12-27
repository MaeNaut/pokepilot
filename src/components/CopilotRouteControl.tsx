import { useLocalization } from "../i18n/useLocalization";
import type { useCopilotRoute } from "../hooks/useCopilotRoute";

type Props = Pick<ReturnType<typeof useCopilotRoute>, "route" | "models" | "choose" | "blocked"> & {
  disabled: boolean;
};

export function ChatGPTUsageLink() {
  const { t } = useLocalization();
  return (
    <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">
      {t("copilot.planUsage")}
    </a>
  );
}

export function CopilotRouteControl({ route, models, choose, blocked, disabled }: Props) {
  const { t } = useLocalization();
  const plan = route.funding === "chatgpt";
  if (!models.length && !plan) return null;
  const current = models.find(model => model.id === route.modelId);
  function selectModel(id: string) {
    const model = models.find(item => item.id === id);
    if (!model) return;
    const reasoningEffort = plan && model.efforts.includes(route.reasoningEffort)
      ? route.reasoningEffort : model.efforts[0];
    choose({ funding: "chatgpt", modelId: id, reasoningEffort });
  }

  return (
    <div className="copilot-route">
      <div role="group" aria-label={t("copilot.funding")}>
        <button type="button" aria-pressed={!plan} disabled={disabled} onClick={() => choose(null)}>
          {t("copilot.siteAnalysis")}
        </button>
        <button type="button" aria-pressed={plan} disabled={disabled || !models.length}
          onClick={() => selectModel(!blocked && plan ? route.modelId : models[0].id)}>
          {t("copilot.planAnalysis")}
        </button>
      </div>
      {plan && !blocked && current ? <>
        <label>{t("copilot.planModel")}
          <select disabled={disabled} value={current.id} onChange={event => selectModel(event.target.value)}>
            {models.map(model => <option key={model.id} value={model.id}>{model.label || model.id}</option>)}
          </select>
        </label>
        <label>{t("copilot.planEffort")}
          <select disabled={disabled} value={route.reasoningEffort} onChange={event => {
            const reasoningEffort = current.efforts.find(effort => effort === event.target.value);
            if (reasoningEffort) choose({ ...route, reasoningEffort });
          }}>
            {current.efforts.map(effort => <option key={effort} value={effort}>{effort}</option>)}
          </select>
        </label>
      </> : null}
      {blocked ? <span role="status">{t("copilot.planChanged")}</span> : null}
      {plan ? <div className="copilot-plan-status">
        {!blocked ? <span>{t("copilot.planActive")}</span> : null}
        <ChatGPTUsageLink />
      </div> : null}
    </div>
  );
}
