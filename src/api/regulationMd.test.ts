import { describe, expect, it } from "vitest";
import legality from "../../public/data/showdown-regulation-md.json";
import battle from "../../public/data/showdown-battle-md.json";

describe("M-D data contract", () => {
  it("includes the new Pokemon and Mega forms", () => {
    expect(legality.pokemonIds).toEqual(expect.arrayContaining([
      "greninjabond", "dondozo", "latiasmega", "latiosmega", "heatranmega",
      "tatsugiricurlymega", "tatsugiridroopymega", "tatsugiristretchymega",
    ]));
    expect(legality.itemIds).toEqual(expect.arrayContaining([
      "assaultvest", "choiceband", "choicespecs", "flameorb", "toxicorb",
      "heatranite", "tatsugirinite", "latiasite", "latiosite",
    ]));
    expect(battle.species.heatranmega.abilities[0]).toBe("Water Compaction");
    expect(battle.species.tatsugiricurlymega.abilities[0]).toBe("Special Order");
    expect(Object.values(battle.species.greninja.abilities)).not.toContain("Battle Bond");
    expect(Object.values(battle.species.greninjabond.abilities)).toEqual(["Battle Bond"]);
    for (const id of ["rillaboom", "indeedeef", "baxcaliburmega", "golisopodmega", "salamencemega", "absolmegaz", "garchompmegaz", "lucariomegaz"]) {
      expect(legality.pokemonIds).toContain(id);
    }
    expect(battle.species.golisopodmega.abilities[0]).toBe("Tough Claws");
  });
  it("uses Champions move overrides in calculation input", () => {
    expect(battle.moves.rockslide).toMatchObject({ accuracy: 95, secondary: { chance: 20 } });
    expect(battle.moves.rockslide.shortDesc).toContain("20%");
    for (const move of [battle.moves.screech, battle.moves.steelwing, battle.moves.metalsound, battle.moves.frostbreath]) {
      expect(move.accuracy).toBe(100);
    }
    const moves = new Map(legality.moveByPokemon as [string, string[]][]);
    expect(moves.get("hydreigon")).toContain("roost");
    expect(moves.get("emboar")).toContain("slackoff");
    expect(battle.moves.slash.basePower).toBe(80);
    expect(battle.moves.meteorassault.basePower).toBe(170);
    expect(battle.moves.wish.pp).toBe(5);
    expect(battle.moves.strengthsap.pp).toBe(5);
    expect(battle.moves.doubleshock.flags.punch).toBe(1);
  });
});
