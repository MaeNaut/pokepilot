import { useId, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faOpenai } from "@fortawesome/free-brands-svg-icons/faOpenai";
import { faCheck, faChevronDown, faChevronUp, faLock } from "@fortawesome/free-solid-svg-icons";
import { useDismissOnOutsidePointer } from "../hooks/useDismissOnOutsidePointer";
import { useLocalization } from "../i18n/useLocalization";
import type { useCopilotRoute } from "../hooks/useCopilotRoute";
import { siteAnalysisRoute, siteModelLabel, type ChatGPTModel } from "../utils/copilotAnalysisRoute";

type Props = {
  routing: ReturnType<typeof useCopilotRoute>;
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

export function CopilotRouteControl({ routing, disabled }: Props) {
  const { t } = useLocalization();
  const { route, models, blocked, choose, enablePlan } = routing;
  const plan = route.funding === "chatgpt";
  if (!models.length && !plan) {
    return <span className="copilot-model-fixed">{siteModelLabel} {route.reasoningEffort}</span>;
  }

  return (
    <>
      <button
        type="button"
        className="copilot-plan-toggle"
        aria-label={t("copilot.planAnalysis")}
        aria-pressed={plan}
        title={t(plan ? "copilot.switchFree" : "copilot.switchPlan")}
        disabled={disabled}
        onClick={() => plan ? choose(null) : enablePlan()}
      >
        <FontAwesomeIcon icon={faOpenai} aria-hidden="true" />
      </button>
      {blocked ? (
        <button type="button" className="copilot-reasoning-trigger" onClick={enablePlan}
          disabled={disabled || !models.length}>
          {t(models.length ? "copilot.reselectPlan" : "copilot.planUnavailable")}
        </button>
      ) : <CopilotModelControl key={route.funding} routing={routing} disabled={disabled} />}
    </>
  );
}

function CopilotModelControl({ routing, disabled }: Props) {
  const { t } = useLocalization();
  const { route, models, choose, modelLabel } = routing;
  const [open, setOpen] = useState(false);
  const control = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const expanded = open && !disabled;
  useDismissOnOutsidePointer(control, expanded, () => setOpen(false));

  const plan = route.funding === "chatgpt";
  const current = models.find(model => model.id === route.modelId);
  const label = `${t("copilot.planModel")}: ${modelLabel}, ${t("copilot.planEffort")}: ${route.reasoningEffort}`;
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function selectModel(model: ChatGPTModel) {
    if (!plan) return;
    const reasoningEffort = model.efforts.includes(route.reasoningEffort)
      ? route.reasoningEffort : model.efforts[0];
    choose({ funding: "chatgpt", modelId: model.id, reasoningEffort });
  }

  return (
    <div className="copilot-reasoning-control" ref={control}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (expanded && event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}>
      <button type="button" ref={trigger} className="copilot-reasoning-trigger"
        aria-label={label} title={label} aria-expanded={expanded} aria-controls={expanded ? menuId : undefined}
        disabled={disabled} onClick={() => setOpen(value => !value)}>
        <span className="copilot-reasoning-current">
          <span>{modelLabel}</span>{" "}<span>{route.reasoningEffort}</span>
        </span>
        <FontAwesomeIcon icon={expanded ? faChevronDown : faChevronUp} aria-hidden="true" />
      </button>
      {expanded ? (
        <div className="copilot-reasoning-menu" id={menuId}>
          {!plan ? (
            <div className="copilot-reasoning-options">
              <strong>{t("copilot.siteAnalysis")}</strong>
              <span className="copilot-model-option is-current">
                {siteModelLabel} {siteAnalysisRoute.reasoningEffort}
                <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
              </span>
            </div>
          ) : null}
          <div className="copilot-reasoning-options" role="group" aria-label={t(plan ? "copilot.planModel" : "copilot.planAnalysis")}>
            <strong>{t(plan ? "copilot.planModel" : "copilot.planAnalysis")}</strong>
            {models.map(model => {
              const selected = plan && model.id === route.modelId;
              return (
                <button type="button" key={model.id} className="copilot-model-option"
                  aria-pressed={selected} disabled={!plan} onClick={() => selectModel(model)}>
                  <span>{model.label || model.id}</span>
                  {selected || !plan ? <FontAwesomeIcon icon={plan ? faCheck : faLock} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          {plan && current ? (
            <div className="copilot-reasoning-options" role="group" aria-label={t("copilot.planEffort")}>
              <strong>{t("copilot.planEffort")}</strong>
              <div className="copilot-efforts">
                {current.efforts.map(reasoningEffort => (
                  <button type="button" key={reasoningEffort} aria-pressed={route.reasoningEffort === reasoningEffort}
                    onClick={() => { choose({ ...route, reasoningEffort }); close(); }}>
                    {reasoningEffort}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
