import { describe, expect, test } from "vitest";
import { tileCenter } from "./field";
import { dawnAfterFall } from "./lastFall";
import { stepWorld } from "./simulation";
import { EMPTY_TILE, type Farm, newPlayer, type World } from "./state";
import { aBeetle, aCrow, aSlug, aSpitter, aStructure, bareFarm, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BOTH_DOWN_CROPS_LOST, CROW, LAST_FALL_SECONDS, NIGHT_SECONDS, SLUG, TICK_HZ } from "./tuning";

const PLANTED = 12;
const carrot = { ...EMPTY_TILE, crop: "carrot", grown: 0, watered: false } as const;
const tiles = bareFarm().tiles.map((tile, index) => (index < PLANTED ? carrot : tile));
const crops = ({ farm }: World) => farm.tiles.filter(({ crop }) => crop).length;
const TICK = 1 / TICK_HZ;

/** A night on which the partner lies far off and a slug's lunge is about to reach the last one standing. */
function lastStand(farm: Partial<Farm> = {}): World {
  const { slugs = [], ...rest } = farm;
  const lunging = aSlug({ id: 50, x: -8, z: -11, act: "lunge", angle: 0 });
  return testWorld({ farm: { ...QUIET_NIGHT, tiles, ...rest, slugs: [lunging, ...slugs] }, one: { x: -7, z: -11, hp: 1 }, two: { x: 11, z: -11, hp: 0 } });
}

/** The night up to and with the tick of the last fall. */
function fallen(farm: Partial<Farm> = {}): World {
  let now = lastStand(farm);
  for (let tick = 0; tick < TICK_HZ && now.players.some(({ hp }) => hp > 0); tick += 1) now = stepWorld({ ...now, events: [] }, TICK);
  if (now.players.some(({ hp }) => hp > 0)) throw new Error("nobody got them");
  return now;
}

describe("when the last player falls", () => {
  test("the night waits so they can read what got them, and then it is morning", () => {
    const down = fallen();

    expect(down.events).toContainEqual({ type: "downed", slot: 0 });
    expect(run(down, LAST_FALL_SECONDS - 0.1).farm.phase).toBe("night");
    expect(run(down, LAST_FALL_SECONDS + 0.1).farm).toMatchObject({ phase: "morning", day: 2 });
  });

  test("the morning costs what it always did, and nothing is lost before it", () => {
    const down = fallen();
    const waiting = run(down, LAST_FALL_SECONDS - 0.1);
    const after = run(down, LAST_FALL_SECONDS + 0.1);

    expect(crops(waiting)).toBe(PLANTED);
    expect(crops(after)).toBe(PLANTED - BOTH_DOWN_CROPS_LOST);
    expect(after.farm.report).toEqual({ ...down.farm.report, trampled: BOTH_DOWN_CROPS_LOST });
    expect(after.players.every(({ hp }) => hp > 0)).toBe(true);
  });

  test("every pest stands down: no crop is eaten or carried off, no wall is hurt and nobody new comes", () => {
    const wall = aStructure({ square: 0 });
    const down = fallen({
      slugs: [aSlug({ id: 51, ...tileCenter(0), act: "eat", meal: SLUG.eatSeconds - 0.2, since: 4 })],
      crows: [
        aCrow({ id: 60, ...tileCenter(3), act: "peck", target: 3, height: 0, since: CROW.peckSeconds - 0.2 }),
        aCrow({ id: 61, x: 16, z: 0, act: "carry", loot: "carrot", height: 1, full: true }),
        aCrow({ id: 62, x: 0, z: 0, hp: 1, queen: true, act: "dive", target: 5, marks: [5, 6] }),
      ],
      beetles: [aBeetle({ x: -4, z: -8, act: "charge" })],
      spitters: [aSpitter({ x: 5, z: -8, act: "swell" })],
      structures: [wall],
    });

    const waiting = run(down, LAST_FALL_SECONDS - 0.1);

    expect(crops(waiting)).toBe(PLANTED);
    expect(waiting.farm.report).toEqual(down.farm.report);
    expect(waiting.farm.structures).toEqual([wall]);
    expect(waiting.farm.slugs.map(({ act }) => act)).toEqual(["crawl", "crawl"]);
    expect(waiting.farm.beetles.map(({ act }) => act)).toEqual(["march"]);
    expect(waiting.farm.spitters.map(({ act }) => act)).toEqual(["creep"]);
    expect(waiting.farm.crows.every(({ act }) => act === "leave")).toBe(true);
    expect(waiting.farm.crows.length).toBeLessThanOrEqual(3);
  });

  test("a pest that was stunned stays so, and one on its back stays there", () => {
    const down = fallen({ slugs: [aSlug({ id: 51, x: 5, z: 5, staggered: 1 })], beetles: [aBeetle({ x: 8, z: 8, act: "flipped", since: 0.5 })] });

    expect(down.farm.slugs.find(({ id }) => id === 51)?.staggered).toBeGreaterThan(0.9);
    expect(down.farm.beetles[0]?.act).toBe("flipped");
  });

  test("shots stop with them, so a night's count does not change while it waits", () => {
    const down = fallen({ slugs: [aSlug({ id: 51, x: 0, z: 0, hp: 1 })], structures: [aStructure({ kind: "turret", square: 200, hp: 0 })] });

    const said = Array.from({ length: Math.round(LAST_FALL_SECONDS * TICK_HZ) - 1 }).reduce<{ world: World; events: string[] }>(
      ({ world, events }) => {
        const next = stepWorld({ ...world, events: [] }, TICK);
        return { world: next, events: [...events, ...next.events.map(({ type }) => type)] };
      },
      { world: down, events: [] },
    );

    expect(down.shots).toEqual([]);
    expect(said.events).toEqual([]);
  });

  test("the clock runs on, but a night that was all but over still waits the whole time", () => {
    expect(run(fallen(), 1).farm.secondsLeft).toBeLessThan(NIGHT_SECONDS - 1);
    expect(run(fallen({ secondsLeft: 0.2 }), LAST_FALL_SECONDS - 0.1).farm.phase).toBe("night");
  });

  test("someone leaving does not stop the morning, and neither does someone coming in on their feet", () => {
    const down = fallen();
    const alone = { ...down, players: down.players.slice(0, 1) };
    const joined = { ...down, players: [...down.players.slice(0, 1), newPlayer(1, "Three")] };

    for (const world of [alone, joined]) {
      expect(run(world, LAST_FALL_SECONDS - 0.1).farm.phase).toBe("night");
      expect(crops(run(world, LAST_FALL_SECONDS + 0.1))).toBe(PLANTED - BOTH_DOWN_CROPS_LOST);
    }
  });

  test("what a thief carries then is gone with it, and the morning says so, also when a night just runs out of time", () => {
    const thieves = {
      // One near enough to the trees to be gone before morning, one that is not.
      crows: [aCrow({ id: 61, x: 16, z: 0, act: "carry", loot: "carrot", height: 1, full: true }), aCrow({ id: 62, act: "carry", loot: "tomato", height: 1, full: true })],
      harvesters: [{ id: 63, x: 0, z: 5, hp: 35, maxHp: 35, act: "carry", since: 0, angle: 0, slowed: 0, loot: "pumpkin" }],
    } as const;
    const down = run(fallen(thieves), LAST_FALL_SECONDS + 0.1);
    const late = run(testWorld({ farm: { ...QUIET_NIGHT, tiles, ...thieves, secondsLeft: TICK / 2 } }), TICK);

    expect(down.farm).toMatchObject({ phase: "morning", report: { eaten: 3, trampled: BOTH_DOWN_CROPS_LOST } });
    expect(late.farm).toMatchObject({ phase: "morning", report: { eaten: 3, trampled: 0 } });
  });

  test("the next night starts afresh", () => {
    expect(run(fallen(), LAST_FALL_SECONDS + 0.1).lastFall).toBeUndefined();
  });
});

describe("the farm as it is saved", () => {
  test("is the morning it is about to be, so leaving in that moment saves no crop", () => {
    const down = fallen();

    expect(dawnAfterFall(down)?.farm).toEqual(run(down, LAST_FALL_SECONDS + 0.1).farm);
  });

  test("is as it stands at any other time", () => {
    expect(dawnAfterFall(lastStand())).toBeNull();
  });
});
