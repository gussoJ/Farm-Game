import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import type { NightView } from "../../../shared/snapshot";
import type { Farm } from "../../../shared/state";
import { stepWorld } from "../../../shared/simulation";
import { aBeetle, aCrow, aMole, aSlug, aSpitter, testWorld } from "../../../shared/testWorld";
import { NIGHT_SECONDS, TICK_HZ } from "../../../shared/tuning";
import { ALL_ENTRANCES } from "../../../shared/world";
import { dropsUnseen, lastEnemies, nightNews, toPointAt, waveLine } from "./night";

const viewWith = (farm: Partial<Farm>) => viewOf(testWorld({ farm: { phase: "night", secondsLeft: 20, ...farm } }), 0);

describe("the end of a night", () => {
  test("is counted only once the last wave has come", () => {
    const slugs = [aSlug(), aSlug({ id: 4 })];

    expect(nightNews(viewWith({ slugs, slugsToCome: 1 }))).toBeNull();
    expect(nightNews(viewWith({ slugs, crowsToCome: 1 }))).toBeNull();
    expect(nightNews(viewWith({ slugs, crows: [aCrow()] }))).toEqual({ kind: "left", text: "2 slugs and 1 crow left" });
    expect(nightNews(viewWith({ crows: [aCrow()] }))?.text).toBe("1 crow left");
  });

  test("counts beetles and spitters too, and never says the last one is leaving while they stay", () => {
    const beetles = [aBeetle()];
    const spitters = [aSpitter({ id: 8 }), aSpitter({ id: 9 })];

    expect(nightNews(viewWith({ slugs: [aSlug()], beetles, spitters }))?.text).toBe("1 slug, 1 beetle and 2 spitters left");
    expect(nightNews(viewWith({ slugs: [aSlug({ full: true })], spitters }))?.kind).toBe("left");
  });

  test("says when the rest is only on its way out", () => {
    expect(nightNews(viewWith({ slugs: [aSlug({ full: true })] }))).toEqual({ kind: "leaving", text: "The last one is leaving" });
    expect(nightNews(viewWith({ slugs: [aSlug({ full: true }), aSlug({ id: 4 })] }))?.kind).toBe("left");
  });

  test("promises dawn once everyone is gone, and says nothing in a lull between two waves", () => {
    expect(nightNews(viewWith({}))?.kind).toBe("dawn");
    expect(nightNews(viewWith({ slugsToCome: 2 }))).toBeNull();
    expect(nightNews(viewWith({ crowsToCome: 1 }))).toBeNull();
    expect(nightNews(viewWith({ phase: "day" }))).toBeNull();
  });

  test.each([1, 5, 12])("never counts, and never promises dawn, while the rules still have more to send, on day %i", (day) => {
    let world = testWorld({ farm: { phase: "night", secondsLeft: NIGHT_SECONDS, day, slugsToCome: 9, crowsToCome: 3 }, one: { x: 11, z: 11 }, two: { x: 11, z: -11 } });
    for (let tick = 0; tick < (NIGHT_SECONDS - 1) * TICK_HZ; tick += 1) {
      world = stepWorld(world, 1 / TICK_HZ);
      if (world.farm.slugsToCome + world.farm.crowsToCome > 0) expect(nightNews(viewOf(world, 0))).toBeNull();
    }
  });
});

describe("arrows to the last enemies", () => {
  test("are for the few that nobody is close to", () => {
    const slugs = [aSlug({ id: 1, x: 9, z: 9 }), aSlug({ id: 2, x: 0, z: 1 })];

    expect(lastEnemies(viewWith({ slugs }), { x: 0, z: 0 })).toEqual([{ id: 1, enemy: "slug", x: 9, z: 9 }]);
    expect(lastEnemies(viewWith({ slugs }), undefined)).toHaveLength(2);
  });

  test("wait until only a few are left, and skip the ones that are leaving", () => {
    const many = [1, 2, 3, 4].map((id) => aSlug({ id, x: 9 }));

    expect(lastEnemies(viewWith({ slugs: many }), undefined)).toEqual([]);
    expect(lastEnemies(viewWith({ slugs: many.slice(1) }), undefined)).toHaveLength(3);
    expect(lastEnemies(viewWith({ slugs: [aSlug({ full: true }), aSlug({ id: 4 })] }), undefined).map(({ id }) => id)).toEqual([4]);
  });

  test("find the last mole too, wherever it digs", () => {
    expect(lastEnemies(viewWith({ moles: [aMole({ id: 40, x: -18 })] }), undefined)).toEqual([{ id: 40, enemy: "mole", x: -18, z: 0 }]);
  });
});

describe("arrows to crows", () => {
  const many = [1, 2, 3, 4, 5].map((id) => aSlug({ id }));
  const here = { x: 0, z: 0 };
  const hidden = () => false;

  test("show the closest one with a crop marked that cannot be seen, however many enemies there are and wherever the partner is", () => {
    const crows = [aCrow({ id: 10, x: -11, target: 3 }), aCrow({ id: 11, x: 9, target: 4 }), aCrow({ id: 12, x: 1 })];
    const view = viewWith({ slugs: many, crows, slugsToCome: 3 });

    expect(toPointAt(view, here, { x: 9, z: 0 }, hidden)).toEqual([{ id: 11, enemy: "crow", x: 9, z: 0 }]);
    expect(toPointAt(view, here, undefined, ({ x }) => x > 0).map(({ id }) => id)).toEqual([10]);
    expect(toPointAt(view, here, undefined, () => true)).toEqual([]);
  });

  test("leave out crows that are fed or scared off", () => {
    const crows = [aCrow({ id: 10, x: 9, full: true, target: 1 }), aCrow({ id: 11, x: 9, act: "flee", target: 1 }), aCrow({ id: 12, x: 9 })];

    expect(toPointAt(viewWith({ slugs: many, crows, slugsToCome: 3 }), here, undefined, hidden)).toEqual([]);
  });

  test("never point twice at one of the last enemies", () => {
    expect(toPointAt(viewWith({ crows: [aCrow({ id: 10, x: 9 })] }), here, undefined, hidden).map(({ id }) => id)).toEqual([10]);
  });
});

describe("arrows to thieves", () => {
  const many = [1, 2, 3, 4, 5].map((id) => aSlug({ id }));
  const here = { x: 0, z: 0 };

  test("point at every pest taking a crop out of view, the one nearest done first, since its ring cannot be seen from here", () => {
    const eating = [aSlug({ id: 20, x: -12, act: "eat", meal: 1 }), aSlug({ id: 21, x: -14, act: "eat", meal: 4 }), aSlug({ id: 22, x: 2, act: "eat", meal: 2 })];
    const view = viewWith({ slugs: [...many, ...eating], crows: [aCrow({ id: 30, x: -13, act: "peck", target: 5, since: 0.1 })], slugsToCome: 3 });

    const pointed = toPointAt(view, here, { x: -12, z: 0 }, ({ x }) => x > -6);

    expect(pointed.map(({ id }) => id)).toEqual([21, 20, 30]);
    expect(pointed.every(({ thief }) => thief)).toBe(true);
  });

  test("point in red at a mole blinking beside a crop, and plainly at one on its way or one at a wall", () => {
    const moles = [aMole({ id: 40, x: -12, act: "blink", goal: { tile: 5 } }), aMole({ id: 41, x: -12 }), aMole({ id: 42, x: -12, act: "blink", goal: { structure: 3 } })];

    const plain = { enemy: "mole", x: -12, z: 0 };
    expect(toPointAt(viewWith({ moles, slugsToCome: 3 }), here, undefined, () => false)).toEqual([{ id: 40, ...plain, thief: true }, { id: 41, ...plain }, { id: 42, ...plain }]);
  });

  test("come before plain ones to the mounds on the farm, which nobody in view of them needs", () => {
    const moles = [aMole({ id: 41, x: -11 }), aMole({ id: 42, x: -40 })];
    const view = viewWith({ slugs: many, moles, harvesters: [{ id: 50, x: -20, z: 0, hp: 35, maxHp: 35, act: "run", since: 0, angle: 0, slowed: 0, loot: null }], slugsToCome: 3 });
    const hidden = () => false;

    // The one still out in the trees has no arrow yet.
    expect(toPointAt(view, here, undefined, hidden).map(({ id, thief }) => [id, thief === true])).toEqual([[50, true], [41, false]]);
    expect(toPointAt(view, here, { x: -11, z: 1 }, hidden).map(({ id }) => id)).toEqual([50]);
    expect(toPointAt(view, here, undefined, () => true)).toEqual([]);
  });

  test("come before the other arrows, and no pest gets two", () => {
    const view = viewWith({ slugs: [aSlug({ id: 1, x: 9 })], crows: [aCrow({ id: 30, x: -9, act: "peck", target: 5 })] });

    expect(toPointAt(view, here, undefined, () => false).map(({ id, thief }) => [id, thief === true])).toEqual([[30, true], [1, false]]);
  });
});

describe("arrows to harvester pests", () => {
  const runner = { id: 50, x: -20, z: 0, hp: 35, maxHp: 35, act: "run", since: 0, angle: 0, slowed: 0, loot: null } as const;
  const eater = aSlug({ id: 20, x: -12, act: "eat", meal: 4 });

  test("stand from the moment one comes until it is gone, before all others and in red, a gold sack with its own picture", () => {
    const view = viewWith({ slugs: [eater], harvesters: [runner, { ...runner, id: 51, loaded: true }], slugsToCome: 3 });

    const pointed = toPointAt(view, { x: 0, z: 0 }, { x: -20, z: 0 }, () => false);

    expect(pointed.map(({ enemy, thief }) => [enemy, thief])).toEqual([["harvester", true], ["loaded", true], ["slug", true]]);
  });

  test("are not needed for one in view", () => {
    expect(toPointAt(viewWith({ harvesters: [runner], slugsToCome: 3 }), { x: 0, z: 0 }, undefined, () => true)).toEqual([]);
  });
});

describe("the arrow to what a pest dropped", () => {
  const drop = { id: 40, kind: "wobbler", crop: "carrot", x: -12, z: 0 } as const;
  const never = () => false;

  test("points at one that lies out of view, for as long as it would still make this player's better", () => {
    const level = (wobbler: number) => viewWith({ phase: "night", finds: [drop], weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler } });

    expect(dropsUnseen(level(0), never)).toEqual([drop]);
    expect(dropsUnseen(level(2), never)).toEqual([drop]);
    expect(dropsUnseen(level(3), never)).toEqual([]);
    expect(dropsUnseen(level(0), () => true)).toEqual([]);
  });

  test("points at a crate for everybody, because anybody may open it", () => {
    const crate = { ...drop, id: 41, kind: "ribbonCrate" } as const;
    const best = viewWith({ phase: "night", finds: [drop, crate], weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler: 3 } });

    expect(dropsUnseen(best, never)).toEqual([crate]);
  });

  test("is not for the finds of the day", () => {
    expect(dropsUnseen(viewWith({ phase: "day", finds: [{ ...drop, kind: "branch" }] }), never)).toEqual([]);
  });
});

describe("the wave line", () => {
  const tonight = (changes: Partial<NightView> = {}): NightView => ({ kind: "pincer", elite: null, waves: 4, next: 0, from: ["west"], ways: ["west"], warning: false, brings: [], ...changes });

  test("names the kind of night and the first way in at dusk", () => {
    expect(waveLine("dusk", tonight())).toMatchObject({ text: "A pincer tonight", from: "From the west", loud: true });
  });

  test("names the elite and the heavier enemies at dusk", () => {
    const line = waveLine("dusk", tonight({ kind: "siege", elite: "ironback", ways: ["west", "north"], brings: ["beetles", "spitters"] }));

    expect(line).toMatchObject({ text: "A siege, and Old Ironback comes tonight", from: "From the west and north: beetles and spitters" });
  });

  test("says at dusk who comes by another way in than those it names", () => {
    expect(waveLine("dusk", tonight({ brings: ["moles", "harvesters"], elsewhere: "harvesters" }))?.from).toBe("From the west: moles. Harvesters from elsewhere");
    expect(waveLine("dusk", tonight({ brings: ["harvesters"], elsewhere: "harvesters" }))?.from).toBe("From the west. Harvesters from elsewhere");
    expect(waveLine("dusk", tonight({ elsewhere: "something" }))?.from).toBe("From the west. Something from elsewhere");
  });

  test("names every way in of the night at dusk", () => {
    expect(waveLine("dusk", tonight({ ways: ["west", "gate"] }))?.from).toBe("From the west and east gate");
  });

  test("speaks up with the way in when a wave is about to come", () => {
    expect(waveLine("night", tonight({ next: 1, from: ["east", "north"], warning: true }))).toMatchObject({ text: "Wave 2 of 4", from: "From the east and north", loud: true });
  });

  test("is quiet in between", () => {
    expect(waveLine("night", tonight({ next: 2 }))).toEqual({ text: "Wave 2 of 4", from: null, angle: null, loud: false });
  });

  test("points the way in, west to the left of the screen", () => {
    expect(waveLine("dusk", tonight())?.angle).toBe(180);
  });

  test("says nothing by day", () => {
    expect(waveLine("day", tonight())).toBeNull();
  });
});

test("every way in on every piece of land is named in plain words, with an arrow roughly toward its side", () => {
  const toward = { east: 0, south: 90, west: 180, north: -90 } as const;
  for (const { id, side } of ALL_ENTRANCES) {
    const tonight: NightView = { kind: "swarm", elite: null, waves: 2, next: 0, from: [id], ways: [id], warning: true, brings: [] };

    const line = waveLine("night", tonight);

    expect(line?.from, id).toMatch(/^From the [a-z' ]+$/);
    expect(Math.abs((line?.angle ?? Infinity) - toward[side]), id).toBeLessThanOrEqual(45);
  }
});
