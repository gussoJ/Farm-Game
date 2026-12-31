// What builds do to things: walls, traps, the harvest's ammunition and pots (docs/SKILLS.md, sections 4 and 5), for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter, tileCenter } from "./field";
import { upgradeFarm } from "./migrate";
import { SAVED_IN_P5 } from "./savedInP5";
import type { Tree } from "./skills";
import { applySnapshot, diff, viewOf } from "./snapshot";
import { type CropId, EMPTY_TILE, type Farm, fullHp, newFarm, NO_OUTFIT, type Player, type Pot, seatFarm, type Slot, type World } from "./state";
import { inStock } from "./structures";
import { aStructure, bareFarm, playerIn, QUIET_NIGHT, run, testWorld, treeIn, treeWith } from "./testWorld";
import { COOK_SECONDS, CROPS, GLUE_TRAP, GRID, KITCHEN, QUICK_STOVE_SPEED, SHELL_WALL, TICK_HZ, TILE_SIZE, WALL } from "./tuning";

const FAR = { x: 11, z: 11 };
const HOLD = { type: "interact", down: true, tile: null, dish: null } as const;
const HANDY = treeWith({ craft: 8 });
const HOMESTEADER = treeWith({ craft: 14 });
const MASON = treeWith({ craft: 8, strength: 8 });
const GREAT_MASON = treeWith({ craft: 14, strength: 8 });
const SNARE = treeWith({ craft: 8, aim: 8 });
/** Two squares of free ground behind the field, one behind the other, and the player beside the first. */
const SQUARE = squareAt({ x: 0, z: -3 }) ?? -1;
const BEHIND = SQUARE - GRID.columns;
const beside = { x: squareCenter(SQUARE).x + TILE_SIZE, z: squareCenter(SQUARE).z };

describe.each<Slot>([0, 1])("in seat %i", (slot) => {
  const partner: Slot = slot === 0 ? 1 : 0;
  const worldFor = (player: Partial<Player>, farm: Partial<Farm>): World => testWorld({ farm, ...(slot === 0 ? { one: player, two: FAR } : { one: FAR, two: player }) });
  const stocked = { walls: 3, gadgets: { glueTrap: 2, shellWall: 2 } } as const;
  /** The same with this seat's tree, or another's. */
  const builder = (tree: Tree, farm: Partial<Farm> = {}, whose: Slot = slot) => worldFor(beside, { ...stocked, ...treeIn(whose, tree), ...farm });
  const place = (world: World, item: "wall" | "shellWall" | "glueTrap", square = SQUARE) => applyAction(world, slot, { type: "place", item, square });
  const lift = (world: World, square = SQUARE) => applyAction(world, slot, { type: "pickUp", square });
  const standing = (world: World) => world.farm.structures[0];
  const bitten = (world: World, hp: number): World => ({ ...world, farm: { ...world.farm, structures: world.farm.structures.map((each) => ({ ...each, hp })) } });

  describe("walls", () => {
    test.each([
      ["Handy", HANDY, 115, 230],
      ["Homesteader", HOMESTEADER, 130, 260],
      ["a Mason who is Handy", MASON, 140, 255],
      ["a Mason who is a Homesteader", GREAT_MASON, 155, 285],
    ])("those of %s stand with more health, pumpkin and shell alike, and remember it", (_who, tree, wall, shell) => {
      for (const [item, hp] of [["wall", wall], ["shellWall", shell]] as const) {
        const built = standing(place(builder(tree), item));

        expect(built).toMatchObject({ hp, most: hp });
        expect(built && fullHp(built)).toBe(hp);
      }
    });

    test("anyone else's are plain and carry no mark, the partner's builds or not", () => {
      for (const world of [builder(treeWith({})), builder(GREAT_MASON, {}, partner)]) {
        expect(standing(place(world, "wall"))).toEqual(aStructure({ id: world.farm.nextId, square: SQUARE }));
        expect(standing(place(world, "shellWall"))?.hp).toBe(SHELL_WALL.hp);
      }
    });

    test("one that remembers can be mended up to all of it, by seeds or by a branch, by anyone", () => {
      const built = place(builder(HOMESTEADER, { byproducts: { carrot: 0, tomato: 0, pumpkin: 9, mushroom: 0 } }), "wall");
      const hurt = bitten({ ...built, farm: { ...built.farm, skills: newFarm(1).skills } }, 115);

      expect(standing(run(applyAction(hurt, slot, HOLD), 5 * WALL.repairSeconds))?.hp).toBe(130);
      expect(standing(applyAction({ ...hurt, farm: { ...hurt.farm, branches: 1 } }, slot, HOLD))?.hp).toBe(130);
    });

    test("one that is whole goes back in stock, and the next to set it down makes it theirs", () => {
      const lifted = lift(place(builder(HOMESTEADER), "wall"));
      const plain = { ...lifted, farm: { ...lifted.farm, skills: newFarm(1).skills } };

      expect(lifted.farm).toMatchObject({ walls: 3, structures: [], chipped: [] });
      expect(standing(place(plain, "wall"))).toMatchObject({ hp: WALL.hp });
      expect(standing(place(plain, "wall"))).not.toHaveProperty("most");
    });
  });

  describe("a Mason moves damaged walls", () => {
    test.each(["wall", "shellWall"] as const)("a damaged %s can be picked up, and is set down again as damaged as it was", (item) => {
      const built = bitten(place(builder(MASON, QUIET_NIGHT), item), 40);

      const lifted = lift(built);
      const again = place(lifted, item, BEHIND);

      expect(inStock(lifted.farm, item)).toBe(inStock(builder(MASON).farm, item));
      expect(lifted.farm.chipped).toEqual([{ item, hp: 40 }]);
      expect(standing(again)).toMatchObject({ square: BEHIND, hp: 40, most: item === "wall" ? 140 : 255 });
      expect(again.farm.chipped).toEqual([]);
      // The next one from stock is whole again.
      expect(place(again, item).farm.structures[1]).toMatchObject({ hp: item === "wall" ? 140 : 255 });
    });

    test("the one picked up last is set down first, and each kind keeps to its own", () => {
      const walls = [aStructure({ id: 50, square: SQUARE, hp: 30 }), aStructure({ id: 51, square: BEHIND, hp: 60 }), aStructure({ id: 52, square: SQUARE - 1, hp: 90, shell: true })];
      const lifted = walls.reduce((world, { square }) => lift(world, square), builder(MASON, { structures: walls }));

      const after = place(place(lifted, "wall"), "wall", BEHIND);

      expect(after.farm.structures.map(({ hp }) => hp)).toEqual([60, 30]);
      expect(after.farm.chipped).toEqual([{ item: "shellWall", hp: 90 }]);
    });

    test("it is no free repair: whoever sets it down gives it no health it did not have, and in weaker hands it stays a damaged wall", () => {
      const strong = lift(bitten(place(builder(GREAT_MASON), "wall"), 150));
      const byAnyone = place({ ...strong, farm: { ...strong.farm, skills: newFarm(1).skills } }, "wall");

      expect(standing(byAnyone)?.hp).toBe(WALL.hp - 1);
      expect(standing(place(strong, "wall"))).toMatchObject({ hp: 150, most: 155 });
    });

    test("set down by weaker hands and taken up by the Mason again, it has gained nothing", () => {
      const strong = lift(bitten(place(builder(GREAT_MASON), "wall"), 140));
      const byAnyone = place({ ...strong, farm: { ...strong.farm, skills: newFarm(1).skills } }, "wall");

      const again = place(lift({ ...byAnyone, farm: { ...byAnyone.farm, ...treeIn(slot, GREAT_MASON) } }), "wall");

      expect(standing(again)?.most).toBe(155);
      expect(standing(again)?.hp).toBeLessThanOrEqual(140);
    });

    test("without a Mason's hands a damaged wall falls apart, whoever set it down", () => {
      for (const tree of [HANDY, treeWith({ strength: 14 })]) expect(lift(bitten(place(builder(tree), "wall"), 40)).farm).toMatchObject({ walls: 2, structures: [], chipped: [] });
      const theirs = bitten(place(builder(MASON), "wall"), 40);
      expect(lift({ ...theirs, farm: { ...theirs.farm, ...treeIn(partner, MASON) } }).farm).toMatchObject({ walls: 2, structures: [], chipped: [] });
    });

    test("a glue trap with uses gone is spent as ever", () => {
      const trap = bitten(place(builder(MASON), "glueTrap"), GLUE_TRAP.uses - 1);

      expect(lift(trap).farm).toMatchObject({ gadgets: { glueTrap: 1 }, chipped: [] });
    });

    test("both players see the damaged walls in stock", () => {
      const built = bitten(place(builder(MASON), "wall"), 40);
      const lifted = lift(built);
      const change = diff(built, lifted, 2);

      expect(change && applySnapshot(viewOf(built, 1), change).chipped).toEqual([{ item: "wall", hp: 40 }]);
    });
  });

  test("a Runner mends in 0.35 s, and a partner's Runner does nothing", () => {
    const mending = (whose: Slot) => {
      const world = builder(treeWith({ agility: 8, craft: 8 }, ["mender"]), { structures: [aStructure({ square: SQUARE, hp: 20 })], byproducts: { carrot: 0, tomato: 0, pumpkin: 9, mushroom: 0 } }, whose);
      return standing(run(applyAction(world, slot, HOLD), 0.7))?.hp;
    };

    expect([mending(slot), mending(partner)]).toEqual([20 + 2 * WALL.repairHp, 20 + WALL.repairHp]);
  });

  test("Snare's glue traps hold eight pests, and one never used goes back in stock", () => {
    const laid = place(builder(SNARE), "glueTrap");

    expect(standing(laid)).toMatchObject({ kind: "glueTrap", hp: 8, most: 8 });
    expect(standing(place(builder(SNARE, {}, partner), "glueTrap"))?.hp).toBe(GLUE_TRAP.uses);
    expect(lift(laid).farm.gadgets.glueTrap).toBe(2);
    expect(lift(bitten(laid, GLUE_TRAP.uses)).farm.gadgets.glueTrap).toBe(1);
  });

  describe("the harvest's ammunition", () => {
    const tile = 5;
    /** Tops, vines or seeds of one ripe crop picked by this seat's player. */
    function picked(crop: CropId, tree: Tree, whose: Slot = slot, extra: Partial<Farm> = {}): number {
      const tiles = bareFarm().tiles.map((each, index) => (index === tile ? { ...EMPTY_TILE, crop, grown: CROPS[crop].days } : each));
      const world = worldFor(tileCenter(tile), { tiles, ...treeIn(whose, tree), ...extra });
      const own = (each: World) => seatFarm(each.farm, slot).byproducts[crop];
      return own(applyAction(world, slot, { ...HOLD, tile })) - own(world);
    }

    test("Handy gets a quarter more and a Homesteader half again as much, in whole pieces, and the partner's build does nothing", () => {
      const crops = ["carrot", "tomato", "pumpkin"] as const;

      expect(crops.map((crop) => picked(crop, treeWith({})))).toEqual([4, 5, 8]);
      expect(crops.map((crop) => picked(crop, HANDY))).toEqual([5, 6, 10]);
      expect(crops.map((crop) => picked(crop, HOMESTEADER))).toEqual([6, 8, 12]);
      expect(crops.map((crop) => picked(crop, HOMESTEADER, partner))).toEqual([4, 5, 8]);
    });

    test("the ammo belt counts on top", () => {
      const outfit = { ...NO_OUTFIT, worn: { boots: null, belt: "ammo" as const } };
      const belted = slot === 0 ? { outfit } : { outfit: NO_OUTFIT, second: { ...newFarm(1).second, outfit } };

      expect(picked("pumpkin", HOMESTEADER, slot, belted)).toBe(18);
    });
  });

  describe("a Homesteader's pots", () => {
    const cooking = (tree: Tree, whose: Slot = slot, farm: Partial<Farm> = {}) =>
      applyAction(worldFor({ ...KITCHEN.stoves[0], carrying: { dish: "soup", cooked: false } }, { ...treeIn(whose, tree), ...farm }), slot, HOLD);
    /** Seconds until the pot on the first stove is done. */
    function doneAfter(start: World): number {
      let world = { ...start, events: [] } as World;
      let ticks = 0;
      while (!world.events.some(({ type }) => type === "done") && ticks < 1000) {
        world = run({ ...world, events: [] }, 1 / TICK_HZ);
        ticks += 1;
      }
      return ticks / TICK_HZ;
    }

    test("cook 15% faster, on a Quick Stove as well, and stay so when they leave the stove to someone else", () => {
      const quick = { tech: { bigCan: 0, quickStove: 1, sprinkler: 0, turret: 0 } };

      expect(doneAfter(cooking(HOMESTEADER))).toBeCloseTo(COOK_SECONDS / 1.15, 1);
      expect(doneAfter(cooking(HOMESTEADER, slot, quick))).toBeCloseTo(COOK_SECONDS / 1.15 / QUICK_STOVE_SPEED, 1);
      const left = cooking(HOMESTEADER);
      expect(doneAfter({ ...left, farm: { ...left.farm, skills: newFarm(1).skills } })).toBeCloseTo(COOK_SECONDS / 1.15, 1);
    });

    test("anyone else's cook as ever and carry no mark", () => {
      for (const world of [cooking(HANDY), cooking(HOMESTEADER, partner)]) {
        expect(world.farm.stoves[0]).toEqual({ dish: "soup", seconds: 0, bonus: 0 } satisfies Pot);
        expect(doneAfter(world)).toBeCloseTo(COOK_SECONDS, 1);
      }
      expect(playerIn(cooking(HANDY), slot).carrying).toBeNull();
    });
  });
});

test("a farm saved by the live game has plain walls and pots, and no damaged wall in stock", () => {
  const farm = upgradeFarm({ ...SAVED_IN_P5, structures: [aStructure({ square: SQUARE, hp: 60 })], stoves: [{ dish: "soup", seconds: 3 }, null, null] });

  expect(farm.chipped).toEqual([]);
  expect(farm.structures).toEqual([aStructure({ square: SQUARE, hp: 60 })]);
  expect(farm.structures.map(fullHp)).toEqual([WALL.hp]);
  expect(farm.stoves[0]).toEqual({ dish: "soup", seconds: 3 });
});
