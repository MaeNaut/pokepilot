import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseShowdownStaticExport } from "./lib/showdownStaticExport.mjs";
import { readModData, mergeModData } from "./lib/showdownModData.mjs";

const SHOWDOWN_DATA_URL = "https://play.pokemonshowdown.com/data";
const SHOWDOWN_TEXT_URL = "https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text";
const SHOWDOWN_MODS_URL =
  "https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/mods";
const SOURCES = {
  abilities: `${SHOWDOWN_DATA_URL}/abilities.js`,
  baseLearnsets: `${SHOWDOWN_DATA_URL}/learnsets.json`,
  championsFormats: `${SHOWDOWN_MODS_URL}/champions/formats-data.ts`,
  championsItems: `${SHOWDOWN_MODS_URL}/champions/items.ts`,
  championsLearnsets: `${SHOWDOWN_MODS_URL}/champions/learnsets.ts`,
  items: `${SHOWDOWN_DATA_URL}/items.js`,
  pokedex: `${SHOWDOWN_DATA_URL}/pokedex.json`,
  teambuilderTables: `${SHOWDOWN_DATA_URL}/teambuilder-tables.js`,
};
const REGULATION_MD_FORMAT_ID = "gen9-regulation-md";
const LEGALITY_EXCLUDED_TIERS = new Set(["illegal"]);
const FLAT_RULE_BANNED_TAGS = new Set(["mythical", "restricted legendary"]);
const LEARNSET_PARENT_OVERRIDES = new Map([
  ["floettemega", "floetteeternal"],
]);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(projectRoot, "public", "data");

function normalizeId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeAssetId(value) {
  return value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/[\u2019']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function fetchSource(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000), redirect: "error" });

  if (!response.ok) {
    throw new Error(`Could not fetch ${url} (${response.status}).`);
  }

  return response.text();
}

async function fetchJson(url) {
  return JSON.parse(await fetchSource(url));
}

function readShowdownExport(source, exportName, sourceUrl) {
  try {
    return parseShowdownStaticExport(source, exportName, {
      presenceFields: exportName === "BattleItems" ? ["megaStone"] : [],
      scalarFields: ["name", "num", "desc", "shortDesc"],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not safely parse ${sourceUrl}: ${message}`);
  }
}

function compareCatalogEntries(first, second) {
  const firstNumber = first.number > 0 ? first.number : Number.MAX_SAFE_INTEGER;
  const secondNumber = second.number > 0 ? second.number : Number.MAX_SAFE_INTEGER;

  return firstNumber - secondNumber || first.name.localeCompare(second.name);
}

// Showdown now publishes descriptions separately from the numeric battle data.
export function withChampionsText(entries, texts) {
  return Object.fromEntries(Object.entries(entries).map(([id, entry]) => {
    const text = texts[id];
    const variant = text?.champions;
    const shortDesc = variant?.shortDesc ?? variant?.desc ?? text?.shortDesc ?? entry.shortDesc;
    const desc = variant?.desc ?? variant?.shortDesc ?? text?.desc ?? shortDesc ?? entry.desc;
    return [id, { ...entry, shortDesc, desc }];
  }));
}

function normalizeItems(rawItems) {
  return Object.entries(rawItems)
    .map(([showdownId, item]) => ({
      showdownId,
      assetId: normalizeAssetId(item.name ?? showdownId),
      name: item.name ?? showdownId,
      number: typeof item.num === "number" ? item.num : 0,
      description: item.desc ?? "",
      shortDescription: item.shortDesc ?? item.desc ?? "",
      isMegaStone: Boolean(item.megaStone),
    }))
    .filter((item) => item.assetId && item.name)
    .sort(compareCatalogEntries);
}

function normalizeAbilities(rawAbilities) {
  return Object.entries(rawAbilities)
    .map(([showdownId, ability]) => ({
      showdownId,
      name: ability.name ?? showdownId,
      number: typeof ability.num === "number" ? ability.num : 0,
      description: ability.desc ?? "",
      shortDescription: ability.shortDesc ?? ability.desc ?? "",
    }))
    .filter((ability) => ability.showdownId && ability.name)
    .sort(compareCatalogEntries);
}

function countBraceDelta(line) {
  return (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0);
}

function parseTopLevelObjectBlocks(text) {
  const blocks = new Map();
  let activeKey = null;
  let activeDepth = 0;
  let activeLines = [];

  for (const line of text.split(/\r?\n/)) {
    if (!activeKey) {
      const match = line.match(/^\s*([a-z0-9]+):\s*\{/);

      if (!match) {
        continue;
      }

      activeKey = normalizeId(match[1]);
      activeDepth = countBraceDelta(line);
      activeLines = [];

      if (activeDepth <= 0) {
        blocks.set(activeKey, "");
        activeKey = null;
      }

      continue;
    }

    activeDepth += countBraceDelta(line);

    if (activeDepth <= 0) {
      blocks.set(activeKey, activeLines.join("\n"));
      activeKey = null;
      activeDepth = 0;
      activeLines = [];
      continue;
    }

    activeLines.push(line);
  }

  return blocks;
}

function extractTsStringField(block, fieldName) {
  const pattern = new RegExp(`${fieldName}\\s*:\\s*(?:"([^"]+)"|'([^']+)'|null)`);
  const match = block.match(pattern);

  if (!match) {
    return undefined;
  }

  return match[1] ?? match[2] ?? null;
}

function parseFormatsData(text) {
  const entries = new Map();

  for (const [key, block] of parseTopLevelObjectBlocks(text)) {
    const tier = extractTsStringField(block, "tier");
    const isNonstandard = extractTsStringField(block, "isNonstandard");

    entries.set(key, {
      tier: typeof tier === "string" ? tier : undefined,
      isNonstandard:
        typeof isNonstandard === "string"
          ? isNonstandard
          : isNonstandard === null
            ? null
            : undefined,
    });
  }

  return entries;
}

function parseLearnsets(text) {
  const entries = new Map();

  for (const [key, block] of parseTopLevelObjectBlocks(text)) {
    const moves = new Set();

    for (const line of block.split(/\r?\n/)) {
      const match = line.match(/^\s*([a-z0-9]+):\s*\[/);

      if (match) {
        moves.add(normalizeId(match[1]));
      }
    }

    if (moves.size > 0) {
      entries.set(key, moves);
    }
  }

  return entries;
}

function parseItems(text) {
  const itemIds = new Set();

  for (const [key, block] of parseTopLevelObjectBlocks(text)) {
    if (typeof extractTsStringField(block, "isNonstandard") !== "string") {
      itemIds.add(key);
    }
  }

  return itemIds;
}

function parseTeamBuilderTable(text) {
  const prefix = "JSON.parse('";
  const start = text.indexOf(prefix);
  const end = text.lastIndexOf("');");

  if (start < 0 || end <= start) {
    return null;
  }

  try {
    return JSON.parse(text.slice(start + prefix.length, end).replace(/\\'/g, "'"));
  } catch {
    return null;
  }
}

function parseTeamBuilderItems(text) {
  const table = parseTeamBuilderTable(text);
  const rawItems = table?.champions?.items ?? table?.items;

  if (!Array.isArray(rawItems)) {
    return new Set();
  }

  return new Set(
    rawItems
      .filter((item) => typeof item === "string")
      .map(normalizeId)
      .filter(Boolean),
  );
}

function parseAbilityValue(value) {
  if (typeof value === "string") {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap(parseAbilityValue);
  }

  if (value && typeof value === "object") {
    return Object.values(value).flatMap(parseAbilityValue);
  }

  return [];
}

function isLegalPokemon(formatsEntry, pokedexEntry) {
  if (
    formatsEntry.tier &&
    LEGALITY_EXCLUDED_TIERS.has(formatsEntry.tier.toLowerCase())
  ) {
    return false;
  }

  if (formatsEntry.isNonstandard) {
    return false;
  }

  return !pokedexEntry?.tags?.some((tag) =>
    FLAT_RULE_BANNED_TAGS.has(String(tag).toLowerCase()),
  );
}

function getLearnsetMoves(entry) {
  if (!entry?.learnset || typeof entry.learnset !== "object") {
    return null;
  }

  const moves = Object.keys(entry.learnset).map(normalizeId).filter(Boolean);
  return moves.length > 0 ? new Set(moves) : null;
}

function sortedValues(values) {
  return [...values].sort();
}

function sortedSetEntries(entries) {
  return [...entries]
    .filter(([, values]) => values.size > 0)
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([key, values]) => [key, sortedValues(values)]);
}

export function buildRegulationMdSnapshot({
  baseLearnsets,
  championsFormatsText,
  championsItemsText,
  championsLearnsetsText,
  pokedex,
  teambuilderTablesText,
}) {
  const formatsData = parseFormatsData(championsFormatsText);
  const championsLearnsets = parseLearnsets(championsLearnsetsText);
  const knownPokemonIds = new Set(formatsData.keys());
  const pokemonIds = new Set();

  for (const [pokemonId, entry] of formatsData) {
    if (isLegalPokemon(entry, pokedex[pokemonId])) {
      pokemonIds.add(pokemonId);
    }
  }

  // Gender variants omitted from format tables inherit legality, not abilities.
  for (const [pokemonId, species] of Object.entries(pokedex)) {
    const parent = normalizeId(species.baseSpecies);
    if (!formatsData.has(pokemonId) && parent && pokemonIds.has(parent) &&
      (species.gender === "M" || species.gender === "F") && isLegalPokemon({}, species) &&
      !species.isNonstandard) {
      pokemonIds.add(pokemonId);
      knownPokemonIds.add(pokemonId);
    }
  }

  const relevantPokemonIds = new Set(pokemonIds);

  for (const pokemonId of pokemonIds) {
    const baseSpeciesId =
      LEARNSET_PARENT_OVERRIDES.get(pokemonId) ??
      normalizeId(pokedex[pokemonId]?.baseSpecies);

    if (baseSpeciesId) {
      relevantPokemonIds.add(baseSpeciesId);
    }
  }

  const abilityByPokemon = new Map();
  const moveByPokemon = new Map();

  for (const pokemonId of relevantPokemonIds) {
    const abilities = new Set(
      parseAbilityValue(pokedex[pokemonId]?.abilities)
        .map(normalizeId)
        .filter(Boolean),
    );

    if (abilities.size > 0) {
      abilityByPokemon.set(pokemonId, abilities);
    }

    const baseMoves = getLearnsetMoves(baseLearnsets[pokemonId]);

    if (baseMoves) {
      moveByPokemon.set(pokemonId, baseMoves);
    }
  }

  for (const [pokemonId, moves] of championsLearnsets) {
    if (relevantPokemonIds.has(pokemonId)) {
      moveByPokemon.set(pokemonId, moves);
    }
  }

  for (const pokemonId of pokemonIds) {
    const parent = normalizeId(pokedex[pokemonId]?.baseSpecies);
    const parentMoves = championsLearnsets.get(parent) ?? moveByPokemon.get(parent);
    if (parentMoves && !championsLearnsets.has(pokemonId) &&
      (championsLearnsets.has(parent) || !moveByPokemon.has(pokemonId))) {
      moveByPokemon.set(pokemonId, new Set(parentMoves));
    }
  }

  for (const [pokemonId, parentId] of LEARNSET_PARENT_OVERRIDES) {
    const parentMoves = moveByPokemon.get(parentId);

    if (!pokemonIds.has(pokemonId) || !parentMoves) {
      continue;
    }

    moveByPokemon.set(
      pokemonId,
      new Set([...(moveByPokemon.get(pokemonId) ?? []), ...parentMoves]),
    );
  }

  const tableItems = parseTeamBuilderItems(teambuilderTablesText);
  const itemIds =
    tableItems.size > 0 ? tableItems : parseItems(championsItemsText);
  const snapshot = {
    schemaVersion: 1,
    formatId: REGULATION_MD_FORMAT_ID,
    dataMod: "champions",
    generatedAt: Date.now(),
    sources: {
      baseLearnsets: SOURCES.baseLearnsets,
      championsFormats: SOURCES.championsFormats,
      championsItems: SOURCES.championsItems,
      championsLearnsets: SOURCES.championsLearnsets,
      pokedex: SOURCES.pokedex,
      teambuilderTables: SOURCES.teambuilderTables,
    },
    pokemonIds: sortedValues(pokemonIds),
    knownPokemonIds: sortedValues(knownPokemonIds),
    itemIds: sortedValues(itemIds),
    abilityByPokemon: sortedSetEntries(abilityByPokemon),
    moveByPokemon: sortedSetEntries(moveByPokemon),
  };

  if (
    snapshot.pokemonIds.length < 50 ||
    snapshot.knownPokemonIds.length < snapshot.pokemonIds.length ||
    snapshot.itemIds.length < 20 ||
    snapshot.abilityByPokemon.length < 50 ||
    snapshot.moveByPokemon.length < 50
  ) {
    throw new Error("Generated Regulation M-D snapshot failed its sanity checks.");
  }

  return snapshot;
}

async function writeDataFile(filename, payload, directory = outputDirectory) {
  await writeFile(
    resolve(directory, filename),
    `${JSON.stringify(payload)}\n`,
    "utf8",
  );
}

// The Worker and the local estimate share a small projection, not the full species/move database.
async function writeBattleReference(moves, abilities, regulation, root = projectRoot) {
  const ko = JSON.parse(await readFile(resolve(projectRoot, "src/i18n/data/ko-game-data.json"), "utf8"));
  const legal = new Set(regulation.abilityByPokemon.flatMap(([, ids]) => ids));
  const entryStageEffects = abilities
    .filter(a => legal.has(a.showdownId) && /on switch-in.*\bstages?\b/i.test(a.shortDescription))
    .map(a => ({
      id: a.showdownId, name: a.name, ko: ko.abilities[a.showdownId],
      effect: a.description || a.shortDescription,
    }));
  const targets = {};
  const targetRules = {};
  const fields = {};
  for (const [id, move] of Object.entries(moves)) {
    if (move.target) (targets[move.target] ??= []).push(id);
    // These targets cannot be selected by position. Candidate text may be truncated.
    if (move.target === "randomNormal" || move.target === "scripted") {
      const { priority, desc } = move;
      targetRules[id] = { priority, desc };
    }
    if (move.weather || move.terrain || move.pseudoWeather) {
      const { name, weather, terrain, pseudoWeather, desc } = move;
      fields[id] = { name, weather, terrain, pseudoWeather, desc };
    }
  }
  await writeFile(
    resolve(root, "server", "battleReference.generated.json"),
    `${JSON.stringify({ targets, targetRules, fields, entryStageEffects })}\n`,
    "utf8",
  );
}

export async function generateShowdownCatalogs(root = projectRoot, itemMechanics) {
  const directory = resolve(root, "public/data");
  const [
    abilitySource,
    baseLearnsets,
    championsFormatsText,
    championsItemsText,
    championsLearnsetsText,
    itemSource,
    pokedex,
    teambuilderTablesText,
  ] = await Promise.all([
    fetchSource(SOURCES.abilities),
    fetchJson(SOURCES.baseLearnsets),
    fetchSource(SOURCES.championsFormats),
    itemMechanics ?? fetchSource(SOURCES.championsItems),
    fetchSource(SOURCES.championsLearnsets),
    fetchSource(SOURCES.items),
    fetchJson(SOURCES.pokedex),
    fetchSource(SOURCES.teambuilderTables),
  ]);
  const rawItems = readShowdownExport(itemSource, "BattleItems", SOURCES.items);
  const rawAbilities = readShowdownExport(
    abilitySource,
    "BattleAbilities",
    SOURCES.abilities,
  );
  const generatedAt = new Date().toISOString();
  const [baseMoves, modMoves, moveText, itemText, abilityText] = await Promise.all([
    fetchJson(`${SHOWDOWN_DATA_URL}/moves.json`),
    fetchSource(`${SHOWDOWN_MODS_URL}/champions/moves.ts`).then(readModData),
    ...["moves", "items", "abilities"].map(name =>
      fetchSource(`${SHOWDOWN_TEXT_URL}/${name}.ts`).then(readModData)),
  ]);
  // Battle Bond is a separate, non-trainable Greninja in Champions.
  const battleSpecies = { ...pokedex, greninja: {
    ...pokedex.greninja,
    abilities: Object.fromEntries(Object.entries(pokedex.greninja.abilities)
      .filter(([, ability]) => ability !== "Battle Bond")),
  } };
  const moves = withChampionsText(mergeModData(baseMoves, modMoves), moveText);
  const snapshot = buildRegulationMdSnapshot({
    baseLearnsets, championsFormatsText, championsItemsText,
    championsLearnsetsText, pokedex: battleSpecies, teambuilderTablesText,
  });
  if (!["greninjabond", "heatranmega", "tatsugiricurlymega", "latiasmega", "latiosmega"]
    .every(id => snapshot.pokemonIds.includes(id)) ||
    !snapshot.itemIds.includes("assaultvest") || moves.rockslide.accuracy !== 95 ||
    !moves.rockslide.shortDesc || !itemText.heatranite || !abilityText.specialorder) {
    throw new Error("Missing Champions M-D species, items, move data or descriptions.");
  }

  const abilities = normalizeAbilities(withChampionsText(rawAbilities, abilityText));
  await mkdir(directory, { recursive: true });
  await mkdir(resolve(root, "server"), { recursive: true });
  await Promise.all([
    writeBattleReference(moves, abilities, snapshot, root),
    writeDataFile("showdown-battle-md.json", {
      species: battleSpecies,
      moves,
    }, directory),
    writeDataFile("showdown-items-md.json", {
      schemaVersion: 1,
      generatedAt,
      source: SOURCES.items,
      items: normalizeItems(withChampionsText(rawItems, itemText)),
    }, directory),
    writeDataFile("showdown-abilities-md.json", {
      schemaVersion: 1,
      generatedAt,
      source: SOURCES.abilities,
      abilities,
    }, directory),
    writeDataFile("showdown-regulation-md.json", snapshot, directory),
  ]);

  console.log("Generated compact Showdown catalogs and Regulation M-D snapshot.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--reference-only")) {
    const readData = async name => JSON.parse(await readFile(resolve(outputDirectory, name), "utf8"));
    const [battle, catalog, regulation] = await Promise.all([
      readData("showdown-battle-md.json"),
      readData("showdown-abilities-md.json"),
      readData("showdown-regulation-md.json"),
    ]);
    await writeBattleReference(battle.moves, catalog.abilities, regulation);
  } else {
    await generateShowdownCatalogs();
  }
}
