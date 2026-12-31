import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { upgradeFarm } from "./migrate";
import { parseClientMessage } from "./protocol";
import { type Farm, newFarm, NO_CROPS, NO_OUTFIT, type Outfit, PHASE_16_START, PHASE_8_START, seatFarm } from "./state";
import { testWorld } from "./testWorld";
import { BLUEPRINTS, CHOICE_LEVEL, CROSSBOW, WORKBENCH } from "./tuning";
import { canBuyBlueprint, fittedTo, owedChoices, specialsOf } from "./workshop";

const AT_BENCH = { x: WORKBENCH.x, z: WORKBENCH.z + 1 };
const FAR = { x: WORKBENCH.x + 9, z: WORKBENCH.z + 9 };
const rich = { money: 1000, materials: { slime: 9, feathers: 9, shell: 9 } } as const;
const owning = (...blueprints: Outfit["blueprints"]): Outfit => ({ ...NO_OUTFIT, blueprints });
const levels = (crossbow: number, mortar = 0, blunderbuss = 0) => ({ crossbow, mortar, blunderbuss });

describe("the two specials of a weapon", () => {
  test("are phase 4's blueprints for it, and the Seed Shooter's are not among them", () => {
    expect(specialsOf("crossbow")).toEqual(["twinBolts", "barbed"]);
    expect(specialsOf("mortar")).toEqual(["sticky", "triple"]);
    expect(specialsOf("blunderbuss")).toEqual(["slugShot", "springStock"]);
  });
});

describe("the free pick at level 2", () => {
  test("is owed for a weapon at level 2 or 3 while its seat owns neither special", () => {
    expect(CHOICE_LEVEL).toBe(2);
    expect(owedChoices({ weapons: levels(1, 2, 3), outfit: NO_OUTFIT })).toEqual(["mortar", "blunderbuss"]);
    expect(owedChoices({ weapons: levels(1), outfit: NO_OUTFIT })).toEqual([]);
  });

  test("is not owed to a seat that already owns one of the two: buying it was the choice", () => {
    expect(owedChoices({ weapons: levels(2, 2), outfit: owning("barbed") })).toEqual(["mortar"]);
  });

  test("is never owed for the Seed Shooter, which has no levels", () => {
    expect(owedChoices({ weapons: levels(3, 3, 3), outfit: owning("twinBolts", "sticky", "slugShot") })).toEqual([]);
  });

  test("comes with the crafting: the maker of a level-2 crossbow picks at the workbench, pays nothing, owns it and has it fitted", () => {
    const crops = { ...NO_CROPS, carrot: 99 };
    const start = testWorld({ farm: { ...rich, crops, weapons: levels(1), second: { ...newFarm(1).second, weapons: levels(1) } }, one: AT_BENCH });
    const crafted = applyAction(start, 0, { type: "craft", recipe: "crossbow" });

    const chosen = applyAction(crafted, 0, { type: "choose", blueprint: "barbed" });

    expect(owedChoices(crafted.farm)).toEqual(["crossbow"]);
    expect(chosen.farm.outfit).toMatchObject({ blueprints: ["barbed"], fitted: { crossbow: "barbed" } });
    expect(chosen.farm).toMatchObject({ money: rich.money, materials: rich.materials });
    expect(chosen.farm.crops.carrot).toBe(99 - CROSSBOW.levels[1].cost.carrot);
    expect(chosen.events).toContainEqual({ type: "fitted", slot: 0, holder: "crossbow", blueprint: "barbed" });
    expect(owedChoices(chosen.farm)).toEqual([]);
    // The partner made nothing, so the partner picked nothing.
    expect(chosen.farm.second.outfit).toEqual(NO_OUTFIT);
  });

  test("is each seat's own: the second seat picks for its own weapon", () => {
    const start = testWorld({ farm: { weapons: levels(1), second: { ...newFarm(1).second, weapons: levels(2) } }, two: AT_BENCH });

    const chosen = applyAction(start, 1, { type: "choose", blueprint: "twinBolts" });

    expect(chosen.farm.outfit).toEqual(NO_OUTFIT);
    expect(fittedTo(seatFarm(chosen.farm, 1), "crossbow")).toBe("twinBolts");
  });

  test("is taken once: a second pick, a pick for another weapon or away from the workbench changes nothing", () => {
    const owed = testWorld({ farm: { weapons: levels(2) }, one: AT_BENCH });
    const chosen = applyAction(owed, 0, { type: "choose", blueprint: "barbed" });

    expect(applyAction(chosen, 0, { type: "choose", blueprint: "twinBolts" })).toBe(chosen);
    expect(applyAction(owed, 0, { type: "choose", blueprint: "sticky" })).toBe(owed);
    expect(applyAction(owed, 0, { type: "choose", blueprint: "rapid" })).toBe(owed);
    expect(applyAction(owed, 0, { type: "choose", blueprint: "bigPot" })).toBe(owed);
    const away = testWorld({ farm: { weapons: levels(2) }, one: FAR });
    expect(applyAction(away, 0, { type: "choose", blueprint: "barbed" })).toBe(away);
  });

  test("leaves the other special in the shop, at its price, once the pick is made", () => {
    const owed = testWorld({ farm: { ...rich, weapons: levels(2) }, one: AT_BENCH });
    const chosen = applyAction(owed, 0, { type: "choose", blueprint: "barbed" });

    const bought = applyAction({ ...chosen, farm: { ...chosen.farm, phase: "morning" } }, 0, { type: "buyBlueprint", blueprint: "twinBolts" });

    expect(bought.farm.outfit).toMatchObject({ blueprints: ["barbed", "twinBolts"], fitted: { crossbow: "barbed" } });
    expect(bought.farm.money).toBe(rich.money - BLUEPRINTS.twinBolts.price);
    expect(applyAction(bought, 0, { type: "fit", holder: "crossbow", blueprint: "twinBolts" }).farm.outfit.fitted.crossbow).toBe("twinBolts");
  });

  test("is not sold while it is still free: the shop keeps both specials back until the pick is made", () => {
    const owed: Farm = { ...testWorld({ farm: { ...rich, weapons: levels(2, 1) } }).farm, phase: "morning" };

    expect(canBuyBlueprint(owed, "twinBolts")).toBe(false);
    expect(canBuyBlueprint(owed, "barbed")).toBe(false);
    expect(canBuyBlueprint(owed, "sticky")).toBe(true);
    expect(canBuyBlueprint(owed, "rapid")).toBe(true);
  });

  test("travels as an action of its own, and only with a real blueprint", () => {
    expect(parseClientMessage(JSON.stringify({ type: "choose", blueprint: "triple" }))).toEqual({ type: "choose", blueprint: "triple" });
    expect(parseClientMessage(JSON.stringify({ type: "choose", blueprint: "gold" }))).toBeNull();
  });
});

// A version 7 save is a new farm without the skills, read back from JSON.
describe("a farm the live game saved as version 7, with a level-3 crossbow, a level-2 mortar and no special for either", () => {
  const { skills: _, ...old } = newFarm(7);
  const live = { ...old, version: 7, day: 12, phase: "day", weapons: levels(3, 2), outfit: owning("rapid"), second: { ...old.second, weapons: levels(0, 2), outfit: owning("sticky") } } as const;
  const farm = upgradeFarm(JSON.parse(JSON.stringify(live)));

  test("opens with everything it had, as version 10", () => {
    const toEach = { weapons: { ...live.weapons, wobbler: 0 }, second: { ...live.second, weapons: { ...live.second.weapons, wobbler: 0 } } };
    expect(farm).toEqual({ ...live, ...PHASE_16_START, ...PHASE_8_START, version: 10, ...toEach });
  });

  test("is offered the pick for both weapons on the next visit to the workbench, and its partner for neither", () => {
    expect(owedChoices(farm)).toEqual(["crossbow", "mortar"]);
    expect(owedChoices(seatFarm(farm, 1))).toEqual([]);
  });

  test("takes one pick for each, and saves with the same fields as before", () => {
    const world = testWorld({ farm, one: AT_BENCH });

    const picked = applyAction(applyAction(world, 0, { type: "choose", blueprint: "twinBolts" }), 0, { type: "choose", blueprint: "triple" });

    expect(picked.farm.outfit).toMatchObject({ blueprints: ["rapid", "twinBolts", "triple"], fitted: { crossbow: "twinBolts", mortar: "triple", shooter: null } });
    const again = JSON.parse(JSON.stringify(picked.farm)) as Farm;
    expect(Object.keys(again).sort()).toEqual(Object.keys(farm).sort());
    expect(Object.keys(again.outfit).sort()).toEqual(Object.keys(live.outfit).sort());
    expect(upgradeFarm(again)).toEqual(again);
  });
});
