import { describe, expect, it } from "vitest";
import {
  compactCopilotMechanicEffect,
  createCopilotMechanicsSnapshot,
  type CopilotMechanicsSetInput,
} from "./copilotMechanics";

function createSet(
  overrides: Partial<CopilotMechanicsSetInput> = {},
): CopilotMechanicsSetInput {
  return {
    abilities: [],
    itemId: null,
    itemDisplayName: null,
    moves: [],
    ...overrides,
  };
}

describe("PokePilot mechanics dictionary", () => {
  it.each(["Fails unless the weather is Snow.", "Fails if the user moves last this turn."])(
    "keeps a trailing activation requirement when the description is too long: %s", requirement => {
      const effect = "Protects the user's side for 5 turns.";
      const text = [effect, "Critical hits ignore this protection. ".repeat(16), requirement].join(" ");
      const compact = compactCopilotMechanicEffect(text)!;
      expect(compact.length).toBeLessThanOrEqual(500);
      expect(compact.startsWith(effect)).toBe(true);
      expect(compact.endsWith(requirement)).toBe(true);
      expect(compactCopilotMechanicEffect(compact)).toBe(compact);
    },
  );

  it("preserves short effects and bounds unusually long exclusion lists", () => {
    const effect = "Has a chance to protect the user. Fails if the user moves last.";
    expect(compactCopilotMechanicEffect(effect)).toBe(effect);
    const long = "Uses the target's move. Fails if it is " + "an excluded move, ".repeat(48);
    expect(compactCopilotMechanicEffect(long)).toBe(long.slice(0, 497).trimEnd() + "...");
  });

  it("keeps screen duration with the activation requirement and does not displace delayed healing", () => {
    const duration = "Lasts for 8 turns if the user is holding Light Clay. Fails unless the weather is Snow.";
    expect(compactCopilotMechanicEffect("Removable with a move. ".repeat(23) + duration)?.endsWith(duration)).toBe(true);
    const healing = "The effect persists until an eligible replacement switches in.";
    const text = "Healing happens before hazards. ".repeat(13) + healing +
      " Fails if the user is the last unfainted Pokemon in its party.";
    expect(compactCopilotMechanicEffect(text)).toContain(healing);
  });

  it("deduplicates selected mechanics without deriving team strategy", () => {
    const mechanics = createCopilotMechanicsSnapshot([
      createSet({
        abilities: [
          {
            id: "illusion",
            displayName: "Illusion",
            effect: "Appears as the last non-fainted party Pokemon.",
          },
          {
            id: "contrary",
            displayName: "Contrary",
            effect: "If this Pokemon has a stat stage raised it is lowered instead, and vice versa.",
          },
        ],
        itemId: "choicescarf",
        itemDisplayName: "Choice Scarf",
        itemEffect: "Raises Speed but locks the holder into one move.",
        moves: [
          {
            id: "round",
            displayName: "Round",
            description:
              "Power doubles and the user moves immediately after an ally that already used Round this turn.",
            tags: ["Sound", "Sound", "Priority 0"],
            target: "any-adjacent",
            targetStatChanges: [{ stat: "attack", stages: -1 }],
            fieldEffects: [{ kind: "weather", id: "rain" }],
          },
        ],
      }),
      createSet({
        moves: [
          {
            id: "round",
            displayName: "Round",
            description:
              "Power doubles and the user moves immediately after an ally that already used Round this turn.",
            tags: ["Sound"],
          },
          {
            id: "hypervoice",
            displayName: "Hyper Voice",
            description: "No additional effect.",
            tags: ["Sound", "Spread: Foes"],
          },
        ],
      }),
    ]);

    expect(mechanics).toEqual({
      moves: [
        {
          id: "round",
          displayName: "Round",
          effect:
            "Power doubles and the user moves immediately after an ally that already used Round this turn.",
          tags: ["Sound", "Priority 0"],
          target: "any-adjacent",
          targetStatChanges: [{ stat: "attack", stages: -1 }],
          fieldEffects: [{ kind: "weather", id: "rain" }],
        },
        {
          id: "hypervoice",
          displayName: "Hyper Voice",
          tags: ["Sound", "Spread: Foes"],
        },
      ],
      abilities: [
        {
          id: "illusion",
          displayName: "Illusion",
          effect: "Appears as the last non-fainted party Pokemon.",
        },
        {
          id: "contrary",
          displayName: "Contrary",
          effect: "If this Pokemon has a stat stage raised it is lowered instead, and vice versa.",
          statChangeMode: "reverse",
        },
      ],
      items: [
        {
          id: "choicescarf",
          displayName: "Choice Scarf",
          effect: "Raises Speed but locks the holder into one move.",
        },
      ],
    });
    expect(Object.keys(mechanics)).not.toContain("interactionFacts");
  });

  it("keeps unknown selected elements instead of inventing fallback effects", () => {
    const mechanics = createCopilotMechanicsSnapshot([
      createSet({
        abilities: [{ id: "newability", displayName: "New Ability" }],
        itemId: "newitem",
        itemDisplayName: "New Item",
        moves: [{ id: "newmove", displayName: "New Move" }],
      }),
    ]);

    expect(mechanics).toEqual({
      moves: [{ id: "newmove", displayName: "New Move" }],
      abilities: [{ id: "newability", displayName: "New Ability" }],
      items: [{ id: "newitem", displayName: "New Item" }],
    });
  });

  it("recognizes the canonical Simple stat-stage multiplier", () => {
    const mechanics = createCopilotMechanicsSnapshot([
      createSet({
        abilities: [{
          id: "simple",
          displayName: "Simple",
          effect: "When one of this Pokemon's stat stages is raised or lowered, the amount is doubled.",
        }],
      }),
    ]);

    expect(mechanics.abilities[0]).toMatchObject({ statChangeMode: "double" });
  });
});
