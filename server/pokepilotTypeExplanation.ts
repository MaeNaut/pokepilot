import type { PokemonType } from "../src/types.js";
import type {
  CopilotAnalysisRequest,
  CopilotSetSnapshot,
  CopilotTypeLabelSnapshot,
} from "../src/utils/copilotContracts.js";
import type { PokemonDefensiveProfile } from "../src/utils/teamDiagnostics.js";
import { createPokemonDefensiveProfile } from "../src/utils/teamDiagnostics.js";

type Locale = CopilotAnalysisRequest["locale"];
type Defender = Pick<CopilotSetSnapshot, "displayName" | "defensiveProfile">;

function multiplier(profile: PokemonDefensiveProfile, type: PokemonType) {
  if (profile.immunities.some(entry => entry.type === type)) return 0;
  return profile.weaknesses.find(entry => entry.type === type)?.multiplier ??
    profile.resistances.find(entry => entry.type === type)?.multiplier ?? 1;
}

function relation(value: number, locale: Locale) {
  if (locale === "ko") return value === 0 ? "무효" : value === 0.5 ? "반감" : `${value}배`;
  return value === 0 ? "immune" : `${value}×`;
}

function typeLine(type: CopilotTypeLabelSnapshot, members: Defender[], locale: Locale) {
  const groups = new Map<number, string[]>();
  for (const member of members) {
    const value = multiplier(member.defensiveProfile, type.id);
    const names = groups.get(value) ?? [];
    names.push(member.displayName);
    groups.set(value, names);
  }
  const entries = [...groups].sort(([a], [b]) => b - a).map(([value, names]) =>
    `${names.join(locale === "ko" ? "·" : ", ")} (${relation(value, locale)})`
  );
  return `${type.displayName}: ${entries.join(" / ")}.`;
}

// The supplied profile includes permanent ability immunities, not field, item or move effects.
// Keep the selected Mega projection separate from the six current team members.
export function describeDefenses(request: CopilotAnalysisRequest) {
  if ((request.scope !== "team" && request.scope !== "pokemon") || !request.typeLabels?.length) return "";
  const { sets, locale } = request;
  const focus = request.scope === "pokemon" ? sets.find(set => set.slotIndex === request.selectedSlot) : undefined;
  if (request.scope === "pokemon" && !focus) return "";
  const rows = request.typeLabels.map(type => {
    const weak = sets.filter(set => multiplier(set.defensiveProfile, type.id) > 1);
    const covers = sets.filter(set => set !== focus && multiplier(set.defensiveProfile, type.id) < 1);
    const members: Defender[] = focus ? [focus] : weak;
    const mega = focus?.megaEvolution;
    if (mega && multiplier(mega.defensiveProfile, type.id) !== multiplier(focus.defensiveProfile, type.id)) {
      members.push(mega);
    }
    const peak = Math.max(1, ...members.map(set => multiplier(set.defensiveProfile, type.id)));
    return { type, members, covers, peak };
  });
  return rows.filter(({ members, peak }) => focus ? peak > 1 : members.length >= 2 || peak === 4)
    .sort((a, b) => (focus ? b.peak - a.peak : 0) || b.members.length - a.members.length ||
      a.covers.length - b.covers.length || b.peak - a.peak)
    .slice(0, 2)
    .map(({ type, members, covers }) => typeLine(type, [...members, ...covers], locale))
    .join(" ");
}

export function describeCandidateDefense(request: CopilotAnalysisRequest, id: string) {
  if (!request.typeLabels?.length) return "";
  const candidate = request.recommendationCandidates?.find(option => option.pokemonId === id);
  if (!candidate?.commonSet || !candidate.fit) return "";
  const { fit, commonSet } = candidate;
  const profile = createPokemonDefensiveProfile(candidate, commonSet.ability ?? "");
  const incoming = fit.resistsTeamThreats.find(type => multiplier(profile, type) < 1);
  const weakness = [...fit.addsUnansweredWeaknesses, ...fit.amplifiesTeamThreats, ...fit.weakTo]
    .find(type => multiplier(profile, type) > 1);
  const labels = [incoming, weakness].flatMap(type => {
    if (!type) return [];
    const label = request.typeLabels.find(entry => entry.id === type);
    return label ? [`${label.displayName} ${relation(multiplier(profile, type), request.locale)}`] : [];
  });
  if (!labels.length) return "";
  return request.locale === "ko"
    ? `기본 상성: ${labels.join(", ")}.`
    : `Defensive profile: ${labels.join(", ")}.`;
}

// Only repair literal, uniquely bound claims. A private audit entry may refer
// to a different subject than the sentence and cannot authorize a rewrite.
export function groundDefensiveClaims(text: string, request: CopilotAnalysisRequest) {
  if (!request.typeLabels?.length || !request.sets?.length || request.scope === "matchup") return text;
  const ko = request.locale === "ko";
  const owners = request.sets.flatMap(set => set.megaEvolution ? [set, set.megaEvolution] : [set]);
  const typeFor = (name: string) => request.typeLabels.find(t => t.displayName.toLowerCase() === name.toLowerCase());
  const ownerFor = (name: string) => {
    const matches = owners.filter(set => set.displayName.toLowerCase() === name.toLowerCase());
    return matches.length === 1 ? matches[0] : undefined;
  };

  // A type immunity is an absolute claim. Require both named parties and
  // avoid negation, projected effects, and item-dependent immunities.
  const unconditional = (name: string, type: CopilotTypeLabelSnapshot) => {
    const owner = ownerFor(name);
    if (!owner) return undefined;
    if (type.id === "ground" && "item" in owner && /^air[ -]?balloon$/i.test(String(owner.item))) return undefined;
    return owner;
  };
  const explainPair = (original: string, first: string, second: string, typeName: string, both: boolean) => {
    const type = typeFor(typeName);
    if (!type) return original;
    const a = unconditional(first, type), b = unconditional(second, type);
    if (!a || !b || a === b) return original;
    const x = multiplier(a.defensiveProfile, type.id), y = multiplier(b.defensiveProfile, type.id);
    if (x === 0 && (y === 0) === both) return original;
    const fact = (name: string, value: number) => {
      if (value === 0) return `${name} is immune to ${type.displayName}`;
      if (value === 1) return `${name} is neutral to ${type.displayName}`;
      return `${name} ${value > 1 ? "is weak to" : "resists"} ${type.displayName} (${relation(value, "en")})`;
    };
    return `${fact(a.displayName, x)} and ${fact(b.displayName, y)}`;
  };

  const immuneText = ko
    ? text.replace(/아군 ([가-힣 ]{1,25}?)의 ([가-힣]{1,6}) (?:면역|무효)(?:이나|나) ([가-힣 ]{1,25}?)의 ([가-힣]{1,20})(?=[을를] 활용)/gu,
      (original, name, typeName, other, ability) => {
        const type = typeFor(typeName);
        if (!type) return original;
        const member = unconditional(name, type);
        const ally = ownerFor(other);
        if (!member || !ally || multiplier(member.defensiveProfile, type.id) === 0 ||
            ally.abilityDisplayName !== ability || !ally.defensiveProfile.immunities.some(e => e.type === type.id && e.cause === "ability")) return original;
        return `아군 ${other}의 ${ability}`;
      })
    : text.replace(/(?:^|(?<=[.!?;]\s))([^.,!?;\n]{1,45}?) and ([^.,!?;\n]{1,45}?) give the team ([a-z]+)(?:-type)? immunity(?=\.|, while )/gi,
      (original, a, b, type) => explainPair(original, a, b, type, true))
      .replace(/(?:^|(?<=[.!?;]\s))([^.,!?;\n]{1,45}?) is immune to ([a-z]+)(?:-type)?(?: attacks| moves)?, but ([^.,!?;\n]{1,45}?) is not\./gi,
        (original, a, type, b) => explainPair(original.slice(0, -1), a, b, type, false) + ".");

  // In "A and B resist X and Y, respectively", keep both owners and the
  // recommendation intact. Only invert the labels for an exact crossed pair.
  const paired = ko
    ? /([^.,!?;\n]{1,80}?)(처럼|같이|은|는|이|가) 각각 ([가-힣]{1,6})( 또는 |과 |와 |·)([가-힣]{1,6})(에 저항하는 (?:동료|포켓몬)|에 저항합니다\.)/gu
    : /([^.,!?;\n]{1,80}?)( resist )([a-z]+)( and )([a-z]+)(,? respectively\.)/gi;
  const pairedText = immuneText.replace(paired, (original, names: string, join: string, first: string, _and: string, second: string, end: string, offset: number) => {
    const prefix = immuneText.slice(0, offset).split(/[.!?\n]/).pop() ?? "";
    if (ko ? /(?:라면|다면|경우|때는|상태에서)/u.test(prefix) : /\b(if|when|while|after|before|unless)\b/i.test(prefix)) return original;
    const parts = names.trim().split(ko ? /(?:와 |과 |·)/u : / and /i);
    if (parts.length !== 2) return original;
    const [a, b] = parts.map(ownerFor);
    const x = typeFor(first), y = typeFor(second);
    if (!a || !b || !x || !y) return original;
    const resists = (member: Defender, type: CopilotTypeLabelSnapshot) =>
      member.defensiveProfile.resistances.some(r => r.type === type.id);
    if (multiplier(a.defensiveProfile, x.id) < 1 || multiplier(b.defensiveProfile, y.id) < 1 || !resists(a, y) || !resists(b, x)) return original;
    return ko ? `${names}${join} 각각 ${second}·${first}${end}` : `${names}${join}${second} and ${first}${end}`;
  });

  const single = ko
    ? /^(.{1,45}?)[은는이가] ([가-힣]{1,6})(?: 타입)?(?: 공격| 기술)?(에 약합니다|에 저항합니다|[을를] 반감합니다|에 면역입니다|에 무효입니다)\.$/u
    : /^(.{1,45}?) (is weak to |resists |is immune to )([a-z]+)(?:-type)?(?: attacks| moves)?\.$/i;
  return pairedText.replace(/(?:^|(?<=[.!?\n]))[^.!?\n]{1,90}\./g, sentence => {
    const match = sentence.trimStart().match(single);
    if (!match) return sentence;
    const type = typeFor(match[ko ? 2 : 3]);
    if (!type) return sentence;
    const member = unconditional(match[1], type);
    if (!member) return sentence;
    const value = multiplier(member.defensiveProfile, type.id);
    const claim = match[ko ? 3 : 2];
    const correct = /weak|약/i.test(claim) ? value > 1 : /immune|면역|무효/i.test(claim) ? value === 0 : value > 0 && value < 1;
    return correct ? sentence : sentence.slice(0, sentence.length - match[0].length) + typeLine(type, [member], request.locale);
  });
}
