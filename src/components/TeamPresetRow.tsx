import type { TeamPreset } from "../data/teamPresets";
import { useLocalization } from "../i18n/useLocalization";
import type { DataLoadStatus, PokemonIndexEntry } from "../types";
import { getPokeApiChampionsSpriteUrl } from "../utils/pokemonSprites";
import { PokemonIcon } from "./PokemonIcon";

export function TeamPresetRow({ preset, pokemonIndex, indexStatus, onSelect }: {
  preset: TeamPreset;
  pokemonIndex: readonly PokemonIndexEntry[];
  indexStatus: DataLoadStatus;
  onSelect: (preset: TeamPreset) => void;
}) {
  const { t } = useLocalization();
  const name = t(preset.nameKey);
  const loading = indexStatus === "idle" || indexStatus === "loading";
  return (
    <button className="saved-team-row team-preset-row" type="button"
      aria-label={t("team.loadNamed", { name })} disabled={indexStatus !== "ready"} onClick={() => onSelect(preset)}>
      <span className="saved-team-header-row">
        <span className="saved-team-name-button">{name}</span>
        <small>{t(`battleFormat.${preset.battleFormat}`)}</small>
      </span>
      <span className="saved-team-preview" aria-hidden="true">
        {preset.pokemon.map((pokemon, index) => {
          const entry = pokemonIndex.find((item) => item.name === pokemon.pokemonId);
          // Alternate forms share a dex number. PokemonIcon resolves their form-specific IDs.
          const iconSpriteUrl = entry?.formKind === "base" ? getPokeApiChampionsSpriteUrl(entry.sortNumber) : undefined;
          return (
            <span className="saved-team-preview-slot" key={index}>
              {!loading && <PokemonIcon pokemon={{ ...pokemon, iconSpriteUrl }} />}
            </span>
          );
        })}
      </span>
    </button>
  );
}
