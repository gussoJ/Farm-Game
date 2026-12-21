import { describe, expect, test } from "vitest";
import { tileCenter } from "../../../shared/field";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, NO_DISHES, NO_SEEDS, type Player, type Tile, type Tool } from "../../../shared/state";
import { aCrow, aSlug, playerIn, testWorld } from "../../../shared/testWorld";
import { COMPOST_HEAP, DAY_SECONDS, KITCHEN, WELL, WORKBENCH } from "../../../shared/tuning";
import { LESSONS, type Lesson, lessonFor, lessonIn, meetingFor } from "./lessons";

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

  test("names the beetle, the spitter, Old Ironback and the Magpie Queen with what to do about each", () => {
    const at = { x: 2, z: 2 };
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

  test("waits while there is still something to pick up or compost today", () => {
    const find = { id: 1, kind: "branch", crop: "carrot", x: 2, z: 2 } as const;
    expect(lesson({ farm: { ...gone, finds: [find] }, learned: everything(["bell", "finds"]) })).toMatchObject({ lesson: "finds" });
    expect(lesson({ farm: gone, learned: everything(["bell", "compost"]) })).toMatchObject({ lesson: "compost" });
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
  const tired: Tile = { ...EMPTY_TILE, soil: 0 };

  test("each waits for its day, and then for the moment it matters", () => {
    const find = { id: 1, kind: "mushrooms", crop: "carrot", x: 2, z: 2 } as const;
    expect(later(1, { finds: [find] }, "finds")).toMatchObject({ key: "E", at: { x: 2, z: 2 } });
    expect(later(1, {}, "finds")).toBeNull();

    const tops = { byproducts: { carrot: 4, tomato: 0, pumpkin: 0, mushroom: 0 } };
    expect(later(1, { byproducts: { carrot: 3, tomato: 0, pumpkin: 0, mushroom: 0 } }, "compost")).toBeNull();
    expect(later(1, tops, "compost")).toMatchObject({ key: "E", at: COMPOST_HEAP });

    expect(later(5, { tiles: [EMPTY_TILE] }, "soil")).toBeNull();
    expect(later(5, { tiles: [tired] }, "soil")).toMatchObject({ lesson: "soil", at: tileCenter(0), text: "Tired soil. Compost it, or leave it empty a night" });

    const bothSeeds = { seeds: { ...NO_SEEDS, carrot: 2, tomato: 2 } };
    expect(later(3, bothSeeds, "neighbors")).toBeNull();
    expect(later(4, { seeds: { ...NO_SEEDS, carrot: 2 } }, "neighbors")).toBeNull();
    expect(later(4, bothSeeds, "neighbors")).toMatchObject({ text: "Carrots grow better beside tomatoes" });
  });

  test("defensive seeds are pointed out once the farm has some", () => {
    expect(later(4, { seeds: { ...NO_SEEDS, marigold: 1 } }, "guards")).toMatchObject({ key: "1", text: "Marigold seeds are behind key 1 too" });
  });

  test("compost and finds are learned by doing them", () => {
    expect(lessonIn({ type: "composted", slot: 0 }, 0)).toBe("compost");
    expect(lessonIn({ type: "found", slot: 0, kind: "branch", x: 0, z: 0 }, 0)).toBe("finds");
    expect(lessonIn({ type: "fed", slot: 0, tile: 1 }, 0)).toBe("soil");
  });
});
