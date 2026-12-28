import { isDeepStrictEqual as equal } from "node:util";
import { createPokemonIndex } from "../../src/api/pokemonIndex.ts";
import { normalizeShowdownSnapshot } from "../../src/api/showdownData.ts";
import { translateGameName } from "../../src/i18n/gameTranslations.ts";

export const paths = {
  regulation: "public/data/showdown-regulation-md.json",
  battle: "public/data/showdown-battle-md.json",
  items: "public/data/showdown-items-md.json",
  abilities: "public/data/showdown-abilities-md.json",
  reference: "server/battleReference.generated.json",
};

export function compareSources(config, current) {
  const review = [...current.review];
  const hold = [];
  for (const [key, hash] of Object.entries(config.fingerprints)) {
    if (current.fingerprints[key] !== hash) {
      (["roster", "items"].includes(key) ? hold : review).push("Changed source: " + key);
    }
  }
  for (const id of Object.keys(config.notices)) {
    if (!current.notices[id]) review.push("Missing tracked notice: " + id);
  }
  for (const format of current.formats) {
    if (format.season !== current.season || !format.count) hold.push("Season transition: " + format.format);
  }
  return { review, hold };
}

const lookup = rows => Object.fromEntries(rows.map(row => [row.showdownId, row]));
const changedIds = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])]
  .filter(id => !equal(before[id], after[id]));
const withoutTime = data => ({ ...data, generatedAt: undefined });

export function compareCatalogs(before, after, official) {
  const rules = after.regulation;
  const old = before.regulation;
  const hold = [];
  for (const field of ["formatId", "schemaVersion", "dataMod", "pokemonIds", "itemIds", "abilityByPokemon"]) {
    if (!equal(old[field], rules[field])) hold.push("Review rules: " + field);
  }
  const movesBefore = Object.fromEntries(old.moveByPokemon);
  const movesAfter = Object.fromEntries(rules.moveByPokemon);
  const allowedMoves = new Set(old.moveByPokemon.flatMap(([, ids]) => ids));
  const changedLearnsets = changedIds(movesBefore, movesAfter);
  if (changedLearnsets.some(id => !movesBefore[id] || !movesAfter[id]?.length ||
    movesAfter[id].some(move => !allowedMoves.has(move) || !after.battle.moves[move]) ||
    Math.abs(movesBefore[id].length - movesAfter[id].length) > 8)) hold.push("Unsupported learnset change");

  const { speciesById } = normalizeShowdownSnapshot(after.battle.species, after.battle.moves);
  const selectable = createPokemonIndex(speciesById)
    .filter(entry => entry.isSelectorOption && rules.pokemonIds.includes(entry.showdownId));
  const numbers = selectable.map(entry => entry.sortNumber).sort();
  const expected = official.roster.map(([id]) => Number(id.split("-")[0])).sort();
  if (!equal(numbers, expected)) hold.push("Official roster mismatch");
  const names = rules.itemIds.map(id => translateGameName("ko", "items", id, "MISSING"));
  if (!equal(names.sort(), [...official.items].sort())) hold.push("Official items mismatch");

  const delta = {
    learnsets: changedLearnsets,
    species: changedIds(before.battle.species, after.battle.species),
    moves: changedIds(before.battle.moves, after.battle.moves),
    items: changedIds(lookup(before.items.items), lookup(after.items.items)),
    abilities: changedIds(lookup(before.abilities.abilities), lookup(after.abilities.abilities)),
  };
  // A damaged upstream export must never silently erase entries or replace the catalog wholesale.
  for (const [field, ids] of Object.entries(delta)) {
    if (ids.length > 50 || ids.some(id => !/^[a-z0-9]+$/.test(id))) hold.push("Unexpected delta: " + field);
    if (field === "learnsets") continue;
    const table = ["items", "abilities"].includes(field) ? lookup(after[field][field]) : after.battle[field];
    if (ids.some(id => !table[id]?.name)) hold.push("Missing entries: " + field);
  }
  const changed = Object.keys(paths).filter(key => !equal(withoutTime(before[key]), withoutTime(after[key])));
  return { changed, delta, hold };
}
