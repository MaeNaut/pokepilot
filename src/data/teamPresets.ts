import singlesText from "../../public/help/singles-team.txt?raw";
import doublesText from "../../public/help/doubles-team.txt?raw";
import { parseShowdownTeam } from "../utils/showdownText";
import { getPreferredPokeApiId, toPokemonLookupId } from "../utils/pokemonAliases";

export const TEAM_PRESETS = ([
  { id: "golisopod", nameKey: "team.golisopodExample", battleFormat: "singles", showdownText: singlesText },
  { id: "regidrago", nameKey: "team.regidragoExample", battleFormat: "doubles", showdownText: doublesText },
] as const).map(({ showdownText, ...preset }) => ({
  ...preset,
  showdownText,
  pokemon: parseShowdownTeam(showdownText).map((set) => {
    const pokemonId = getPreferredPokeApiId(set.pokemonName) ?? toPokemonLookupId(set.pokemonName);
    return {
      pokemonId,
      name: set.pokemonName,
      iconFallbackSpriteUrls: [`https://play.pokemonshowdown.com/sprites/gen5/${pokemonId}.png`],
    };
  }),
}));

export type TeamPreset = (typeof TEAM_PRESETS)[number];
