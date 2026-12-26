import type { CopilotAnalysisRequest } from "../src/utils/copilotContracts.js";
import { normalizeShowdownId } from "../src/api/showdownIds.js";
import { serializePokePilotModelRequest } from "./pokepilotModelInput.js";
import {
  getPokePilotLocaleInstructions,
  getPokePilotScopeInstructions,
  pokepilotCommonInstructions,
} from "./pokepilotPrompts.js";

const conversionAbilities = new Set(["aerilate", "pixilate", "refrigerate", "galvanize"]);

// These are questions, not inferred game facts. Keep user strings out of developer messages.
function getMechanicChecks(request: CopilotAnalysisRequest) {
  if (request.scope === "matchup" || request.scope === "recommendation") return "";
  const roster = request.sets;
  const focus = request.scope === "team" ? roster : roster.filter(set => set.slotIndex === request.selectedSlot);
  if (!focus.length) return "";

  const abilityIds = (set: CopilotAnalysisRequest["sets"][number]) =>
    [set.ability, set.megaEvolution?.ability].map(id => normalizeShowdownId(id ?? ""));
  const abilities = new Set(focus.flatMap(abilityIds));
  const moves = new Set(focus.flatMap(set => set.moves.map(move => normalizeShowdownId(move.id))));
  const selectedMove = (set: CopilotAnalysisRequest["sets"][number], id: string) =>
    set.moves.some(move => normalizeShowdownId(move.id) === id);
  const checks: string[] = [];
  if (request.scope === "optimization") {
    const plan = request.optimization;
    if (plan?.mode === "general" && Object.values(plan.currentBuild.evs).every(points => points === 0) &&
        plan.candidates.some(candidate => candidate.evTotal > 0)) {
      checks.push("Current investment is zero. Evaluate what a new allocation enables; leave its description to the app.");
    }
  } else {
    const doubles = request.battleFormat === "doubles";
    if (doubles && (abilities.has("commander") || moves.has("orderup")) &&
        roster.some(partner => normalizeShowdownId(partner.ability ?? "") === "commander" &&
          roster.some(user => user !== partner && selectedMove(user, "orderup")))) {
      checks.push("Contrast the Commander pair with any form that loses Commander. Name Order Up, which stat the user gains for this partner form and who cannot act or switch during Commander.");
    }
    if (doubles && moves.has("ragefist") && roster.length > 1) {
      checks.push("Check whether an ally can deliberately land multiple hits on the Rage Fist user. If supported, name both moves, order, cost to the target and reset condition.");
    }
    if (abilities.has("sandstream") && roster.some(set => normalizeShowdownId(set.item ?? "") === "focussash")) {
      checks.push("Name the Focus Sash holder and check if Sandstorm can break its full-HP condition, including exemptions and timing.");
    }
    // Incidental weather should not displace a more important team interaction.
    const setters = ["drizzle", "drought", "snowwarning", "sandstream"];
    const competingWeather = setters.some(id => abilities.has(id)) &&
      new Set(roster.flatMap(abilityIds).filter(id => setters.includes(id))).size > 1;
    const manualWeather = ["raindance", "sunnyday", "snowscape", "sandstorm"].some(id => moves.has(id));
    if (competingWeather || manualWeather) {
      checks.push("Name actual setters and selected attacks or screens that change with each weather. Check partners after a switch and lost benefits. Keep every beneficiary inside the named lineup or specify whom it replaces.");
    } else if (abilities.has("drizzle") && roster.some(set => selectedMove(set, "electroshot"))) {
      checks.push("Explain when Electro Shot skips charging, who supplies the rain and what happens if it expires.");
    }
    if (abilities.has("grassysurge") && roster.some(set => selectedMove(set, "earthquake"))) {
      checks.push("Check Earthquake under the terrain for each grounded target. Grounding here concerns the recipient, not the attacker. Do not generalize to all Ground attacks.");
    }
  }
  // A teammate can use the same attack with a different effective type.
  const owners = request.scope === "optimization" ? focus : roster;
  if (owners.some(set => abilityIds(set).some(id => conversionAbilities.has(id)) &&
      set.moves.some(move => move.type === "normal" && move.category !== "status" && moves.has(normalizeShowdownId(move.id))))) {
    checks.push("Identify the ability, transformed attack and effective type in the correct form before judging that attack's role or cost of removal.");
  }
  if (request.scope !== "optimization" && abilities.has("illusion")) {
    checks.push("Explain Illusion, the last eligible party member and what the user can imitate.");
  }
  return checks.length
    ? "Cover the following explicitly in the opening analysis, not just the private audit. Use only supported effects. " + checks.join(" ")
    : "";
}

// Shared by the provider request and the local, key-free estimate worker.
export function createPokePilotPromptParts(request: CopilotAnalysisRequest) {
  const modelRequest = {
    ...request,
    battleRules: {
      activePokemonPerSide: request.battleFormat === "singles" ? 1 : 2,
      activeAlliesPerPokemon: request.battleFormat === "singles" ? 0 : 1,
      selectedPokemonPerBattle: request.battleFormat === "singles" ? 3 : 4,
      maximumActivatedMegas: 1,
    },
  };
  const modelInput = serializePokePilotModelRequest(modelRequest);
  return {
    common: pokepilotCommonInstructions,
    scope: getPokePilotScopeInstructions(request.scope, request.battleFormat),
    locale: [modelInput.instructions, getPokePilotLocaleInstructions(request.locale), getMechanicChecks(request)]
      .filter(Boolean).join("\n\n"),
    data: modelInput.text,
  };
}
