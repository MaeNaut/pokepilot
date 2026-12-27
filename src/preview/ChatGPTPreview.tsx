import { useState, type ComponentProps } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFlask } from "@fortawesome/free-solid-svg-icons";
import { CopilotPanel as Panel } from "../components/CopilotPanel";
import { useLocalization } from "../i18n/useLocalization";
import { LocalizationContext, type LocalizationContextValue } from "../i18n/LocalizationContext";
import type { ChatGPTConnection, ChatGPTModel } from "../utils/copilotAnalysisRoute";
import { previewAccountId, replay } from "./examples";
import "./preview.css";

const models: ChatGPTModel[] = [
  { id: "demo-astra", label: "GPT 6.3 Astra", efforts: ["low", "medium", "high"] },
  { id: "demo-sol", label: "GPT 6.2 Sol", efforts: ["low", "medium", "high"] },
  { id: "demo-terra", label: "GPT 6.1 Terra", efforts: ["low", "medium", "high"] },
  { id: "demo-luna", label: "GPT 6 Luna", efforts: ["low", "medium", "high"] },
];

const scenarios = [
  { id: "ready", ko: "정상 응답", en: "Success" },
  { id: "limited", ko: "한도 초과", en: "Usage limit" },
  { id: "expired", ko: "연결 만료", en: "Expired" },
  { id: "identity-only", ko: "로그인만", en: "Identity only" },
] as const;

export function CopilotPanel(props: ComponentProps<typeof Panel>) {
  const localization = useLocalization();
  const { locale } = localization;
  const previewText: LocalizationContextValue["t"] = (key, variables) => {
    if (key === "copilot.usageUnavailable" || key === "copilot.analysisUsageUnknown") {
      return locale === "ko" ? "실시간 통계 대신 카바만다 예시(M-C)를 재생합니다."
        : "Playing the archived Kabamanda example (M-C) without live usage data.";
    }
    return localization.t(key, variables);
  };
  const [mode, setMode] = useState<typeof scenarios[number]["id"]>("ready");
  const [controller, setController] = useState(() => new AbortController());
  const chatGPT: ChatGPTConnection = mode === "expired" || mode === "identity-only"
    ? { accountId: previewAccountId, status: mode }
    : {
        accountId: previewAccountId, status: "ready", signal: controller.signal, models,
        analyze: async request => mode === "limited" ? { ok: false, reason: "limited" } : replay(request),
      };

  return (
    <>
      <div className="preview-toolbar">
        <span><FontAwesomeIcon icon={faFlask} /> {locale === "ko" ? "모의 계정 · 예시 재생 · 과금 없음" : "Demo · Replay · No charge"}</span>
        <select value={mode} aria-label={locale === "ko" ? "ChatGPT 모의 상태" : "Mock ChatGPT status"}
          onChange={event => {
            const next = scenarios.find(scenario => scenario.id === event.target.value);
            if (!next) return;
            if (next.id === "expired" || next.id === "identity-only") {
              controller.abort();
              setController(new AbortController());
            }
            setMode(next.id);
          }}>
          {scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario[locale]}</option>)}
        </select>
      </div>
      <LocalizationContext.Provider value={{ ...localization, t: previewText }}>
        <Panel {...props} chatGPT={chatGPT} />
      </LocalizationContext.Provider>
    </>
  );
}
