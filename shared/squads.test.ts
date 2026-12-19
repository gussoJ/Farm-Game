import { describe, expect, test } from "vitest";
import { planNight, waysOf } from "./nights";
import { EMPTY_TILE, type Farm, type Night, type Tile, type Wave } from "./state";
import { stepWorld } from "./simulation";
import { bareFarm, testWorld } from "./testWorld";
import { MOST_BEETLES, MOST_SPITTERS, TICK_HZ } from "./tuning";
import { ENTRANCES } from "./world";

const growing: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 1, watered: false };
const farmOn = (day: number, random: number, crops = 24): Farm => ({ ...bareFarm(), day, random, tiles: bareFarm().tiles.map((tile, index) => (index < crops ? growing : tile)) });
const nights = (day: number): readonly Night[] => Array.from({ length: 40 }, (_, seed) => planNight(farmOn(day, seed * 7919 + 1))[0]);
const squadsOf = (wave: Wave) => wave.squads ?? [];
const opposite = (a: string | undefined, b: string | undefined) => {
  const [one, two] = [ENTRANCES.find(({ id }) => id === a), ENTRANCES.find(({ id }) => id === b)];
  return one && two ? one.x * two.x + one.z * two.z < 0 : false;
};

describe("a night's ways in", () => {
  test("are at most two, and a swarm has one, a pincer and a hunt two facing each other", () => {
    for (let day = 1; day <= 20; day += 1) {
      for (const night of nights(day)) {
        const ways = waysOf(night);
        expect(ways.length).toBeLessThanOrEqual(2);
        if (night.kind === "swarm") expect(ways).toHaveLength(1);
        if (night.kind === "pincer" || night.kind === "hunt") expect(opposite(ways[0], ways[1])).toBe(true);
      }
    }
  });
});

describe("the enemies of a night", () => {
  test("on a raid are at least half crows", () => {
    for (const night of [...nights(3), ...nights(9)].filter(({ kind }) => kind === "raid")) {
      const crows = night.waves.reduce((sum, wave) => sum + wave.crows + squadsOf(wave).reduce((all, squad) => all + squad.crows, 0), 0);
      const slugs = night.waves.reduce((sum, wave) => sum + wave.slugs.length + squadsOf(wave).reduce((all, squad) => all + squad.slugs.length, 0), 0);
      expect(crows).toBeGreaterThanOrEqual(slugs);
    }
  });

  test("come in squads from day four, none in the first wave, and two or three in the last later on", () => {
    expect(nights(3).every((night) => night.waves.every((wave) => squadsOf(wave).length === 0))).toBe(true);
    for (const night of nights(9)) {
      expect(squadsOf(night.waves[0] ?? { from: [], slugs: [], crows: 0, after: 0 })).toHaveLength(0);
      expect(new Set(squadsOf(night.waves[3] ?? { from: [], slugs: [], crows: 0, after: 0 }).map((squad) => squad.kind)).size).toBeGreaterThanOrEqual(2);
    }
  });

  test("come as a lesson at first, one member more on day six and full from day seven", () => {
    const squads = (day: number, kinds: readonly string[]) => nights(day).flatMap((night) => night.waves.flatMap(squadsOf)).filter((squad) => kinds.includes(squad.kind));
    const spitting = squads(4, ["crossfire", "screen"]);
    const ramming = squads(5, ["ram", "bait"]);

    expect(spitting.length).toBeGreaterThan(0);
    expect(spitting.every((squad) => squad.spitters <= 1 && squad.slugs.length <= 3)).toBe(true);
    expect(ramming.length).toBeGreaterThan(0);
    expect(ramming.every((squad) => squad.beetles <= 1 && squad.slugs.length <= 2)).toBe(true);
    expect(squads(6, ["crossfire", "screen"]).every((squad) => squad.spitters <= 1)).toBe(true);
    expect(squads(6, ["crossfire", "screen"]).some((squad) => squad.slugs.length === 4)).toBe(true);
    expect(squads(7, ["crossfire", "screen"]).some((squad) => squad.spitters === 2)).toBe(true);
  });

  test("on a swarm have a spitter behind them, and on a hunt a thief while the hunters keep you busy", () => {
    const at = (kind: string) => [...nights(6), ...nights(7)].filter((night) => night.kind === kind);
    for (const night of at("swarm")) expect(night.waves.slice(1).every((wave) => squadsOf(wave).some((squad) => squad.spitters > 0))).toBe(true);
    for (const night of at("hunt")) expect(night.waves.slice(1).every((wave) => squadsOf(wave).some((squad) => squad.crows > 0))).toBe(true);
  });

  test("from day three need a player in two places or two ways in every wave after the first", () => {
    for (let day = 3; day <= 14; day += 1) {
      for (const night of nights(day)) {
        for (const wave of night.waves.slice(1)) {
          const crows = wave.crows + squadsOf(wave).reduce((sum, squad) => sum + squad.crows, 0);
          const heavies = squadsOf(wave).some((squad) => squad.spitters + squad.beetles > 0);
          expect(wave.from.length >= 2 || crows > 0 || heavies).toBe(true);
        }
      }
    }
  });

  test("never bring more beetles or spitters in a wave than may be on the farm at once", () => {
    for (const night of [...nights(8), ...nights(15)]) {
      for (const wave of night.waves) {
        expect(squadsOf(wave).reduce((sum, squad) => sum + squad.beetles, 0)).toBeLessThanOrEqual(MOST_BEETLES);
        expect(squadsOf(wave).reduce((sum, squad) => sum + squad.spitters, 0)).toBeLessThanOrEqual(MOST_SPITTERS);
      }
    }
  });
});

describe("every fifth night", () => {
  test("ends with an elite in its last wave: Old Ironback on day five, the Magpie Queen on day ten", () => {
    const [five] = planNight(farmOn(5, 3));
    const [ten] = planNight(farmOn(10, 3));
    const [six] = planNight(farmOn(6, 3));

    expect([five.elite, five.waves[3]?.elite]).toEqual(["ironback", "ironback"]);
    expect([ten.elite, ten.waves[3]?.elite]).toEqual(["queen", "queen"]);
    expect(six.elite).toBeUndefined();
  });
});

describe("a squad night played out", () => {
  test("as a swarm brings its spitters and Old Ironback onto the farm, and still ends by morning", () => {
    const tiles = bareFarm().tiles.map((tile, index) => (index < 24 ? growing : tile));
    const random = Array.from({ length: 50 }, (_, seed) => seed + 1).find((seed) => planNight(farmOn(5, seed))[0].kind === "swarm") ?? 1;
    let world = testWorld({ farm: { phase: "dusk", secondsLeft: 0.01, day: 5, tiles, random }, one: { x: 11, z: -11, safe: 1e6 }, two: { x: -11, z: 11, safe: 1e6 } });
    const seen = { beetles: 0, spitters: 0, ironback: false };
    for (let tick = 0; tick < 200 * TICK_HZ && world.farm.phase !== "morning"; tick += 1) {
      world = stepWorld({ ...world, events: [] }, 1 / TICK_HZ);
      seen.beetles = Math.max(seen.beetles, world.farm.beetles.length);
      seen.spitters = Math.max(seen.spitters, world.farm.spitters.length);
      seen.ironback ||= world.farm.beetles.some((beetle) => beetle.elite);
    }

    expect(seen.beetles).toBeGreaterThan(0);
    expect(seen.spitters).toBeGreaterThan(0);
    expect(seen.ironback).toBe(true);
    expect(world.farm.phase).toBe("morning");
  });
});

describe("the enemies still to come", () => {
  test("never count below none, whatever the caps keep away", () => {
    for (const day of [6, 9, 12]) {
      const tiles = bareFarm().tiles.map((tile, index) => (index < 30 ? growing : tile));
      let world = testWorld({ farm: { phase: "dusk", secondsLeft: 0.01, day, tiles, random: day }, one: { x: 11, z: -11, safe: 1e6 }, two: { x: -11, z: 11, safe: 1e6 } });
      for (let tick = 0; tick < 150 * TICK_HZ && world.farm.phase !== "morning"; tick += 1) {
        world = stepWorld({ ...world, events: [] }, 1 / TICK_HZ);
        expect(world.farm.slugsToCome).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
