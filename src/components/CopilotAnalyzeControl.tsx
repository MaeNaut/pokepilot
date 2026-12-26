import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner, faRotateRight, faWandMagicSparkles } from "@fortawesome/free-solid-svg-icons";
import { useDismissOnOutsidePointer } from "../hooks/useDismissOnOutsidePointer";
import { useLocalization } from "../i18n/useLocalization";
import type { CopilotAnalysisRequest, CopilotAnalysisScope } from "../utils/copilotContracts";
import { readAnalysisQuota, type AnalysisQuota } from "../api/analysisQuota";
import { estimateCopilotSeconds } from "../utils/copilotEstimate";

type Props = {
  scope: CopilotAnalysisScope;
  request: CopilotAnalysisRequest;
  accountId?: string;
  battleContext?: string;
  isAnalyzeConfirmationOpen: boolean;
  isAnalyzeDisabled: boolean;
  isBusy: boolean;
  isEstimatePreparing?: boolean;
  startedAt?: number;
  hasResponse: boolean;
  analyzeLabel: string;
  onRequest: () => void;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
};

export function CopilotAnalyzeControl({
  scope, request, accountId, battleContext, isAnalyzeConfirmationOpen, isAnalyzeDisabled,
  isBusy, isEstimatePreparing = false, startedAt, hasResponse, analyzeLabel, onRequest, onClose, onConfirm,
}: Props) {
  const { t } = useLocalization();
  const [quota, setQuota] = useState<AnalysisQuota | null | undefined>();
  useEffect(() => {
    setQuota(undefined);
    if (!isAnalyzeConfirmationOpen || !accountId) return;
    let active: AbortController | undefined;
    let timer: number | undefined;
    function refresh(id: string) {
      active?.abort();
      window.clearTimeout(timer);
      const controller = new AbortController();
      active = controller;
      void readAnalysisQuota(id, controller.signal).then((value) => {
        if (controller.signal.aborted) return;
        setQuota(value);
        const delay = value.resetsAt - Date.now();
        if (delay > 0 && delay <= 86_400_000) timer = window.setTimeout(() => refresh(id), delay + 1000);
      }).catch(() => {
        if (!controller.signal.aborted) setQuota(null);
      });
    }
    const onFocus = () => refresh(accountId);
    onFocus();
    window.addEventListener("focus", onFocus);
    return () => {
      active?.abort();
      window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [accountId, isAnalyzeConfirmationOpen]);
  const seconds = isAnalyzeConfirmationOpen ? estimateCopilotSeconds(request) : null;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!isBusy || startedAt === undefined) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isBusy, startedAt]);
  const elapsed = Math.max(0, Math.floor((now - (startedAt ?? now)) / 1000));
  const timerLabel = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const analyzeControlRef = useRef<HTMLDivElement>(null);
  const analyzeButtonRef = useRef<HTMLButtonElement>(null);
  const analyzeConfirmationHeadingRef = useRef<HTMLElement>(null);
  useDismissOnOutsidePointer(analyzeControlRef, isAnalyzeConfirmationOpen, onClose);
  useEffect(() => {
    onClose();
  }, [scope, accountId, onClose]);
  useEffect(() => {
    if (isAnalyzeDisabled) onClose();
  }, [isAnalyzeDisabled, onClose]);
  useEffect(() => {
    if (isAnalyzeConfirmationOpen) analyzeConfirmationHeadingRef.current?.focus();
  }, [isAnalyzeConfirmationOpen]);
  return (
    <div
      className="copilot-analyze-control"
      ref={analyzeControlRef}
      onKeyDown={(event) => {
        if (isAnalyzeConfirmationOpen && event.key === "Escape") {
          event.stopPropagation();
          onClose();
          analyzeButtonRef.current?.focus();
        }
      }}
    >
      <button
        ref={analyzeButtonRef}
        className="copilot-analyze-button"
        type="button"
        disabled={isAnalyzeDisabled}
        aria-label={isBusy ? t("copilot.analyzing") : isEstimatePreparing ? t("copilot.estimateLoading") : undefined}
        aria-busy={isBusy || isEstimatePreparing}
        onClick={onRequest}
        aria-haspopup="dialog"
        aria-expanded={isAnalyzeConfirmationOpen}
        aria-controls={isAnalyzeConfirmationOpen ? "copilot-analyze-confirmation" : undefined}
      >
        <FontAwesomeIcon
          icon={
            isBusy || isEstimatePreparing
              ? faSpinner
              : hasResponse
                ? faRotateRight
                : faWandMagicSparkles
          }
          spin={isBusy || isEstimatePreparing}
          aria-hidden="true"
        />
        {isBusy && startedAt !== undefined
          ? <span className="copilot-analyze-timer" aria-hidden="true">{timerLabel}</span>
          : analyzeLabel}
      </button>
      {isAnalyzeConfirmationOpen ? (
        <div
          className="copilot-analyze-confirmation"
          id="copilot-analyze-confirmation"
          role="dialog"
          aria-label={t("copilot.confirmAnalysis")}
        >
          <strong ref={analyzeConfirmationHeadingRef} tabIndex={-1}>
            {t("copilot.confirmAnalysis")}
          </strong>
          <span className="copilot-analyze-confirmation-model">Luna low</span>
          {battleContext ? <small>{battleContext}</small> : null}
          {seconds
            ? <dl className="copilot-estimate">
                <dt>{t("copilot.estimateTime")}</dt>
                <dd>{seconds.join("–")}{t("copilot.execution.seconds")}</dd>
              </dl>
            : <p>{t("copilot.estimateUnavailable")}</p>}
          {accountId ? <>
            <strong aria-live="polite">
              {quota ? t("copilot.freeQuota", { remaining: quota.remaining, limit: quota.limit })
                : t(quota === null ? "copilot.quotaUnavailable" : "copilot.quotaLoading")}
            </strong>
            <small>{t("copilot.quotaReset")}</small>
          </> : null}
          <small>{t("copilot.autoSaveNotice")}</small>
          <div className="copilot-analyze-confirmation-actions">
            <button type="button" onClick={() => {
              onClose();
              analyzeButtonRef.current?.focus();
            }}>
              {t("common.cancel")}
            </button>
            <button type="button" disabled={(Boolean(accountId) && quota === undefined) || quota?.remaining === 0} onClick={() => void onConfirm()}>
              {t("copilot.startAnalysis")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
