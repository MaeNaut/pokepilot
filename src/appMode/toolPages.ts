import type { Locale } from "../i18n/gameTranslations";
import type { AppMode } from "./appMode";

export type ToolPage = {
  path: string;
  locale: Locale;
  mode: AppMode;
  heading: string;
  description: string;
};

export const toolPages: ToolPage[] = [
  {
    path: "/en/team-builder.html",
    locale: "en",
    mode: "builder",
    heading: "Pokémon Champions Team Builder",
    description: "Build a Singles or Doubles team, compare type coverage, and import Pokémon Showdown sets. Explore team recommendations and AI analysis examples without signing in.",
  },
  {
    path: "/ko/team-builder.html",
    locale: "ko",
    mode: "builder",
    heading: "포켓몬 챔피언스 팀빌더",
    description: "싱글·더블 파티를 짜고 타입 상성과 공격 타점을 확인하세요. 사용률 기반 샘플과 쇼다운 가져오기를 지원하며, 팀 추천과 AI 분석 예시는 로그인 없이 볼 수 있습니다.",
  },
  {
    path: "/en/damage-calculator.html",
    locale: "en",
    mode: "calculator",
    heading: "Pokémon Champions Damage Calculator",
    description: "Check damage rolls and hits to KO in Singles or Doubles. Compare attacking and defending matchups with different moves, items, stats, weather and terrain.",
  },
  {
    path: "/ko/damage-calculator.html",
    locale: "ko",
    mode: "calculator",
    heading: "포켓몬 챔피언스 대미지 계산기",
    description: "싱글·더블 배틀에서 기술별 최소·최대 대미지와 확정타, 난수 범위를 확인하세요. 노력치, 도구, 날씨와 필드에 따라 주고받는 피해를 비교할 수 있습니다.",
  },
];

export function getToolPage(mode: AppMode, locale: Locale) {
  return toolPages.find(page => page.mode === mode && page.locale === locale)!;
}

export function findToolPage(pathname: string) {
  return toolPages.find(page => page.path === pathname);
}

export function toolMetadata(page: ToolPage) {
  const origin = "https://pokepilot.app";
  const en = origin + getToolPage(page.mode, "en").path;
  const ko = origin + getToolPage(page.mode, "ko").path;
  const tags: { tag: "meta" | "link"; attrs: Record<string, string> }[] = [
    { tag: "meta", attrs: { name: "description", content: page.description } },
    { tag: "link", attrs: { rel: "canonical", href: origin + page.path } },
    ...Object.entries({ en, ko, "x-default": en }).map(([hreflang, href]) => ({
      tag: "link" as const, attrs: { rel: "alternate", hreflang, href },
    })),
  ];
  return { title: `${page.heading} | PokePilot`, tags };
}
