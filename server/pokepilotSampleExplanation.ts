import { statKeys, statLabels } from "../src/data/natures.js";
import type { CopilotAnalysisRequest, CopilotRecommendation } from "../src/utils/copilotContracts.js";

const koreanStats = {
  hp: "HP", attack: "공격", defense: "방어", specialAttack: "특수공격", specialDefense: "특수방어", speed: "스피드",
};

// A role can be retained even when the old spread was empty. Require an
// affirmative statement about this allocation, not merely the word "keep".
function describeNewInvestment(text: string, ko: boolean) {
  if (ko) {
    return text.replace(
      /(^|[.!?]\s+|지만,\s+)(이 (?:배분|샘플)은 )?(?:([가-힣 ]{1,24}라는 (?:현재|기존) 역할)의 )?(?:(?:현재|기존)의? )?(?:(?:특수 ?공격|특수 ?방어|공격|방어|스피드|체력) )?(?:노력치|투자|노력치 투자)를 (?:그대로 )?(?:보존|유지)합니다\.(?=\s|$)/gu,
      (_, start, subject, role) => `${start}${subject ?? ""}${role ? role + "에 맞춰 " : ""}노력치를 새로 배분합니다.`,
    );
  }
  return text.replace(
    /(^|[.!?]\s+)(This (?:spread|set|allocation)) (?:keeps|preserves|retains) (?:the |its )?(?:current|existing|original) (?:Stat Point|offensive|defensive|point) investment\.(?=\s|$)/gi,
    "$1$2 allocates new Stat Points.",
  );
}

export function describeSampleChanges(card: CopilotRecommendation, request: CopilotAnalysisRequest): CopilotRecommendation {
  const plan = request.optimization;
  if (!plan?.currentBuild) return card;
  const current = plan.currentBuild;
  const next = plan.candidates.find(candidate => candidate.id === card.id);
  if (!next || next.slotIndex !== plan.slotIndex) return card;

  const ko = request.locale === "ko";
  const changed = statKeys.some(stat => current.evs[stat] !== next.evs[stat]);
  const sameNature = current.natureId === next.natureId;
  if (!changed && sameNature) return card;
  const uninvested = statKeys.every(stat => current.evs[stat] === 0);
  const nature = sameNature
    ? ko ? `${next.natureDisplayName} 유지` : `Keep ${next.natureDisplayName}`
    : `${current.natureDisplayName} \u2192 ${next.natureDisplayName}`;

  let points = ko ? "노력치 유지" : "Keep the spread";
  if (changed) {
    const delta = (stat: typeof statKeys[number]) => next.evs[stat] - current.evs[stat];
    const largest = Math.max(...statKeys.map(delta));
    const focus = statKeys.filter(stat => largest > 0 && delta(stat) === largest)
      .map(stat => ko ? koreanStats[stat] : statLabels[stat]);
    if (focus.length && focus.length <= 2) {
      points = ko
        ? `${focus.join("·")}에 ${uninvested ? "새로 투자" : "더 투자"}`
        : `${uninvested ? "Invest in" : "Shift points to"} ${focus.join(" and ")}`;
    } else {
      points = ko ? "노력치 변경" : "Change the spread";
    }
  }
  const subject = request.scope === "matchup" ? `${plan.playerDisplayName}: ` : "";
  // Two builds can add the same move to different slots on the same spread.
  const move = next.moveChanges?.[0];
  const swap = move ? `${move.currentMoveDisplayName} \u2192 ${move.optimizedMoveDisplayName}` : "";
  const title = [nature, points, swap, next.itemChanged && next.itemDisplayName].filter(Boolean).join(" · ");
  return {
    ...card,
    title: subject + title,
    reason: uninvested && changed ? describeNewInvestment(card.reason, ko) : card.reason,
  };
}
