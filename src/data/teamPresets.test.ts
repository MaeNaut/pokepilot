import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { TEAM_PRESETS } from "./teamPresets";
import { parseShowdownTeam } from "../utils/showdownText";

describe("public team presets", () => {
  it("offers one preset per format with distinct selection IDs", () => {
    expect(TEAM_PRESETS.map(team => team.battleFormat)).toEqual(["singles", "doubles"]);
    expect(new Set(TEAM_PRESETS.map(team => team.id)).size).toBe(TEAM_PRESETS.length);
  });

  it.each(TEAM_PRESETS)("uses the published $battleFormat team including its sixth member", (preset) => {
    const text = readFileSync(new URL(`../../public/help/${preset.battleFormat}-team.txt`, import.meta.url), "utf8");
    expect(preset.showdownText).toBe(text);
    expect(preset.pokemon).toHaveLength(6);
    expect(preset.pokemon.map(p => p.name)).toEqual(parseShowdownTeam(text).map(set => set.pokemonName));
    expect(preset.pokemon.map(p => p.pokemonId)).toEqual(preset.battleFormat === "singles"
      ? ["golisopod", "garchomp", "primarina", "meowscarada", "latios", "heatran"]
      : ["regidrago", "whimsicott", "charizard", "rillaboom", "sneasler", "gholdengo"]);
  });
});
