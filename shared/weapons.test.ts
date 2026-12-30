import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { craftCost } from "./crafting";
import { type CraftedWeapon, NO_CROPS, NO_OUTFIT, type Player, type Recipe, total, type World } from "./state";
import { wallsFor } from "./tech";
import { aCrow, aSlug, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BLUNDERBUSS, CROSSBOW, CROW, MORTAR, SHOOTER, SHOT_BUFFER, SLOWED_SPEED, SLUG, START_AMMO, WORKBENCH } from "./tuning";

const atBench = { x: WORKBENCH.x, z: WORKBENCH.z + 1 };
const plenty = { carrot: 50, tomato: 50, pumpkin: 50, mushroom: 0 };
const craft = (recipe: Recipe) => ({ type: "craft", recipe }) as const;

describe("the workbench", () => {
  test("turns the farm's whole crops into a weapon for the player who made it, not for the partner", () => {
    const after = applyAction(testWorld({ farm: { crops: plenty }, one: atBench }), 0, craft("crossbow"));

    expect(after.farm.weapons).toEqual({ crossbow: 1, mortar: 0, blunderbuss: 0, wobbler: 0 });
    expect(after.farm.crops).toEqual({ ...plenty, carrot: plenty.carrot - CROSSBOW.levels[0].cost.carrot });
    expect(after.events).toEqual([{ type: "crafted", slot: 0, recipe: "crossbow", level: 1 }]);
    expect(playerIn(applyAction(after, 0, { type: "tool", tool: "crossbow" }), 0).tool).toBe("crossbow");
    expect(applyAction(after, 1, { type: "tool", tool: "crossbow" })).toBe(after);
  });

  test.each(["crossbow", "mortar", "blunderbuss"] as const)("upgrades the %s to its last level, and then takes no more crops", (weapon: CraftedWeapon) => {
    const table = { crossbow: CROSSBOW, mortar: MORTAR, blunderbuss: BLUNDERBUSS }[weapon];
    let now = testWorld({ farm: { crops: plenty }, one: atBench });
    for (const [index, { cost }] of table.levels.entries()) {
      const before = now;
      expect(craftCost(before.farm, weapon)).toEqual({ ...NO_CROPS, ...cost });
      now = applyAction(before, 0, craft(weapon));
      expect(now.farm.weapons[weapon]).toBe(index + 1);
      expect(total(before.farm.crops) - total(now.farm.crops)).toBe(total(cost));
    }

    expect(craftCost(now.farm, weapon)).toBeNull();
    expect(applyAction(now, 0, craft(weapon))).toBe(now);
  });

  test("makes three walls from one pumpkin, on top of those that wait to be placed", () => {
    const after = applyAction(testWorld({ farm: { walls: 2, crops: { ...NO_CROPS, pumpkin: 1, mushroom: 0 } }, one: atBench }), 0, craft("wall"));

    expect(after.farm).toMatchObject({ walls: 2 + 3, crops: { pumpkin: 0, mushroom: 0 } });
    expect(applyAction(after, 0, craft("wall"))).toBe(after);
  });

  test.each([
    [0, 1, 3],
    [59, 1, 3],
    [60, 1, 2],
    [119, 1, 2],
    [120, 1, 1],
    [179, 1, 1],
    [180, 2, 1],
    [1000, 2, 1],
  ])("a farm with %i pumpkin walls pays %i for %i more", (owned, pumpkins, walls) => {
    expect(wallsFor(owned)).toEqual({ pumpkins, walls });
  });

  // docs/PHASE17.md, section 2: what the first 60, 120, 180 and 200 walls cost in all.
  test("60 walls cost 20 pumpkins, 120 cost 50, 180 cost 110 and 200 cost 150", () => {
    const pumpkins = 500;
    let now = testWorld({ farm: { crops: { ...NO_CROPS, pumpkin: pumpkins } }, one: atBench });
    const spentAt = new Map<number, number>();
    while (now.farm.walls < 200) {
      now = applyAction(now, 0, craft("wall"));
      spentAt.set(now.farm.walls, pumpkins - now.farm.crops.pumpkin);
    }

    expect([60, 120, 180, 200].map((walls) => spentAt.get(walls))).toEqual([20, 50, 110, 150]);
  });

  test("walls are never refused for their number: the two hundred and first is made as well", () => {
    const after = applyAction(testWorld({ farm: { walls: 200, crops: { ...NO_CROPS, pumpkin: 2 } }, one: atBench }), 0, craft("wall"));

    expect(after.farm).toMatchObject({ walls: 201, crops: { pumpkin: 0 } });
  });

  test("from the 181st a wall costs two pumpkins, and one is not enough", () => {
    const poor = testWorld({ farm: { walls: 180, crops: { ...NO_CROPS, pumpkin: 1 } }, one: atBench });

    expect(craftCost(poor.farm, "wall")).toEqual({ ...NO_CROPS, pumpkin: 2 });
    expect(applyAction(poor, 0, craft("wall"))).toBe(poor);
  });

  test("the price follows what the farm has now: a wall lost in the night makes the next ones cheaper again", () => {
    const farm = (walls: number) => testWorld({ farm: { walls, crops: { ...NO_CROPS, pumpkin: 1 } }, one: atBench });

    expect(applyAction(farm(60), 0, craft("wall")).farm.walls).toBe(60 + 2);
    expect(applyAction(farm(59), 0, craft("wall")).farm.walls).toBe(59 + 3);
  });

  test("walls that stand count as those in stock do, and shell walls do not count", () => {
    const standing = (shell: boolean) => Array.from({ length: 60 }, (_, index) => aStructure({ id: 100 + index, square: index, ...(shell && { shell }) }));
    const farm = (shell: boolean) => testWorld({ farm: { walls: 0, structures: standing(shell), crops: { ...NO_CROPS, pumpkin: 1 } }, one: atBench });

    expect(applyAction(farm(false), 0, craft("wall")).farm.walls).toBe(2);
    expect(applyAction(farm(true), 0, craft("wall")).farm.walls).toBe(3);
  });

  test("two players cannot both spend the same crops", () => {
    const start = testWorld({ farm: { crops: { ...NO_CROPS, carrot: 4 } }, one: atBench, two: atBench });

    const after = applyAction(applyAction(start, 0, craft("crossbow")), 1, craft("crossbow"));

    expect(after.farm).toMatchObject({ weapons: { crossbow: 1 }, crops: { carrot: 0 } });
  });

  test.each<[string, World]>([
    ["it is morning", testWorld({ farm: { crops: plenty, phase: "morning" }, one: atBench })],
    ["it is out of reach", testWorld({ farm: { crops: plenty } })],
    ["a crop is missing", testWorld({ farm: { crops: { ...plenty, carrot: 3 } }, one: atBench })],
    ["the player is downed", testWorld({ farm: { crops: plenty }, one: { ...atBench, hp: 0 } })],
    ["the player's hands are full", testWorld({ farm: { crops: plenty }, one: { ...atBench, carrying: { dish: "soup", cooked: true } } })],
    ["the partner is away", { ...testWorld({ farm: { crops: plenty }, one: atBench }), players: testWorld({ one: atBench }).players.slice(0, 1) }],
  ])("does nothing when %s", (_why, before) => {
    expect(applyAction(before, 0, craft("crossbow"))).toBe(before);
  });
});

describe("shooting", () => {
  const origin = { x: 0, z: -2.5, angle: 0 };
  const away = { x: -11, z: 11 };
  const ammo = { carrot: 10, tomato: 10, pumpkin: 10, mushroom: 0 };
  /** Player one ready to shoot to the right, with every weapon at `level`. */
  const armed = (one: Partial<Player>, farm: Partial<World["farm"]> = {}, level = 1) =>
    testWorld({ farm: { ...QUIET_NIGHT, weapons: { crossbow: level, mortar: level, blunderbuss: level }, byproducts: ammo, ...farm }, one: { ...origin, ...one }, two: away });
  const tap = (world: World) => applyAction(applyAction(world, 0, { type: "shoot", down: true }), 0, { type: "shoot", down: false });
  const row = [3, 4.5, 6].map((x, index) => aSlug({ id: 10 + index, x, z: origin.z }));

  test("a weapon the farm does not have cannot be held or fired", () => {
    const before = testWorld({ farm: QUIET_NIGHT });
    expect(applyAction(before, 0, { type: "tool", tool: "mortar" })).toBe(before);

    const cheating = testWorld({ farm: QUIET_NIGHT, one: { tool: "mortar" } });
    expect(applyAction(cheating, 0, { type: "shoot", down: true })).toBe(cheating);
  });

  test("held, the Seed Shooter fires at exactly its rhythm, a shot every 6 ticks", () => {
    const held = applyAction(armed({ tool: "shooter" }), 0, { type: "shoot", down: true });

    const shots = run(held, 3).events.filter(({ type }) => type === "shot");

    expect(shots).toHaveLength(Math.floor(3 / SHOOTER.cooldown));
  });

  test("a click just before the weapon is ready fires when it is, an earlier one does not", () => {
    const shotsAfter = (cooldown: number) => run(tap(armed({ tool: "shooter", cooldown })), 0.4).events.filter(({ type }) => type === "shot");

    expect(shotsAfter(SHOT_BUFFER)).toHaveLength(1);
    expect(shotsAfter(SHOT_BUFFER + 0.1)).toHaveLength(0);
  });

  test("a tool that is not a weapon does not shoot", () => {
    const before = armed({ tool: "can" });
    expect(applyAction(before, 0, { type: "shoot", down: true })).toBe(before);
  });

  test("the Seed Shooter never runs dry and spends nothing, so the grown ammo is kept for the crossbow and mortar", () => {
    const byproducts = { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 };

    const after = run(tap(armed({ tool: "shooter", aimDistance: 5 }, { byproducts })), 0.1);

    expect(after.farm.byproducts).toEqual(byproducts);
    expect(after.events).toContainEqual(expect.objectContaining({ type: "shot", slot: 0, weapon: "shooter" }));
  });

  test.each([
    ["crossbow", "carrot"],
    ["mortar", "tomato"],
    ["blunderbuss", "pumpkin"],
  ] as const)("the %s uses one %s byproduct per shot", (tool, crop) => {
    const byproducts = { ...ammo, [crop]: 11 };

    const after = run(tap(armed({ tool, aimDistance: 5 }, { byproducts })), 0.1);

    expect(after.farm.byproducts).toEqual({ ...byproducts, [crop]: 10 });
    expect(after.events).toContainEqual(expect.objectContaining({ type: "shot", slot: 0, weapon: tool }));
  });

  test.each([
    ["crossbow", { carrot: 0, tomato: 9, pumpkin: 9, mushroom: 0 }],
    ["mortar", { carrot: 9, tomato: 0, pumpkin: 9, mushroom: 0 }],
    ["blunderbuss", { carrot: 9, tomato: 9, pumpkin: 0, mushroom: 0 }],
  ] as const)("the %s takes only its own ammo, and says so when that is gone", (tool, byproducts) => {
    const after = applyAction(armed({ tool }, { byproducts }), 0, { type: "shoot", down: true });

    expect(after.events).toEqual([{ type: "empty", slot: 0 }]);
    expect(run(after, 1).farm.byproducts).toEqual(byproducts);
  });

  test("the last round spent hands over to the Seed Shooter, and the held trigger goes on with it", () => {
    const held = applyAction(armed({ tool: "crossbow" }, { byproducts: { carrot: 1, tomato: 0, pumpkin: 0, mushroom: 0 } }), 0, { type: "shoot", down: true });

    const after = run(held, CROSSBOW.levels[0].cooldown + 0.1);

    expect(playerIn(after, 0).tool).toBe("shooter");
    expect(after.events.filter(({ type }) => type === "shot").map((shot) => "weapon" in shot && shot.weapon)).toEqual(["crossbow", "shooter"]);
  });

  test("a click with an empty weapon fires the Seed Shooter instead, and the empty weapon cannot be taken up again", () => {
    const dry = { carrot: 0, tomato: 9, pumpkin: 9, mushroom: 0 };

    const after = run(tap(armed({ tool: "crossbow" }, { byproducts: dry })), 0.1);

    expect(playerIn(after, 0).tool).toBe("shooter");
    expect(after.events).toContainEqual(expect.objectContaining({ type: "shot", weapon: "shooter" }));
    expect(applyAction(after, 0, { type: "tool", tool: "crossbow" })).toBe(after);
    const restocked = { ...after, farm: { ...after.farm, byproducts: { ...dry, carrot: 1 } } };
    expect(playerIn(applyAction(restocked, 0, { type: "tool", tool: "crossbow" }), 0).tool).toBe("crossbow");
  });

  test("each player shoots their own ammunition and holds only the weapons they made themselves", () => {
    const mine = { weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 }, byproducts: { carrot: 5, tomato: 0, pumpkin: 0, mushroom: 0 }, bigCan: 0, outfit: NO_OUTFIT };
    const none = { weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 }, byproducts: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 } };
    const before = testWorld({ farm: { ...QUIET_NIGHT, ...none, second: mine }, one: origin, two: { ...away, tool: "crossbow" } });

    expect(applyAction(before, 0, { type: "tool", tool: "crossbow" })).toBe(before);
    const after = run(applyAction(before, 1, { type: "shoot", down: true }), 0.1);

    expect(after.farm.second.byproducts.carrot).toBe(4);
    expect(after.farm.byproducts).toEqual(none.byproducts);
    expect(after.events).toContainEqual(expect.objectContaining({ type: "shot", slot: 1, weapon: "crossbow" }));
  });

  test("a weapon made at the workbench goes to the player who made it, and so does the byproduct of their harvest", () => {
    const after = applyAction(testWorld({ farm: { crops: plenty }, two: atBench }), 1, craft("crossbow"));

    expect(after.farm.second.weapons.crossbow).toBe(1);
    expect(after.farm.weapons.crossbow).toBe(0);
  });

  test("a seed stops in the first slug, a bolt goes through all of them, once each", () => {
    const hurt = (tool: "shooter" | "crossbow") => {
      const after = run(tap(armed({ tool }, { slugs: row })), 0.6);
      return after.events.flatMap((event) => (event.type === "hit" ? [event.id] : []));
    };

    expect(hurt("shooter")).toEqual([10]);
    expect(hurt("crossbow")).toEqual([10, 11, 12]);
  });

  test("better bolts hurt more", () => {
    const damage = (level: number) => {
      const after = run(tap(armed({ tool: "crossbow" }, { slugs: [aSlug({ x: 3, z: origin.z, hp: 100 })] }, level)), 0.5);
      return 100 - (after.farm.slugs[0]?.hp ?? 0);
    };

    expect([1, 2, 3].map(damage)).toEqual(CROSSBOW.levels.map((level) => level.damage));
  });

  test("a mortar shot flies over slugs, bursts where the player aimed, and slows what it hits", () => {
    const slugs = [aSlug({ id: 10, x: 2.5, z: origin.z }), aSlug({ id: 11, x: 6, z: origin.z }), aSlug({ id: 12, x: 6, z: origin.z + 1 })];
    const aimed = applyAction(armed({ tool: "mortar" }, { slugs }), 0, { type: "aim", angle: 0, distance: 6 });

    const flying = run(tap(aimed), MORTAR.flightSeconds - 0.1);
    expect(flying.farm.slugs.every(({ hp }) => hp === SLUG.hp)).toBe(true);

    const after = run(flying, 0.2);
    const burst = after.events.find((event) => event.type === "burst");
    expect(burst?.x).toBeCloseTo(6);
    const hpOf = (id: number) => after.farm.slugs.find((slug) => slug.id === id);
    expect(hpOf(10)).toMatchObject({ hp: SLUG.hp, slowed: 0 });
    for (const id of [11, 12]) {
      expect(hpOf(id)?.hp).toBe(SLUG.hp - MORTAR.levels[0].damage);
      expect(hpOf(id)?.slowed).toBeGreaterThan(MORTAR.levels[0].slowSeconds - 0.2);
    }
  });

  test.each([
    [0, 0],
    [1e9, MORTAR.range],
  ])("a mortar aimed %d meters away lands %d meters away", (distance, meters) => {
    const aimed = applyAction(armed({ tool: "mortar" }), 0, { type: "aim", angle: 0, distance });

    const burst = run(tap(aimed), 1).events.find((event) => event.type === "burst");

    expect(burst?.x).toBeCloseTo(meters);
  });

  test("a slowed slug crawls at a fraction of its speed until it wears off", () => {
    const target = { x: 11, z: origin.z };
    const crawled = (slowed: number) => {
      const start = testWorld({ farm: { ...QUIET_NIGHT, slugs: [aSlug({ ...origin, slowed })] }, one: target, two: target });
      return (run(start, 2).farm.slugs[0]?.x ?? 0) - origin.x;
    };

    expect(crawled(5)).toBeCloseTo(crawled(0) * SLOWED_SPEED);
    expect(crawled(1)).toBeGreaterThan(crawled(5));
  });

  test("crows within reach are hit by seeds, bolts and bursts, and shots pass below crows circling high", () => {
    for (const tool of ["shooter", "crossbow", "mortar"] as const) {
      const crow = aCrow({ x: 5, z: origin.z, height: CROW.carryHeight, act: "carry", loot: "carrot", full: true, slowed: 9 });
      const low = run(tap(armed({ tool, aimDistance: 5 }, { crows: [crow] })), 0.9);
      const high = run(tap(armed({ tool, aimDistance: 5 }, { crows: [{ ...crow, height: CROW.height, act: "leave", loot: null }] })), 0.9);

      expect(low.events).toContainEqual(expect.objectContaining({ enemy: "crow", slot: 0 }));
      expect(high.events).not.toContainEqual(expect.objectContaining({ enemy: "crow", slot: 0 }));
    }
  });

  test("a shot waits for the end of a roll", () => {
    const rolling = applyAction(armed({ tool: "shooter" }), 0, { type: "roll", x: 0, z: -1, seq: 1 });

    const shotAt = (seconds: number) => run(tap(rolling), seconds).events.filter((event) => event.type === "shot").length;

    expect(shotAt(0.2)).toBe(0);
    expect(shotAt(0.5)).toBe(1);
  });

  test("a new farm starts with only the Seed Shooter, and enough to shoot with", () => {
    const fresh = testWorld({ one: { tool: "shooter" } });
    expect(total(fresh.farm.byproducts)).toBe(START_AMMO);
    expect(run(tap(fresh), 0.1).events).toContainEqual(expect.objectContaining({ type: "shot", weapon: "shooter", distance: SHOOTER.range }));
  });
});
