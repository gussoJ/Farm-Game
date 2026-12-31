import { describe, expect, test } from "vitest";
import { eatersOf, planNight, spawnSlugs, split } from "./nights";
import { enemiesTonight, slugSpeed } from "./phases";
import { stepWorld } from "./simulation";
import { EMPTY_TILE, type Farm, type GameEvent, type Night, type Tile, type World, NO_TECH } from "./state";
import { aSlug, bareFarm, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROWS_FROM_DAY, FINAL_BOLD, PINCER_LATE, DAWN_AFTER_LAST, FIRST_WAVE_SECONDS, NIGHT_MOST_PER_CROP, TICK_HZ, WAVE_SHORTEST_SECONDS, WAVE_WARNING_SECONDS, WAVES } from "./tuning";

const away = { x: 11, z: -11 };
const growing: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 1, watered: false };
const planted = (count: number): Farm["tiles"] => bareFarm().tiles.map((tile, index) => (index < count ? growing : tile));
const farmOn = (day: number, crops = 24, changes: Partial<Farm> = {}): Farm => ({ ...bareFarm(), day, tiles: planted(crops), ...changes });
/** Nights without the pests of phase 8, which stand in for some of the slugs counted here; loners.test.ts weighs the nights that have them. */
const ALONE = { mole: false, dig: false, harvester: false, loaded: false, bloated: false };
const enemiesOf = (night: Night) => eatersOf(night);

/** Every tick of the next `seconds`, with players who never go down, so the night runs its course. */
function film(start: World, seconds: number): readonly World[] {
  const frames = [start];
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) {
    const last = frames.at(-1) ?? start;
    frames.push(stepWorld({ ...last, players: last.players.map((each) => ({ ...each, hp: 100 })), events: [] }, 1 / TICK_HZ));
  }
  return frames;
}

describe("a night's plan", () => {
  test("is a small swarm on day one, a pincer on day two and the first raid on day three", () => {
    expect([1, 2, 3].map((day) => planNight(farmOn(day))[0].kind)).toEqual(["swarm", "pincer", "raid"]);
    expect(planNight(farmOn(1))[0].waves.every((wave) => wave.crows === 0)).toBe(true);
  });

  test("as a swarm brings more slugs than other nights, since each falls to two seeds", () => {
    const nights = Array.from({ length: 30 }, (_, seed) => planNight(farmOn(6, 24, { random: seed + 1 }))[0]);
    const slugs = (kind: string) =>
      nights.filter((night) => night.kind === kind).map((night) => night.waves.flatMap((wave) => [...wave.slugs, ...(wave.squads ?? []).flatMap((squad) => squad.slugs)]).length);

    const mean = (list: readonly number[]) => list.reduce((sum, each) => sum + each, 0) / list.length;

    expect(mean(slugs("swarm"))).toBeGreaterThan(mean(slugs("pincer")));
  });

  test("as a swarm sends only slugs that go for the crops, so letting it through costs the harvest", () => {
    const swarms = Array.from({ length: 30 }, (_, seed) => planNight(farmOn(6, 24, { random: seed + 1 }))[0]).filter((night) => night.kind === "swarm");

    expect(swarms.length).toBeGreaterThan(0);
    expect(swarms.flatMap((night) => night.waves.flatMap((wave) => wave.slugs)).every((temper) => temper === "greedy")).toBe(true);
  });

  test("as a pincer sends the second side a few seconds later and after the crops, so a pair must choose which side to meet first", () => {
    const secondOn = (kind: "pincer" | "raid") => spawnSlugs(farmOn(6, 24, { tonight: { kind, waves: [], next: 0, countdown: 0 } }), { from: ["west", "east"], slugs: ["greedy", "greedy"] }).slugs[1];
    const out = (slug: { x: number; z: number } | undefined) => Math.hypot(slug?.x ?? 0, slug?.z ?? 0);

    expect(out(secondOn("pincer")) - out(secondOn("raid"))).toBeGreaterThan(PINCER_LATE * slugSpeed(farmOn(6)) * 0.6);
    expect(spawnSlugs(farmOn(6, 24, { tonight: { kind: "pincer", waves: [], next: 0, countdown: 0 } }), { from: ["west", "east"], slugs: ["bold", "bold"] }).slugs.map((slug) => slug.temper)).toEqual(["bold", "greedy"]);
  });

  /** Nights of `day` on thirty farms whose slugs' tempers are drawn: a swarm and a siege only go for the crops. */
  const drawn = (day: number) => Array.from({ length: 30 }, (_, seed) => planNight(farmOn(day, 34, { random: seed + 1 }), ALONE)[0]).filter((night) => night.kind !== "swarm" && night.kind !== "siege");
  const mean = (list: readonly number[]) => list.reduce((sum, each) => sum + each, 0) / list.length;
  /** Bold slugs in the last wave of a night of `day`, on average. */
  const lastBold = (day: number) =>
    mean(drawn(day).map((night) => {
      const last = night.waves.at(-1);
      return [...(last?.slugs ?? []), ...(last?.squads ?? []).flatMap((squad) => squad.slugs)].filter((temper) => temper === "bold").length;
    }));
  /** The share of bold slugs in the waves before the last, on nights that are not a hunt. */
  const boldShare = (day: number) => {
    const tempers = drawn(day).filter((night) => night.kind !== "hunt").flatMap((night) => night.waves.slice(0, -1).flatMap((wave) => wave.slugs));
    return tempers.filter((temper) => temper === "bold").length / tempers.length;
  };

  test("sends two more slugs at the players in its last wave each round from round five, so later nights hurt more without lasting longer", () => {
    expect(FINAL_BOLD.perDay).toBe(2);
    expect(lastBold(7)).toBeGreaterThan(lastBold(4) + FINAL_BOLD.perDay);
  });

  test("sends a larger share of all its slugs at the players each round from round five", () => {
    expect(boldShare(4)).toBeGreaterThan(0.4);
    expect(boldShare(4)).toBeLessThan(0.7);
    expect(boldShare(10)).toBeGreaterThan(boldShare(4) + 0.05);
    expect(boldShare(17)).toBeGreaterThan(boldShare(10) + 0.03);
  });

  test("stops sending more at the players at round 17, where a night stops growing", () => {
    expect(boldShare(24)).toBeCloseTo(boldShare(17), 2);
    expect(lastBold(24)).toBeCloseTo(lastBold(17), 1);
  });

  test("is never the same kind twice in a row after that", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      let farm = farmOn(3, 24, { random: seed });
      for (let day = 4; day <= 20; day += 1) {
        const [tonight, random] = planNight({ ...farm, day });
        expect(tonight.kind).not.toBe(farm.tonight?.kind);
        farm = { ...farm, tonight, random };
      }
    }
  });

  test("has four waves: one way in first, more later, and everyone in the last", () => {
    for (let day = 1; day <= 12; day += 1) {
      const [{ waves }] = planNight(farmOn(day, 24, { random: day * 77 }));
      expect(waves).toHaveLength(WAVES.length);
      expect(waves[0]?.from).toHaveLength(1);
      expect(waves[0]?.after).toBe(0);
      expect((waves[3]?.from.length ?? 0)).toBeGreaterThanOrEqual(waves[0]?.from.length ?? 0);
    }
  });

  test("never brings more than two enemies for three crops, however late, so a bad night cannot ruin the farm", () => {
    const turrets = { ...NO_TECH, turret: 2 };
    for (let day = 1; day <= 40; day += 1) {
      for (const crops of [3, 6, 12, 24]) {
        const [tonight] = planNight(farmOn(day, crops, { tech: turrets, random: day }));
        expect(enemiesOf(tonight)).toBeLessThanOrEqual(Math.max(2, crops * NIGHT_MOST_PER_CROP));
        const usual = enemiesTonight({ day, tech: turrets, second: bareFarm().second }, crops);
        const [plain] = planNight(farmOn(day, crops, { tech: turrets, random: day }), ALONE);
        if (day > 1 && tonight.kind !== "swarm" && tonight.kind !== "hunt" && tonight.kind !== "pincer") expect(enemiesOf(plain)).toBe(usual.slugs + usual.crows);
        if (tonight.kind === "hunt" || tonight.kind === "pincer") expect(enemiesOf(tonight)).toBeLessThanOrEqual(usual.slugs + usual.crows);
      }
    }
  });

  test("grows with the days", () => {
    expect(enemiesOf(planNight(farmOn(9))[0])).toBeGreaterThan(enemiesOf(planNight(farmOn(1))[0]));
  });

  test("on day one teaches the lunge: single bold slugs, then three at once", () => {
    const [{ waves }] = planNight(farmOn(1, 12));

    expect(waves.map((wave) => wave.slugs)).toEqual([["bold"], ["bold"], ["bold"], ["bold", "bold", "bold"]]);
    expect(waves.map((wave) => wave.slugs.length).reduce((a, b) => a + b, 0)).toBe(6);
    expect(enemiesOf(planNight(farmOn(1, 3))[0])).toBeLessThanOrEqual(2);
  });

  test("brings no shy slugs before day three, and crows only from day three", () => {
    const tempers = (day: number) => planNight(farmOn(day))[0].waves.flatMap((wave) => wave.slugs);
    expect(tempers(2)).not.toContain("shy");
    for (let day = 1; day < CROWS_FROM_DAY; day += 1) expect(planNight(farmOn(day))[0].waves.every((wave) => wave.crows === 0)).toBe(true);
  });

  test("is the same for the same farm, so both players and a reload agree", () => {
    expect(planNight(farmOn(7))).toEqual(planNight(farmOn(7)));
  });

  test("splits enemies over the waves without losing any", () => {
    for (let count = 0; count < 30; count += 1) expect(split(count, [0.15, 0.25, 0.3, 0.3]).reduce((a, b) => a + b, 0)).toBe(count);
  });
});

describe("a night", () => {
  test("is planned and announced as dusk falls", () => {
    const evening = run(testWorld({ farm: { tiles: planted(12), secondsLeft: 0.01 }, one: away, two: away }), 0.05);

    expect(evening.farm.phase).toBe("dusk");
    expect(evening.farm.tonight).toMatchObject({ kind: "swarm", next: 0 });
    expect(evening.events).toContainEqual({ type: "nightKind", kind: "swarm", from: evening.farm.tonight?.waves[0]?.from });
  });

  test("sends its waves in order, each warned a few seconds before", () => {
    const dusk = testWorld({ farm: { phase: "dusk", secondsLeft: 0.01, day: 6, tiles: planted(24) }, one: away, two: away });
    const frames = film(run(dusk, 0.05), 175);
    const events = frames.flatMap((frame) => frame.events);
    const came = events.filter((event): event is Extract<GameEvent, { type: "waveCame" }> => event.type === "waveCame").map((event) => event.wave);
    const warned = events.filter((event) => event.type === "waveComing").length;

    expect(came).toEqual([0, 1, 2, 3]);
    expect(warned).toBe(4);
  });

  test("after a wave is nearly beaten, pauses about six seconds, announced as the pause begins", () => {
    const [tonight] = planNight(farmOn(6));
    const cleared = testWorld({ farm: { ...QUIET_NIGHT, tonight: { ...tonight, next: 1, countdown: 15 }, tiles: planted(24), slugsToCome: 9 }, one: away, two: away });

    const frames = film(cleared, WAVE_WARNING_SECONDS + 0.2);

    expect(WAVE_WARNING_SECONDS).toBeGreaterThanOrEqual(5);
    expect(frames[1]?.events).toContainEqual(expect.objectContaining({ type: "waveComing", wave: 1 }));
    expect(frames.findIndex((frame) => frame.farm.tonight?.next === 2) / TICK_HZ).toBeCloseTo(WAVE_WARNING_SECONDS, 0);
  });

  test("gives a wave that just came a fair fight before the pause, however small it is", () => {
    const [tonight] = planNight(farmOn(6));
    const after = tonight.waves[1]?.after ?? 0;
    const justCame = testWorld({ farm: { ...QUIET_NIGHT, tonight: { ...tonight, next: 1, countdown: after }, tiles: planted(24), slugs: [aSlug({ x: 11, z: 11 })] }, one: away, two: away });

    const frames = film(justCame, WAVE_SHORTEST_SECONDS - 1);

    expect(frames.flatMap((frame) => frame.events).filter((event) => event.type === "waveComing")).toEqual([]);
  });

  test("sends the next wave early once at most one enemy is left, after the warning", () => {
    const [tonight] = planNight(farmOn(6));
    const waiting = { ...tonight, next: 1, countdown: 15 };
    const quiet = testWorld({ farm: { ...QUIET_NIGHT, tonight: waiting, tiles: planted(24), slugs: [aSlug({ x: 11, z: 11 })], slugsToCome: 9 }, one: away, two: away });

    expect(run(quiet, WAVE_WARNING_SECONDS - 0.2).farm.tonight?.next).toBe(1);
    expect(run(quiet, WAVE_WARNING_SECONDS + 0.2).farm.tonight?.next).toBe(2);
    const busy = { ...quiet, farm: { ...quiet.farm, slugs: [aSlug({ x: 11, z: 11 }), aSlug({ id: 5, x: -11, z: 11 })] } };
    expect(run(busy, WAVE_WARNING_SECONDS + 0.2).farm.tonight?.next).toBe(1);
  });

  test("ends five seconds after the last enemy of the last wave is gone", () => {
    const [tonight] = planNight(farmOn(6));
    const over = testWorld({ farm: { ...QUIET_NIGHT, secondsLeft: 100, tonight: { ...tonight, next: 4 } }, one: away, two: away });

    expect(run(over, DAWN_AFTER_LAST - 0.2).farm.phase).toBe("night");
    expect(run(over, DAWN_AFTER_LAST + 0.2).farm.phase).toBe("morning");
    expect(FIRST_WAVE_SECONDS).toBeGreaterThan(WAVE_WARNING_SECONDS);
  });

  // Players who stay up but never fight: going down has its own price, on top of this.
  test.each([1, 4, 10, 30])("on day %i, undefended, still leaves a third of a struggling farm's crops", (day) => {
    for (const crops of [4, 6, 12, 24]) {
      const dusk = testWorld({ farm: { phase: "dusk", secondsLeft: 0.01, day, tiles: planted(crops) }, one: { ...away, safe: 1e6 }, two: { x: -11, z: 11, safe: 1e6 } });
      const { farm } = run(dusk, 200);
      expect(farm.phase).toBe("morning");
      expect(farm.tiles.filter((tile) => tile.crop).length).toBeGreaterThanOrEqual(Math.floor(crops / 3));
    }
  });
});
