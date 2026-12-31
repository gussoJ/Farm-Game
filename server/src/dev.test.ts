import { describe, expect, it } from "vitest";
import { orderFor } from "../../shared/economy";
import { RARES } from "../../shared/looks";
import { pointsOf } from "../../shared/skills";
import { newFarm } from "../../shared/state";
import { QUIET_NIGHT, testWorld } from "../../shared/testWorld";
import { EVERY_LAND, isBuildableGround, isTileOpen } from "../../shared/world";
import { makeOf, TURRET_ITEMS } from "../../shared/turrets";
import { fortified, gearedFor, sureDrop, withFinds, withPoints, withPurse, withToys } from "./dev";

describe("a sure drop, for trying it out", () => {
  const killed = { type: "killed", enemy: "slug", id: 7, slot: 0, damage: 1, angle: 0, poise: 0, weak: false, armored: false, x: 3, z: 4 } as const;
  const night = testWorld({ farm: QUIET_NIGHT });

  it("lies where the next pest dies, and no second one while it lies there", () => {
    const first = sureDrop({ ...night, events: [killed] });

    expect(first.farm.finds).toMatchObject([{ kind: "wobbler", x: 3, z: 4 }]);
    expect(first.events.at(-1)).toMatchObject({ type: "rareDropped" });
    expect(sureDrop({ ...first, events: [killed] }).farm.finds).toHaveLength(1);
  });

  it("can come with one in both players' hands, at any level", () => {
    const { weapons, second } = withToys(newFarm(1), 2);

    expect([weapons.wobbler, second.weapons.wobbler]).toEqual([2, 2]);
  });

  it("can come in the first player's hands alone, for a pair in which one carries it", () => {
    const { weapons, second } = withToys(newFarm(1), 1, 0);

    expect([weapons.wobbler, second.weapons.wobbler]).toEqual([1, 0]);
  });

  it("can be a crate instead, beside a weapon that lies there, and chosen things can be found from the start", () => {
    const armed = sureDrop({ ...night, events: [killed] });
    const both = sureDrop({ ...armed, events: [killed] }, "ribbonCrate");
    const { found, second } = withFinds(newFarm(1), "pegLeg,no such thing,plunger");

    expect(both.farm.finds.map(({ kind }) => kind)).toEqual(["wobbler", "ribbonCrate"]);
    expect(sureDrop({ ...both, events: [killed] }, "ribbonCrate").farm.finds).toHaveLength(2);
    expect([found, second.found]).toEqual([["pegLeg", "plunger"], ["pegLeg", "plunger"]]);
    expect(withFinds(newFarm(1), "all").found).toEqual(RARES);
  });

  it("needs a pest to die, at night", () => {
    const day = { ...testWorld(), events: [killed] };

    expect(sureDrop(night)).toBe(night);
    expect(sureDrop(day)).toBe(day);
  });
});

describe("a farm started on a later day", () => {
  it("is left alone on day 1", () => {
    const farm = newFarm(1);

    expect(gearedFor(farm, 1)).toBe(farm);
  });

  it("has the day, the weapons and the walls an average pair would have by day 8", () => {
    const farm = gearedFor(newFarm(1), 8);

    expect(farm.day).toBe(8);
    expect(farm.weapons).toEqual({ crossbow: 3, mortar: 2, blunderbuss: 1 });
    expect(farm.second).toEqual({ weapons: farm.weapons, byproducts: farm.byproducts, bigCan: farm.tech.bigCan, outfit: farm.outfit, found: [], pocket: 0 });
    expect(farm.walls).toBe(10);
    expect(farm.tech.turret).toBe(2);
  });

  it("has a skill point for every night before that day, so they can be tried", () => {
    expect(pointsOf(gearedFor(newFarm(1), 8).book)).toBe(7);
  });

  it("can have a book that proves as many skill points as asked for, and never fewer than its nights do", () => {
    const farm = gearedFor(newFarm(1), 20);

    expect([30, 0].map((points) => pointsOf(withPoints(farm, points).book))).toEqual([30, 19]);
  });

  it("asks for that day's order, not the first day's", () => {
    const start = newFarm(1);

    expect(gearedFor(start, 8).order).toEqual(orderFor(8, start.random)[0]);
  });

  it("has as many crops planted as an average pair grows by then, since a night's size follows the crops", () => {
    const planted = (day: number) => gearedFor(newFarm(1), day).tiles.filter((tile) => tile.crop).length;

    expect([planted(4), planted(10)]).toEqual([22, 34]);
  });

  it("plants nothing on land that is not bought, however late the day", () => {
    const farm = gearedFor(newFarm(1), 30);

    expect(farm.tiles.every((tile, index) => tile.crop !== "carrot" || isTileOpen(index, farm.land))).toBe(true);
  });
});

describe("the farm that is measured, with far more built on it than a pair has today", () => {
  const farm = fortified(newFarm(1), 80);
  const count = (kind: string) => farm.structures.filter((each) => each.kind === kind).length;

  it("is a round 21 farm with all land, 80 crops, 200 walls, 300 grown thornbushes and the turrets asked for, none left in stock", () => {
    expect([farm.day, farm.land]).toEqual([21, EVERY_LAND]);
    expect(farm.tiles.filter((tile) => tile.crop).length).toBe(80);
    expect([count("turret"), count("wall"), farm.thorns.length, farm.tech.turret]).toEqual([80, 200, 300, 80]);
    expect(farm.thorns.every((thorn) => thorn.grown > 0 && thorn.uses > 0)).toBe(true);
    expect(fortified(newFarm(1), 20).structures).toHaveLength(220);
  });

  it("stands each thing on ground of its own that can be built on, under an id of its own that the next thing built will not take", () => {
    const squares = [...farm.structures, ...farm.thorns].map(({ square }) => square);
    const ids = [...farm.structures, ...farm.thorns].map(({ id }) => id);

    expect(new Set(squares).size).toBe(580);
    expect(squares.every((square) => isBuildableGround(square, false, 0, farm.land))).toBe(true);
    expect(new Set(ids).size).toBe(580);
    expect(farm.nextId).toBeGreaterThan(Math.max(...ids));
  });

  it("is the same farm every time, so one measurement can be held against another", () => {
    expect(fortified(newFarm(1), 80)).toEqual(farm);
  });

  it("can stand the four makes of turret in turn on the same squares, each counted as its own kind", () => {
    const mixed = fortified(newFarm(1), 80, true);
    const turrets = mixed.structures.filter(({ kind }) => kind === "turret");
    const makes = Object.keys(TURRET_ITEMS) as (keyof typeof TURRET_ITEMS)[];

    expect(makes.map((make) => turrets.filter((each) => makeOf(each) === make).length)).toEqual([20, 20, 20, 20]);
    expect(mixed.tech).toMatchObject({ turret: 20, mortarTurret: 20, boltThrower: 20, crowRattle: 20 });
    expect(mixed.structures.map(({ square }) => square)).toEqual(farm.structures.map(({ square }) => square));
  });
});

describe("a farm with money in its purse, for trying what the shop sells", () => {
  it("has the money asked for and ten of everything pests leave, and is the same farm otherwise", () => {
    const farm = gearedFor(newFarm(1), 18);
    const rich = withPurse(farm, 30_000);

    expect([rich.money, rich.materials]).toEqual([30_000, { slime: 10, feathers: 10, shell: 10 }]);
    expect({ ...rich, money: farm.money, materials: farm.materials }).toEqual(farm);
  });
});
