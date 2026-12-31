import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { strikeEnemy } from "./hits";
import { stepKitchen } from "./kitchen";
import { EMPTY_TILE, type Farm, type GearId, NO_DISHES, NO_MATERIALS, NO_OUTFIT, NOTHING_FITTED, type Outfit, seatFarm, type World } from "./state";
import { stepGlue, stepRepairs } from "./structures";
import { aSlug, aStructure, playerIn, testWorld } from "./testWorld";
import { BLUEPRINTS, CHOP_SECONDS, COOK_SECONDS, CROPS, DONE_SECONDS, GEAR, GLUE_TRAP, SHELL_WALL, WALL, WARNING_SECONDS, WORKBENCH } from "./tuning";
import { squareAt, squareCenter, tileCenter } from "./world";
import { canRefillHere, fittedTo, gainMaterial, MATERIAL_OF, wears } from "./workshop";

const rich = { money: 1000, materials: { slime: 9, feathers: 9, shell: 9 } } as const;

describe("materials", () => {
  test("come from each kind of enemy", () => {
    expect(MATERIAL_OF).toEqual({ slug: "slime", spitter: "slime", crow: "feathers", beetle: "shell", mole: "shell", harvester: "shell" });
    const { farm, event } = gainMaterial(testWorld().farm, "beetle", { x: 1, z: 2 }, 1);
    expect(farm.materials).toEqual({ ...NO_MATERIALS, shell: 1 });
    expect(event).toEqual({ type: "gained", material: "shell", slot: 1, x: 1, z: 2 });
  });

  test("a kill by a weak-point hit leaves one; a plain kill does not", () => {
    const gun = { damage: 100, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0 };
    const farm = (act: "recover" | "crawl") => testWorld({ farm: { phase: "night", slugs: [aSlug({ id: 9, act, hp: 5 })] } }).farm;
    expect(strikeEnemy(farm("recover"), [], 9, { gun, angle: 0, slot: 0 }).farm.materials.slime).toBe(1);
    expect(strikeEnemy(farm("crawl"), [], 9, { gun, angle: 0, slot: 0 }).farm.materials.slime).toBe(0);
  });

  test("fly to the player whose hit earned them", () => {
    const gun = { damage: 100, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0 };
    const farm = testWorld({ farm: { phase: "night", slugs: [aSlug({ id: 9, act: "recover", hp: 5 })] } }).farm;

    const { events } = strikeEnemy(farm, [], 9, { gun, angle: 0, slot: 1 });

    expect(events).toContainEqual(expect.objectContaining({ type: "gained", material: "slime", slot: 1 }));
  });
});

describe("blueprints", () => {
  test("are bought with money and material, once, and the first for a thing is fitted at once", () => {
    const bought = applyAction(testWorld({ farm: rich }), 0, { type: "buyBlueprint", blueprint: "slowCooker" });
    const cost = BLUEPRINTS.slowCooker;
    expect(bought.farm).toMatchObject({ money: 1000 - cost.price, blueprints: ["slowCooker"], fitted: { ...NOTHING_FITTED, kitchen: "slowCooker" } });
    expect(bought.farm.materials.slime).toBe(9 - cost.count);
    expect(applyAction(bought, 0, { type: "buyBlueprint", blueprint: "slowCooker" }).farm.money).toBe(bought.farm.money);
  });

  test("are changed for free in the morning only, and only on their own thing", () => {
    const owned = { blueprints: ["slowCooker", "bigPot"], fitted: { ...NOTHING_FITTED, kitchen: "slowCooker" } } as const;
    const morning = testWorld({ farm: { ...owned, phase: "morning" } });
    expect(applyAction(morning, 0, { type: "fit", holder: "kitchen", blueprint: "bigPot" }).farm.fitted.kitchen).toBe("bigPot");
    expect(applyAction(morning, 0, { type: "fit", holder: "field", blueprint: "bigPot" }).farm.fitted.field).toBeNull();
    expect(applyAction(testWorld({ farm: { ...owned, phase: "day" } }), 0, { type: "fit", holder: "kitchen", blueprint: null }).farm.fitted.kitchen).toBe("slowCooker");
  });

  test("slow cooker: a dish cooks slower and never burns", () => {
    const pot = { stoves: [{ dish: "soup", seconds: 0 }, null, null] } as const;
    const slow = (farm: Partial<Farm>) => stepKitchen(testWorld({ farm: { ...pot, ...farm } }), COOK_SECONDS).farm.stoves[0]?.seconds ?? -1;
    expect(slow({ fitted: { ...NOTHING_FITTED, kitchen: "slowCooker" } })).toBeLessThan(COOK_SECONDS);
    const long = COOK_SECONDS + DONE_SECONDS + WARNING_SECONDS + 60;
    expect(stepKitchen(testWorld({ farm: { ...pot, fitted: { ...NOTHING_FITTED, kitchen: "slowCooker" } } }), long).farm.stoves[0]).not.toBeNull();
  });

  test("big pot: two dishes from one pot, when there are crops for the second", () => {
    const farm = { fitted: { ...NOTHING_FITTED, kitchen: "bigPot" }, crops: { carrot: 2, tomato: 0, pumpkin: 0, mushroom: 0 }, order: { ...NO_DISHES, soup: 2 } } as const;
    const world = testWorld({ farm, one: { x: 8, z: -10.7, carrying: { dish: "soup", cooked: false, bonus: 0 } } });
    const cooking = applyAction(world, 0, { type: "interact", down: true, tile: null, dish: null });
    expect(cooking.farm.stoves.find((each) => each !== null)).toMatchObject({ dish: "soup", servings: 2 });
    expect(cooking.farm.crops.carrot).toBe(0);
  });

  test("big pot: each of its two dishes keeps the quality of its own crops", () => {
    const plain = { carrot: 2, tomato: 0, pumpkin: 0, mushroom: 0 } as const;
    const cooked = (bonus: number) => {
      const farm = { fitted: { ...NOTHING_FITTED, kitchen: "bigPot" }, crops: plain, order: { ...NO_DISHES, soup: 2 } } as const;
      const world = testWorld({ farm, one: { x: 8, z: -10.7, carrying: { dish: "soup", cooked: false, bonus } } });
      const press = { type: "interact", down: true, tile: null, dish: null } as const;
      const done = (each: World) => ({ ...each, farm: { ...each.farm, stoves: each.farm.stoves.map((pot) => pot && { ...pot, seconds: COOK_SECONDS }) } });
      const first = applyAction(done(applyAction(world, 0, press)), 0, press);
      const emptyHanded = { ...first, players: first.players.map((each) => (each.slot === 0 ? { ...each, carrying: null } : each)) };
      return [playerIn(first, 0).carrying?.bonus, playerIn(applyAction(emptyHanded, 0, press), 0).carrying?.bonus];
    };
    expect(cooked(1)).toEqual([1, 0]);
    expect(cooked(0)).toEqual([0, 0]);
  });

  test("rain barrel: an empty can fills at any plot", () => {
    const fitted = { ...NOTHING_FITTED, field: "rainBarrel" } as const;
    const byPlot = { ...playerIn(testWorld(), 0), x: -5.6, z: -0.7, water: 0 };
    expect(canRefillHere({ fitted, land: testWorld().farm.land }, byPlot)).toBe(true);
    expect(canRefillHere({ fitted: NOTHING_FITTED, land: testWorld().farm.land }, byPlot)).toBe(false);
    expect(canRefillHere({ fitted, land: testWorld().farm.land }, { ...byPlot, water: 1 })).toBe(false);
  });
});

/** The first seat's outfit and the second seat's, each from a bare one. */
function outfits(first: Partial<Outfit>, second: Partial<Outfit>): Partial<Farm> {
  return { outfit: { ...NO_OUTFIT, ...first }, second: { ...testWorld().farm.second, outfit: { ...NO_OUTFIT, ...second } } };
}
const belt = (id: GearId | null) => ({ worn: { boots: null, belt: id } });
const noSeeds = { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 } as const;

describe("gear", () => {
  test("the chef's belt chops twice as fast", () => {
    const chopping = (worn: GearId | null) =>
      testWorld({ farm: { crops: { carrot: 9, tomato: 0, pumpkin: 0, mushroom: 0 }, ...outfits(belt(worn), {}) }, one: { x: 6.2, z: -10.8, chopping: { dish: "soup", seconds: 0 } } });
    expect(playerIn(stepKitchen(chopping("chef"), CHOP_SECONDS / 2 + 0.01), 0).carrying).not.toBeNull();
    expect(playerIn(stepKitchen(chopping(null), CHOP_SECONDS / 2 + 0.01), 0).carrying).toBeNull();
  });

  test("the builder's belt mends walls for nothing", () => {
    const wall = aStructure({ hp: WALL.hp - 30, square: squareAt({ x: 0, z: -6 }) ?? 0 });
    const world = testWorld({
      farm: { structures: [wall], byproducts: noSeeds, ...outfits(belt("builder"), {}) },
      one: { ...squareCenter(wall.square), z: squareCenter(wall.square).z + 1.5, repairing: { wall: wall.id, seconds: 0 } },
    });
    expect(stepRepairs(world, WALL.repairSeconds + 0.01).farm.structures[0]?.hp).toBeGreaterThan(wall.hp);
  });
});

describe("each seat's own blueprints and gear", () => {
  const shop = (farm: Partial<Farm> = {}) => testWorld({ farm: { ...rich, phase: "morning", ...farm } });

  test("a weapon blueprint the second seat buys is that seat's only, paid from the shared purse and materials", () => {
    const bought = applyAction(shop(), 1, { type: "buyBlueprint", blueprint: "twinBolts" });
    expect(bought.farm.second.outfit).toMatchObject({ blueprints: ["twinBolts"], fitted: { crossbow: "twinBolts" } });
    expect(bought.farm.outfit).toEqual(NO_OUTFIT);
    expect(bought.farm).toMatchObject({ blueprints: [], money: 1000 - BLUEPRINTS.twinBolts.price, materials: { feathers: 9 - BLUEPRINTS.twinBolts.count } });
    const again = applyAction(bought, 0, { type: "buyBlueprint", blueprint: "twinBolts" });
    expect(again.farm.money).toBe(bought.farm.money - BLUEPRINTS.twinBolts.price);
    expect([fittedTo(again.farm, "crossbow"), fittedTo(seatFarm(again.farm, 1), "crossbow")]).toEqual(["twinBolts", "twinBolts"]);
  });

  test("fitting as one seat leaves the other's as it was", () => {
    const both = { blueprints: ["twinBolts", "barbed"], fitted: { ...NO_OUTFIT.fitted, crossbow: "twinBolts" } } as const;
    const refit = applyAction(shop(outfits(both, both)), 0, { type: "fit", holder: "crossbow", blueprint: "barbed" });
    expect([fittedTo(refit.farm, "crossbow"), fittedTo(seatFarm(refit.farm, 1), "crossbow")]).toEqual(["barbed", "twinBolts"]);
    const back = applyAction(refit, 1, { type: "fit", holder: "crossbow", blueprint: null });
    expect([fittedTo(back.farm, "crossbow"), fittedTo(seatFarm(back.farm, 1), "crossbow")]).toEqual(["barbed", null]);
  });

  test("gear the second seat buys is that seat's to wear, and the partner cannot put it on", () => {
    const bought = applyAction(shop(), 1, { type: "buyGear", gear: "chef" });
    expect(bought.farm.second.outfit).toMatchObject({ gear: ["chef"], worn: { boots: null, belt: "chef" } });
    expect(bought.farm.outfit).toEqual(NO_OUTFIT);
    expect(bought.farm.money).toBe(1000 - GEAR.chef.price);
    expect(applyAction(bought, 0, { type: "wear", gearSlot: "belt", gear: "chef" })).toBe(bought);
    expect(applyAction(bought, 1, { type: "wear", gearSlot: "belt", gear: null }).farm.second.outfit.worn.belt).toBeNull();
    expect([wears(bought.farm, "chef"), wears(seatFarm(bought.farm, 1), "chef")]).toEqual([false, true]);
  });

  test("a changed client cannot fit or wear the partner's", () => {
    const world = shop(outfits({ blueprints: ["twinBolts"], gear: ["chef", "ammo"], ...belt("chef") }, {}));
    expect(applyAction(world, 1, { type: "fit", holder: "crossbow", blueprint: "twinBolts" })).toBe(world);
    expect(applyAction(world, 1, { type: "wear", gearSlot: "belt", gear: "ammo" })).toBe(world);
    expect(applyAction(world, 1, { type: "wear", gearSlot: "belt", gear: "chef" })).toBe(world);
  });

  test("nobody uses the partner's belt: chopping, mending and harvesting go at the wearer's pace only", () => {
    const partnerWears = (id: GearId) => outfits(belt(id), {});
    const chop = testWorld({ farm: { crops: { ...noSeeds, carrot: 9 }, ...partnerWears("chef") }, two: { x: 6.2, z: -10.8, chopping: { dish: "soup", seconds: 0 } } });
    expect(playerIn(stepKitchen(chop, CHOP_SECONDS / 2 + 0.01), 1).carrying).toBeNull();
    const wall = aStructure({ hp: WALL.hp - 30, square: squareAt({ x: 0, z: -6 }) ?? 0 });
    const mendAt = { ...squareCenter(wall.square), z: squareCenter(wall.square).z + 1.5, repairing: { wall: wall.id, seconds: 0 } };
    const mend = testWorld({ farm: { structures: [wall], ...partnerWears("builder"), second: { ...testWorld().farm.second, byproducts: noSeeds } }, two: mendAt });
    expect(stepRepairs(mend, WALL.repairSeconds + 0.01).farm.structures[0]?.hp).toBe(wall.hp);
    const ripe = testWorld().farm.tiles.map((tile, index) => (index === 0 ? { ...EMPTY_TILE, crop: "carrot" as const, grown: 9 } : tile));
    const pick = testWorld({ farm: { tiles: ripe, ...partnerWears("ammo") }, two: tileCenter(0) });
    const picked = applyAction(pick, 1, { type: "interact", down: true, tile: 0, dish: null }).farm;
    expect(picked.second.byproducts.carrot - pick.farm.second.byproducts.carrot).toBe(CROPS.carrot.byproduct);
  });

  test("the turret's, the kitchen's and the field's blueprints are the farm's, bought once and fitted by either seat", () => {
    const bought = applyAction(applyAction(shop(), 1, { type: "buyBlueprint", blueprint: "bigPot" }), 0, { type: "buyBlueprint", blueprint: "slowCooker" });
    expect(bought.farm).toMatchObject({ blueprints: ["bigPot", "slowCooker"], fitted: { kitchen: "bigPot" } });
    expect(applyAction(bought, 0, { type: "buyBlueprint", blueprint: "bigPot" })).toBe(bought);
    const refit = applyAction(bought, 1, { type: "fit", holder: "kitchen", blueprint: "slowCooker" });
    expect([fittedTo(refit.farm, "kitchen"), fittedTo(seatFarm(refit.farm, 1), "kitchen")]).toEqual(["slowCooker", "slowCooker"]);
    expect([refit.farm.outfit, refit.farm.second.outfit]).toEqual([NO_OUTFIT, NO_OUTFIT]);
  });
});

describe("the gadgets", () => {
  test("a glue trap and a shell wall are made from materials at the workbench", () => {
    const world = testWorld({ farm: rich, one: { x: WORKBENCH.x, z: WORKBENCH.z + 1 } });
    const made = applyAction(applyAction(world, 0, { type: "makeGadget", gadget: "glueTrap" }), 0, { type: "makeGadget", gadget: "shellWall" });
    expect(made.farm.gadgets).toEqual({ glueTrap: 1, shellWall: 1 });
    expect(made.farm.materials).toEqual({ slime: 9 - GLUE_TRAP.cost.slime, feathers: 9, shell: 9 - SHELL_WALL.cost.shell });
  });

  test("each costs the same however many walls the farm has", () => {
    const walled = testWorld({ farm: { ...rich, walls: 200, gadgets: { glueTrap: 40, shellWall: 40 } }, one: { x: WORKBENCH.x, z: WORKBENCH.z + 1 } });
    const made = applyAction(applyAction(walled, 0, { type: "makeGadget", gadget: "glueTrap" }), 0, { type: "makeGadget", gadget: "shellWall" });

    expect(made.farm.gadgets).toEqual({ glueTrap: 41, shellWall: 41 });
    expect(made.farm.materials).toEqual({ slime: 9 - 3, feathers: 9, shell: 9 - 3 });
  });

  test("making one is work: not alone, not while down, not with a dish in hand", () => {
    const bench = { x: WORKBENCH.x, z: WORKBENCH.z + 1 };
    const make = { type: "makeGadget", gadget: "glueTrap" } as const;
    const alone = testWorld({ farm: rich, one: bench });
    const refused = [
      { ...alone, players: alone.players.filter(({ slot }) => slot === 0) },
      testWorld({ farm: rich, one: { ...bench, hp: 0 } }),
      testWorld({ farm: rich, one: { ...bench, carrying: { dish: "soup", cooked: false, bonus: 0 } } }),
    ];
    for (const world of refused) expect(applyAction(world, 0, make)).toBe(world);
  });

  test("a shell wall stands as a wall with twice the health", () => {
    const square = squareAt({ x: 0, z: -3 }) ?? 0;
    const world = testWorld({ farm: { gadgets: { glueTrap: 0, shellWall: 1 } }, one: { ...squareCenter(square), x: squareCenter(square).x + 1.4 }, two: { x: 11, z: 11 } });
    const placed = applyAction(world, 0, { type: "place", item: "shellWall", square });
    expect(placed.farm.structures).toContainEqual(expect.objectContaining({ kind: "wall", shell: true, hp: SHELL_WALL.hp }));
    expect(placed.farm.gadgets.shellWall).toBe(0);
  });

  test("a used glue trap is spent when picked up; only an unused one goes back in stock", () => {
    const square = squareAt({ x: 0, z: -3 }) ?? 0;
    const near = { ...squareCenter(square), x: squareCenter(square).x + 1.4 };
    const pickedUp = (hp: number) => {
      const world = testWorld({ farm: { phase: "day", structures: [aStructure({ kind: "glueTrap", square, hp })] }, one: near, two: { x: 11, z: 11 } });
      return applyAction(world, 0, { type: "pickUp", square }).farm;
    };
    expect(pickedUp(1)).toMatchObject({ structures: [], gadgets: { glueTrap: 0 } });
    expect(pickedUp(GLUE_TRAP.uses).gadgets.glueTrap).toBe(1);
  });

  test("a glue trap slows what crawls onto it, a use at a time", () => {
    const square = squareAt({ x: 0, z: -6 }) ?? 0;
    const trap = aStructure({ kind: "glueTrap", square, hp: 1 });
    const on = aSlug({ id: 9, ...squareCenter(square), slowed: 0 });
    const after = stepGlue(testWorld({ farm: { phase: "night", structures: [trap], slugs: [on, aSlug({ id: 10, ...squareCenter(square), slowed: 0 })] } }));
    expect(after.farm.slugs.filter(({ slowed }) => slowed === GLUE_TRAP.slowSeconds)).toHaveLength(1);
    expect(after.farm.structures).toEqual([]);
  });
});
