import { describe, expect, test } from "vitest";
import { tileCenter } from "../../../shared/field";
import { spawnHarvester } from "../../../shared/harvesters";
import { spawnMole } from "../../../shared/moles";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, NO_DISHES, NO_LAND, NO_SEEDS, type Player, type Tile, type Tool } from "../../../shared/state";
import { aCrow, aSlug, playerIn, testWorld } from "../../../shared/testWorld";
import { DAY_SECONDS, GLUE_TRAP, KITCHEN, LAND, WELL, WORKBENCH } from "../../../shared/tuning";
import { TIPS } from "../tips";
import { LESSONS, type Lesson, lessonFor, lessonIn, meetingFor, TELLING } from "./lessons";

const young: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 1, watered: false };
const ripe: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 9, watered: false };
const everything = (but: readonly Lesson[] = []) => new Set<string>(LESSONS.filter((lesson) => !but.includes(lesson)));

interface Case {
  readonly farm?: Partial<Farm>;
  readonly self?: Partial<Player>;
  readonly partner?: Partial<Player>;
  readonly tool?: Tool;
  readonly learned?: ReadonlySet<string>;
}
function lesson({ farm = {}, self = {}, partner = {}, tool = "seeds", learned = new Set() }: Case) {
  const world = testWorld({ farm: { order: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, crops: { carrot: 2, tomato: 0, pumpkin: 0, mushroom: 0 }, ...farm }, one: self, two: partner });
  return lessonFor(viewOf(world, 0), playerIn(world, 0), { tool, learned });
}

describe("the first day", () => {
  test("starts with walking, and nothing else", () => {
    expect(lesson({})).toMatchObject({ lesson: "walk", key: "WASD" });
  });

  test("then runs through the farm work in the order of the story", () => {
    const order: Lesson[] = [];
    let learned = new Set<string>();
    const tiles = [ripe, young, ...Array.from({ length: 10 }, () => EMPTY_TILE)];
    for (let step = 0; step < 6; step += 1) {
      const next = lesson({ learned, farm: { tiles } });
      if (!next) break;
      order.push(next.lesson);
      learned = new Set([...learned, next.lesson]);
    }
    expect(order).toEqual(["walk", "sprint", "plant", "water", "harvest", "chop"]);
  });

  test("never says more than about eight words", () => {
    for (const each of LESSONS) {
      const next = lesson({ learned: everything([each]), farm: { tiles: [young, ripe], phase: "day" } });
      if (next) expect(next.text.split(" ").length).toBeLessThanOrEqual(8);
    }
  });

  test("names the key to pick up the tool first, then the click", () => {
    const learned = everything(["plant"]);
    expect(lesson({ learned, tool: "can" })).toMatchObject({ lesson: "plant", key: "1" });
    expect(lesson({ learned, tool: "seeds" })).toMatchObject({ lesson: "plant", key: "Click" });
  });

  test("sends a player with an empty can to the well", () => {
    const next = lesson({ learned: everything(["water"]), tool: "can", self: { water: 0 }, farm: { tiles: [young] } });
    expect(next).toMatchObject({ lesson: "water", key: "E", at: WELL });
  });

  test("points at the dry plant to water", () => {
    expect(lesson({ learned: everything(["water"]), tool: "can", farm: { tiles: [ripe, young] } })?.at).toEqual(tileCenter(1));
  });

  test("leads a cook from the board to the stove to the crate", () => {
    const learned = everything(["chop", "cook", "deliver"]);
    expect(lesson({ learned })).toMatchObject({ lesson: "chop", at: KITCHEN.board });
    expect(lesson({ learned, self: { carrying: { dish: "soup", cooked: false } } })).toMatchObject({ lesson: "cook", at: KITCHEN.stoves[0] });
    expect(lesson({ learned, self: { carrying: { dish: "soup", cooked: true } } })).toMatchObject({ lesson: "deliver", at: KITCHEN.crate });
  });

  test("asks for a finished dish to come off the stove", () => {
    const next = lesson({ learned: everything(["cook"]), farm: { stoves: [null, { dish: "soup", seconds: 13 }] } });
    expect(next).toMatchObject({ lesson: "cook", at: KITCHEN.stoves[1] });
  });

  test("does not ask for chopping once the order is cooked", () => {
    expect(lesson({ learned: everything(["chop"]), farm: { crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } } })).toBeNull();
  });
});

describe("dusk and night", () => {
  const dusk = { phase: "dusk", secondsLeft: 40, crops: { carrot: 9, tomato: 0, pumpkin: 0, mushroom: 0 } } as const;

  test("shows the workbench at dusk when a weapon can be made", () => {
    expect(lesson({ learned: everything(["craft"]), farm: dusk })).toMatchObject({ lesson: "craft", key: "E", at: WORKBENCH });
  });

  test("does not say E makes a weapon while a special is still to pick there, since E is the pick's then", () => {
    const owed = { ...dusk, weapons: { crossbow: 2, mortar: 0, blunderbuss: 0 } };

    expect(lesson({ learned: everything(["craft"]), farm: owed })).toBeNull();
  });

  test("teaches shooting at the first enemy of the night", () => {
    const night = { phase: "night", secondsLeft: 100, slugs: [aSlug({ x: 8, z: 8 })] } as const;
    expect(lesson({ learned: everything(["shoot"]), farm: night, tool: "seeds" })).toMatchObject({ lesson: "shoot", key: "3" });
    expect(lesson({ learned: everything(["shoot"]), farm: night, tool: "shooter" })).toMatchObject({ lesson: "shoot", key: "Click" });
  });

  test("puts dodging before anything else when an enemy is close", () => {
    const close = { phase: "night", secondsLeft: 100, slugs: [aSlug({ x: 1, z: 0 })] } as const;
    expect(lesson({ learned: everything(["shoot", "dodge"]), farm: close, self: { x: 0, z: 0 } })).toMatchObject({ lesson: "dodge", key: "Space" });
  });

  test("puts helping a downed partner first, next to the partner", () => {
    const next = lesson({ learned: everything(["revive", "dodge"]), partner: { hp: 0, x: 4, z: 2 } });
    expect(next).toMatchObject({ lesson: "revive", key: "E", at: { x: 4, z: 2 } });
  });

  test("a downed player only learns to call for help", () => {
    expect(lesson({ learned: everything(["ping", "plant"]), self: { hp: 0 } })).toMatchObject({ lesson: "ping", key: "F" });
    expect(lesson({ learned: everything(["plant"]), self: { hp: 0 } })).toBeNull();
    // With the partner down too there is nobody to call.
    expect(lesson({ learned: everything(["ping", "plant"]), self: { hp: 0 }, partner: { hp: 0 } })).toBeNull();
  });

  test("teaches placing what the farm has built but not placed", () => {
    expect(lesson({ learned: everything(["build"]), farm: { walls: 1 }, tool: "seeds" })).toMatchObject({ lesson: "build", key: "4" });
    expect(lesson({ learned: everything(["build"]), farm: { walls: 1 }, tool: "wall" })).toMatchObject({ lesson: "build", key: "Click" });
  });
});

describe("learning", () => {
  test("is said nothing at all once everything is learned", () => {
    expect(lesson({ learned: everything() })).toBeNull();
  });

  test("counts only what the player did, but the farm's walls and building for both", () => {
    expect(lessonIn({ type: "planted", slot: 0, tile: 1 }, 0)).toBe("plant");
    expect(lessonIn({ type: "planted", slot: 1, tile: 1 }, 0)).toBeNull();
    expect(lessonIn({ type: "crafted", slot: 1, recipe: "wall", level: 1 }, 0)).toBe("craft");
    expect(lessonIn({ type: "crafted", slot: 1, recipe: "crossbow", level: 1 }, 0)).toBeNull();
    expect(lessonIn({ type: "crafted", slot: 0, recipe: "crossbow", level: 1 }, 0)).toBe("craft");
    expect(lessonIn({ type: "rolled", slot: 0 }, 0)).toBe("dodge");
    expect(lessonIn({ type: "taken", slot: 0, stove: 0, dish: "soup" }, 0)).toBe("cook");
  });
});

describe("meeting an enemy", () => {
  const night = { phase: "night", secondsLeft: 100 } as const;
  const view = (farm: Partial<Farm>) => viewOf(testWorld({ farm: { ...night, ...farm } }), 0);

  test("names the first slug in sight", () => {
    expect(meetingFor(view({ slugs: [aSlug({ id: 4, x: 2, z: 2 })] }), () => true, new Set())).toMatchObject({ enemy: "slug", id: 4 });
  });

  test("says nothing about one already met, or one out of sight", () => {
    const slugs = [aSlug({ id: 4, x: 2, z: 2 })];
    expect(meetingFor(view({ slugs }), () => true, new Set(["met-slug"]))).toBeNull();
    expect(meetingFor(view({ slugs }), () => false, new Set())).toBeNull();
  });

  test("names a mole, a harvester pest, a gold sack and a bloated slug apart, each with its one line", () => {
    const farm = spawnHarvester(spawnHarvester(spawnMole(testWorld().farm, { x: 1, z: 1 }), { x: 2, z: 2 }), { x: 3, z: 3 }, true);
    const all = viewOf(testWorld({ farm: { ...farm, slugs: [aSlug({ id: 90, bloated: true })] } }), 0);
    const cards = ["bloated", "mole", "harvester", "loaded"].map((_, met, kinds) => meetingFor(all, () => true, new Set(kinds.slice(0, met).map((kind) => `met-${kind}`))));

    expect(cards.map((card) => card && `${card.name}. ${card.warning}.`)).toEqual(["Bloated slug. Pop it among the others.","Mole. Stand on the mound and press E.", "Harvester. Stop it before it gets out.", "Gold sack. Do not let it leave."]);
  });

  test("tells how to answer a mole at its first mound, once that is on ground a player can stand on", () => {
    const met = (act: "tunnel" | "rise", x = 1) => meetingFor(view({ moles: spawnMole(testWorld().farm, { x, z: 1 }).moles.map((mole) => ({ ...mole, act })) }), () => true, new Set());

    expect(met("tunnel")).toMatchObject({ enemy: "mole", warning: "Stand on the mound and press E" });
    expect(met("tunnel", -24)).toBeNull();
    expect(met("rise")).toBeNull();
  });

    const at = { x: 2, z: 2 };

  test("names the beetle, the spitter, Old Ironback and the Magpie Queen with what to do about each", () => {
    const seen = (enemies: object) => meetingFor({ ...view({}), ...enemies }, () => true, new Set());
    expect(seen({ beetles: [{ id: 5, ...at, elite: false }] })).toMatchObject({ enemy: "beetle", name: "Beetle", warning: "Its back is soft" });
    expect(seen({ beetles: [{ id: 6, ...at, elite: true }] })).toMatchObject({ enemy: "ironback", name: "Old Ironback" });
    expect(seen({ spitters: [{ id: 7, ...at }] })).toMatchObject({ enemy: "spitter", name: "Spitter", warning: "Keep moving" });
    expect(seen({ crows: [{ ...aCrow({ id: 8, ...at }), queen: true }] })).toMatchObject({ enemy: "queen", name: "The Magpie Queen" });
  });
});

describe("the bell", () => {
  const full = { ...NO_DISHES, soup: 1 };
  const gone = { phase: "day", secondsLeft: 30, order: full, crate: full } as const;

  test("teaches the vote for night with the N key once the van has paid for the whole order, and not before", () => {
    expect(lesson({ farm: gone, learned: everything(["bell"]) })).toMatchObject({ lesson: "bell", key: "N", text: "Ready for night. Or ring the bell", at: WELL });
    expect(lesson({ farm: { phase: "day", secondsLeft: 30, order: full }, learned: everything(["bell"]) })).toBeNull();
    expect(lesson({ farm: { ...gone, secondsLeft: DAY_SECONDS - 30 }, learned: everything(["bell"]) })).toBeNull();
  });

  test("waits while there is still something to pick up today", () => {
    const find = { id: 1, kind: "branch", crop: "carrot", x: 2, z: 2 } as const;
    expect(lesson({ farm: { ...gone, finds: [find] }, learned: everything(["bell", "finds"]) })).toMatchObject({ lesson: "finds" });
  });

  test("is not taught to a player who has already voted", () => {
    expect(lesson({ farm: gone, self: { ready: true }, learned: everything(["bell"]) })).toBeNull();
  });

  test("is learned when anyone rings it", () => {
    expect(lessonIn({ type: "bellRung", slot: 1 }, 0)).toBe("bell");
  });
});

describe("lessons keep out of the way", () => {
  const night = { phase: "night", secondsLeft: 100 } as const;

  test("teach no farm work at night", () => {
    const tiles = testWorld().farm.tiles.map(() => ripe);
    expect(lesson({ farm: { ...night, tiles }, learned: everything(["harvest", "walk", "sprint"]) })).toBeNull();
  });

  test("teach only the fight while an enemy is near, by day too", () => {
    const tiles = testWorld().farm.tiles.map(() => ripe);
    const slugs = [aSlug({ x: 4, z: 0 })];
    expect(lesson({ farm: { phase: "day", secondsLeft: 100, tiles, slugs }, learned: everything(["harvest", "dodge"]) })).toBeNull();
  });
});

describe("the new farm work, after day 1", () => {
  const plain = { crops: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 }, order: { soup: 0, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } };
  const later = (day: number, farm: Partial<Farm>, but: Lesson) => lesson({ learned: everything([but]), farm: { ...plain, day, ...farm } });

  test("each waits for its day, and then for the moment it matters", () => {
    const find = { id: 1, kind: "mushrooms", crop: "carrot", x: 2, z: 2 } as const;
    expect(later(1, { finds: [find] }, "finds")).toMatchObject({ key: "E", at: { x: 2, z: 2 } });
    expect(later(1, {}, "finds")).toBeNull();

  });

  test("farming's finer points are a morning's tip and no lesson: soil, neighbors and compost", () => {
    const told = TIPS.map(({ id }) => id);

    for (const point of ["soil", "neighbors", "compost"]) expect(LESSONS as readonly string[]).not.toContain(point);
    for (const tip of ["sameCrop", "rest", "neighbors", "compost"]) expect(told).toContain(tip);
    expect(lessonIn({ type: "composted", slot: 0 }, 0)).toBeNull();
    expect(lessonIn({ type: "fed", slot: 0, tile: 1 }, 0)).toBeNull();
  });

  test("defensive seeds are pointed out once the farm has some", () => {
    expect(later(4, { seeds: { ...NO_SEEDS, marigold: 1 } }, "guards")).toMatchObject({ key: "1", text: "Marigold seeds are behind key 1 too" });
  });

  test("finds are learned by picking one up", () => {
    expect(lessonIn({ type: "found", slot: 0, kind: "branch", x: 0, z: 0 }, 0)).toBe("finds");
  });
});

describe("phase 4's new things, one at a time, each when it first matters", () => {
  const plain = { crops: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 }, order: NO_DISHES };
  const now = (farm: Partial<Farm>, but: Lesson) => lesson({ learned: everything([but]), farm: { ...plain, day: 6, ...farm } });
  const noMaterials = { slime: 0, feathers: 0, shell: 0 };

  test("land and gadgets are only told once, so they can never keep the night vote from showing", () => {
    expect(TELLING).toEqual(expect.arrayContaining(["land", "gadget"]));
  });

  test("land waits until the money is there, then points at its sign", () => {
    expect(now({ money: LAND.south.price - 1 }, "land")).toBeNull();
    expect(now({ money: LAND.south.price }, "land")).toMatchObject({ key: "E", text: "Buy the South Paddock at its sign", at: LAND.south.sign });
    expect(now({ money: LAND.south.price, phase: "dusk" }, "land")).toBeNull();
  });

  test("weeds are pointed out once the east field is the farm's", () => {
    const tiles = Array.from({ length: 80 }, (_, index) => (index === 72 ? { ...EMPTY_TILE, overgrown: true } : EMPTY_TILE));
    expect(now({ tiles }, "clear")).toBeNull();
    expect(now({ tiles, land: { ...NO_LAND, east: true } }, "clear")).toMatchObject({ key: "E", text: "Hold to clear the weeds", at: tileCenter(72) });
  });

  test("what enemies leave is told once there is some, and a glue trap once there is enough for one", () => {
    expect(now({ materials: noMaterials }, "materials")).toBeNull();
    expect(now({ materials: { ...noMaterials, slime: 1 } }, "materials")).toMatchObject({ text: "The shop takes slime, feathers and shell", at: KITCHEN.crate });
    expect(now({ materials: { ...noMaterials, slime: GLUE_TRAP.cost.slime - 1 } }, "gadget")).toBeNull();
    expect(now({ materials: { ...noMaterials, slime: GLUE_TRAP.cost.slime } }, "gadget")).toMatchObject({ key: "Click", text: "Make a Glue Trap here", at: WORKBENCH });
  });

  test("are learned by doing them; land and what the shop takes count for both players", () => {
    expect(lessonIn({ type: "boughtLand", slot: 1, land: "south" }, 0)).toBe("land");
    expect(lessonIn({ type: "clearedTile", slot: 0, tile: 72, seeds: null }, 0)).toBe("clear");
    expect(lessonIn({ type: "boughtGear", slot: 1, gear: "light" }, 0)).toBe("materials");
    expect(lessonIn({ type: "madeGadget", slot: 0, gadget: "glueTrap" }, 0)).toBe("gadget");
  });
});

test("the first mushroom in a pocket teaches the throw, by day or night, and throwing one is having learned it", () => {
  const learned = everything(["toss"]);

  expect(lesson({ learned, farm: { pocket: 1 } })).toMatchObject({ lesson: "toss", key: "G" });
  expect(lesson({ learned, farm: { pocket: 1, phase: "night" } })).toMatchObject({ lesson: "toss" });
  expect(lesson({ learned })).toBeNull();
  expect(lessonIn({ type: "tossed", slot: 0, x: 0, z: 0, to: { x: 4, z: 0 } }, 0)).toBe("toss");
});

test("crossfire is told once there is a second weapon and night is near, and landing one is having learned it", () => {
  const learned = everything(["crossfire"]);
  const weapons = { crossbow: 1, mortar: 0, blunderbuss: 0 };
  const hit = { type: "hit", enemy: "slug", id: 1, slot: 0, damage: 9, poise: 18, weak: false, armored: false, angle: 0, x: 0, z: 0 } as const;

  expect(lesson({ learned, farm: { weapons, phase: "dusk" } })).toMatchObject({ lesson: "crossfire", key: "", text: "You and your partner: two different weapons stun sooner" });
  expect(lesson({ learned, farm: { weapons } })).toBeNull();
  expect(lesson({ learned, farm: { phase: "night" } })).toBeNull();
  expect(lessonIn({ ...hit, crossed: true }, 0)).toBe("crossfire");
  expect(lessonIn(hit, 0)).toBeNull();
});
