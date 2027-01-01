import { describe, expect, test } from "vitest";
import { squareAt, squareCenter, tileCenter } from "../../../shared/field";
import { EMPTY_TREE } from "../../../shared/skills";
import { viewOf } from "../../../shared/snapshot";
import { type Buildable, type Farm, NO_CROPS, type Player, type Structure, NO_TECH } from "../../../shared/state";
import { canPickUp, canPlace } from "../../../shared/structures";
import { aStructure, playerIn, testWorld, treeIn, treeWith } from "../../../shared/testWorld";
import { GRID, WALL, WELL } from "../../../shared/tuning";
import { createHintFade, noteFor } from "./note";

const free = squareAt({ x: -11.2, z: 6.3 }) ?? -1;
const nextToIt = { x: squareCenter(free).x + 1.5, z: squareCenter(free).z };
const soil = squareAt(tileCenter(0)) ?? -1;
const stock = { walls: 2, tech: { ...NO_TECH, sprinkler: 1, turret: 1 } };
const trap = { gadgets: { glueTrap: 1, shellWall: 1 } };
const trapper: Pick<Farm, "skills"> = { skills: [{ ...EMPTY_TREE, knacks: ["trapper"] }, EMPTY_TREE] };

function note(item: Buildable, square: number, { farm = {}, self = {}, partner = {}, alone = false }: { farm?: Partial<Farm>; self?: Partial<Player>; partner?: Partial<Player>; alone?: boolean } = {}) {
  const full = testWorld({ farm: { ...stock, ...farm }, one: { ...nextToIt, ...self }, two: { x: 8, z: 8, ...partner } });
  const world = alone ? { ...full, players: full.players.slice(0, 1) } : full;
  const me = playerIn(world, 0);
  const click = canPlace(world, me, item, square) ? "place" : canPickUp(world, me, square) ? "pickUp" : "nothing";
  return noteFor(viewOf(world, 0), me, item, { item, square, click }, null);
}

describe("with something to build in hand", () => {
  test("says what a click places and how many are left", () => {
    expect(note("wall", free)).toEqual({ kind: "click", text: "Place the Pumpkin Wall", left: 2 });
    expect(note("sprinkler", soil, { self: tileCenter(1) })).toMatchObject({ kind: "click", text: "Place the Sprinkler. It starts tomorrow", left: 1 });
  });

  test("says how far a turret reaches, and how near the mortar turret cannot aim", () => {
    const tech = { ...NO_TECH, turret: 1, mortarTurret: 1 };
    expect(note("turret", free, { farm: { tech } })?.text).toBe("Place the Scarecrow Turret. Reaches 7 m");
    expect(note("mortarTurret", free, { farm: { tech } })?.text).toBe("Place the Mortar Turret. Reaches 3 to 10 m");
  });

  test("says what a click picks up, whatever is in hand", () => {
    const structures = [aStructure({ square: free, kind: "turret" })];
    expect(note("wall", free, { farm: { structures } })).toMatchObject({ kind: "click", text: "Pick up the Scarecrow Turret" });
  });

  test.each([["mortar", "Mortar Turret"], ["bolt", "Bolt Thrower"], ["rattle", "Crow Rattle"]] as const)("names the %s by its own name when a click picks it up", (make, name) => {
    const structures = [aStructure({ square: free, kind: "turret", make })];
    expect(note("turret", free, { farm: { structures } })?.text).toBe(`Pick up the ${name}`);
  });

  test("tells a Trapper at night that a click lays the trap", () => {
    expect(note("glueTrap", free, { farm: { phase: "night", ...trap, ...trapper } })).toMatchObject({ kind: "click", text: "Place the Glue Trap", left: 1 });
  });

  test("warns that a damaged wall falls apart", () => {
    const structures = [aStructure({ square: free, hp: WALL.hp - 1 })];
    expect(note("wall", free, { farm: { structures } })).toMatchObject({ kind: "click", text: "Tear down the damaged wall. Nothing is left of it" });
  });

  test("measures a wall against its own most health, a shell wall's or a Handy player's", () => {
    const with_ = (wall: Partial<Structure>) => note("wall", free, { farm: { structures: [aStructure({ square: free, ...wall })] } })?.text;

    expect([with_({ shell: true, hp: 150 }), with_({ hp: 110, most: 115 })]).toEqual(Array(2).fill("Tear down the damaged wall. Nothing is left of it"));
    expect(with_({ hp: 115, most: 115 })).toBe("Pick up the Pumpkin Wall");
  });

  test("tells a Mason that a damaged wall can be moved, and stays damaged", () => {
    const structures = [aStructure({ square: free, hp: 40 })];

    expect(note("wall", free, { farm: { structures, ...treeIn(0, treeWith({ craft: 8, strength: 8 })) } })).toMatchObject({ kind: "click", text: "Pick up the damaged wall. It stays damaged" });
  });

  test("says when the next wall from stock is a damaged one, and not of another kind", () => {
    const chipped = [{ item: "wall", hp: 40 }] as const;

    expect(note("wall", free, { farm: { chipped } })).toMatchObject({ kind: "click", text: "Place the damaged Pumpkin Wall", left: 2 });
    expect(note("shellWall", free, { farm: { chipped, ...trap } })?.text).toBe("Place the Shell Wall");
  });

  test.each([
    ["too far", () => note("wall", free, { self: { x: 8, z: -2 } }), "Too far away. Walk closer"],
    ["a thing out of reach", () => note("wall", free, { self: { x: 8, z: -2 }, farm: { structures: [aStructure({ square: free })] } }), "Too far away. Walk closer"],
    ["on the field", () => note("wall", soil, { self: tileCenter(1) }), "Keep the field free for crops"],
    ["a sprinkler on grass", () => note("sprinkler", free), "Sprinklers go on the field"],
    ["on the well", () => note("turret", squareAt(WELL) ?? -1, { self: { x: WELL.x + 1.5, z: WELL.z } }), "There is no room here"],
    ["on the partner", () => note("wall", free, { partner: squareCenter(free) }), "Two is standing there"],
    ["on oneself", () => note("wall", free, { self: squareCenter(free) }), "You are standing there"],
    ["nothing left", () => note("wall", free, { farm: { walls: 0 } }), "None left to place. Click one to move it"],
    ["a turret at night", () => note("turret", free, { farm: { phase: "night" } }), "Only walls can be moved at night"],
    ["without a partner", () => note("wall", free, { alone: true }), "Building waits for your partner"],
    ["a glue trap at night", () => note("glueTrap", free, { farm: { phase: "night", ...trap } }), "Only walls can be moved at night"],
    ["a Trapper's glue trap out of reach at night", () => note("glueTrap", free, { self: { x: 8, z: -2 }, farm: { phase: "night", ...trap, ...trapper } }), "Too far away. Walk closer"],
    ["a shell wall out of reach at night", () => note("shellWall", free, { self: { x: 8, z: -2 }, farm: { phase: "night", ...trap } }), "Too far away. Walk closer"],
  ])("explains a click that does nothing: %s", (_, ask, text) => {
    expect(ask()).toMatchObject({ kind: "hint", text });
  });

  test("never says there is no room where the rules would allow it from closer by", () => {
    for (let square = 0; square < GRID.columns * GRID.rows; square += 1) {
      const result = note("wall", square, { self: { x: 11, z: 11 } });
      if (result?.text !== "Too far away. Walk closer") continue;
      const world = testWorld({ farm: stock, one: { x: 11, z: 11 }, two: { x: 8, z: 8 } });
      expect(canPlace(world, { ...playerIn(world, 0), ...squareCenter(square) }, "wall", square)).toBe(true);
    }
  });

  test("is quiet in the morning, for a downed player, and with food in hand", () => {
    expect(note("wall", free, { farm: { phase: "morning" } })).toBeNull();
    expect(note("wall", free, { self: { hp: 0 } })).toBeNull();
    expect(note("wall", free, { self: { carrying: { dish: "soup", cooked: true } } })).toBeNull();
  });
});

describe("with a weapon in hand", () => {
  const ask = (tool: "shooter" | "crossbow" | "mortar", byproducts: Farm["byproducts"]) => {
    const world = testWorld({ farm: { byproducts, weapons: { crossbow: 1, mortar: 1, blunderbuss: 0 } } });
    return noteFor(viewOf(world, 0), playerIn(world, 0), tool, null, null);
  };

  test("names the ammo that has run out, and stays quiet while there is some", () => {
    expect(ask("crossbow", { ...NO_CROPS, tomato: 5 })?.text).toBe("Out of carrot tops. Press 3 for another weapon");
    expect(ask("mortar", { ...NO_CROPS, carrot: 5 })?.text).toContain("Out of tomato vines");
    expect(ask("shooter", NO_CROPS)).toBeNull();
    expect(ask("shooter", { ...NO_CROPS, pumpkin: 1, mushroom: 0 })).toBeNull();
  });
});

describe("at the workbench", () => {
  const ask = (farm: Partial<Farm>) => {
    const world = testWorld({ farm: { order: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, ...farm } });
    return noteFor(viewOf(world, 0), playerIn(world, 0), "wall", null, "crossbow");
  };

  test("warns before crafting takes what today's order still needs, whatever is in hand", () => {
    expect(ask({ crops: { ...NO_CROPS, carrot: 4 } })).toEqual({ kind: "warning", text: "The order needs 2 carrots. This leaves none", left: null });
    expect(ask({ crops: { ...NO_CROPS, carrot: 5 } })?.text).toBe("The order needs 2 carrots. This leaves only 1");
  });

  test("says nothing about the order while there is enough for both", () => {
    expect(ask({ crops: { ...NO_CROPS, carrot: 6 } })?.kind).not.toBe("warning");
  });
});

describe("a hint about building", () => {
  const hint = { kind: "hint", text: "There is no room here", left: 7 } as const;

  test("goes once it has said the same for a few seconds, because by then no click is waiting on it", () => {
    const fade = createHintFade();

    expect(fade(hint, 0)).toBe(hint);
    expect(fade(hint, 3.9)).toBe(hint);
    expect(fade({ ...hint, left: 6 }, 4.1)).toBeNull();
  });

  test("comes back when it has something new to say, and what a click does never fades", () => {
    const fade = createHintFade();
    const click = { kind: "click", text: "Place the Pumpkin Wall", left: 7 } as const;
    fade(hint, 0);

    expect(fade(click, 9)).toBe(click);
    expect(fade(click, 30)).toBe(click);
    expect(fade(hint, 31)).toBe(hint);
  });
});
