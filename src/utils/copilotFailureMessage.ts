import type { Locale } from "../i18n/gameTranslations";

const failureMessages: Record<string, { ko: string; en: string }> = {
  PLAN_PERMISSION_REQUIRED: { ko: "ChatGPT 구독 사용 권한이 필요합니다.", en: "Permission to use your ChatGPT plan is required." },
  PLAN_EXPIRED: { ko: "ChatGPT 연결이 만료되었습니다. 다시 연결해 주세요.", en: "Your ChatGPT connection expired. Reconnect to continue." },
  PLAN_LIMIT: { ko: "ChatGPT 사용 한도에 도달했습니다.", en: "Your ChatGPT usage limit has been reached." },
  AUTH_REQUIRED: { ko: "로그인이 만료되었습니다. 다시 로그인하시기 바랍니다.", en: "Your session expired. Sign in again." },
  AUTH_UNAVAILABLE: { ko: "로그인 서비스를 이용할 수 없습니다. 잠시 후 다시 시도하시기 바랍니다.", en: "Sign-in is unavailable. Try again shortly." },
  AI_QUOTA_EXCEEDED: { ko: "현재 무료 분석을 제공할 수 없습니다. 나중에 다시 시도해 주세요.", en: "Free analysis is unavailable right now. Please try again later." },
  AI_MODEL_UNAVAILABLE: { ko: "현재 분석 모델을 사용할 수 없습니다.", en: "The analysis model is currently unavailable." },
  AI_RATE_LIMITED: { ko: "AI 요청이 일시적으로 제한되었습니다. 잠시 후 다시 시도하시기 바랍니다.", en: "AI requests are temporarily limited. Try again shortly." },
  AI_NOT_CONFIGURED: { ko: "AI 분석이 설정되지 않았습니다.", en: "AI analysis is not configured." },
  INVALID_REQUEST: { ko: "분석 요청에 필요한 정보가 올바르지 않습니다.", en: "The analysis request contains invalid data." },
  INVALID_JSON: { ko: "분석 요청을 읽을 수 없습니다.", en: "The analysis request could not be read." },
  PAYLOAD_TOO_LARGE: { ko: "분석 요청이 너무 큽니다.", en: "The analysis request is too large." },
  NETWORK_ERROR: { ko: "AI 서버에 연결하지 못했습니다. 연결을 확인한 뒤 다시 시도하시기 바랍니다.", en: "Could not reach the AI server. Check your connection and try again." },
  REQUEST_TIMEOUT: { ko: "응답 시간이 초과되었습니다. 이미 시작한 분석은 횟수에 포함될 수 있습니다.", en: "The response timed out. A request already in progress may count toward your daily limit." },
  REQUEST_CANCELLED: { ko: "응답 대기를 중단했습니다. 이미 시작된 분석은 계속될 수 있습니다.", en: "Stopped waiting for a response. An analysis already in progress may still finish." },
  AI_INVALID_RESPONSE: { ko: "AI 응답을 분석 결과로 표시할 수 없습니다. 다시 시도하시기 바랍니다.", en: "The AI response could not be displayed as an analysis. Try again." },
  INVALID_RESPONSE: { ko: "AI 응답을 읽거나 표시할 수 없습니다. 다시 시도하시기 바랍니다.", en: "The AI response could not be read or displayed. Try again." },
  AI_UPSTREAM_ERROR: { ko: "AI 서비스에서 분석을 완료하지 못했습니다. 다시 시도하시기 바랍니다.", en: "The AI service could not complete the analysis. Try again." },
};

export function getCopilotFailureMessage(code: string | undefined, locale: Locale, fallback: string) {
  return code && failureMessages[code] ? failureMessages[code][locale] : fallback;
}

export function getCopilotNoDispatchMessage(locale: Locale) {
  return locale === "ko"
    ? "새 분석 요청을 보내지 않았습니다."
    : "No new request was sent to the AI provider.";
}
