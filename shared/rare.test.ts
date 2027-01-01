import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { pestsOf } from "./nights";
import { endNight, stepClock } from "./phases";
import { nextRandom } from "./random";
import { chanceEach, rollDrops, takeDrops } from "./rare";
import { stepWorld } from "./simulation";
import { EMPTY_TREE } from "./skills";
import type { Farm, Find, GameEvent, Night, Player, World } from "./state";
import { aCrow, aSlug, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { DUSK_SECONDS, LAST_FALL_SECONDS, RARE_DROP, TICK_HZ } from "./tuning";

const TICK = 1 / TICK_HZ;
const AWAY = { x: 11, z: 11 } as const;
/** A night of `pests`, some of them in a squad and one an elite, all already here. */
const nightOf = (pests: number, kind: Night["kind"] = "pincer"): Night => ({
  kind,
  waves: [
    { from: ["west"], slugs: Array.from({ length: pests - 3 }, () => "greedy" as const), crows: 1, after: 0 },
    { from: ["west"], slugs: [], crows: 0, after: 0, elite: "queen", squads: [{ kind: "ram", from: "west", slugs: [], beetles: 1, spitters: 0, crows: 0, late: 0 }] },
  ],
  next: 2,
  countdown: 0,
});
const killed = (id: number, at = { x: 1, z: 2 }): GameEvent => ({ type: "killed", enemy: "slug", id, slot: null, damage: 1, angle: 0, poise: 0, weak: false, armored: false, ...at });
const wobblers = ({ farm }: World): readonly Find[] => farm.finds.filter(({ kind }) => kind === "wobbler");
const inNight = (farm: Partial<Farm> = {}, one: Partial<Player> = AWAY, two: Partial<Player> = AWAY): World => testWorld({ farm: { ...QUIET_NIGHT, tonight: nightOf(6), ...farm }, one, two });
const owns = (level: number): Farm["weapons"] => ({ crossbow: 0, mortar: 0, blunderbuss: 0, wobbler: level });
const drop: Find = { id: 40, kind: "wobbler", crop: "carrot", x: 0, z: -4 };

describe("the chance", () => {
  // Ten thousand nights are a coin's throw from either edge by luck alone; with four times as many only a wrong chance leaves the band.
  test.each([[3, "pincer"], [12, "pincer"], [38, "pincer"], [40, "swarm"]] as const)("forty thousand nights of %i pests, all killed, drop one on 4.5%% to 5.5%% of them", (pests, kind) => {
    const NIGHTS = 40_000;
    const start = inNight({ tonight: nightOf(pests, kind) });
    const events = Array.from({ length: pests }, (_, index) => killed(100 + index));
    let random = 20261226;
    let nights = 0;
    for (let each = 0; each < NIGHTS; each += 1) {
      random = nextRandom(random)[1];
      if (wobblers(rollDrops({ ...start, farm: { ...start.farm, random }, events }, 0)).length > 0) nights += 1;
    }

    expect(nights / NIGHTS).toBeGreaterThanOrEqual(0.045);
    expect(nights / NIGHTS).toBeLessThanOrEqual(0.055);
  });

  test("a night's pests are everyone in its plan: loose ones, squads and the elite, before and after they have come", () => {
    const night = nightOf(12);
    const before: Night = { ...night, next: 0 };

    expect([pestsOf(night), pestsOf(before)]).toEqual([12, 12]);
  });

  test("nightfall counts the same number as the pests to come", () => {
    const dusk = testWorld({ farm: { phase: "dusk", secondsLeft: TICK / 2, tonight: { ...nightOf(9), next: 0 } } });

    const { farm } = stepClock(dusk, TICK);

    expect(farm.phase).toBe("night");
    expect(farm.slugsToCome + farm.crowsToCome).toBe(9);
    expect(farm.tonight && pestsOf(farm.tonight)).toBe(9);
    expect(DUSK_SECONDS).toBeGreaterThan(0);
  });

  test("nobody to come is no chance, and one pest alone has all of it", () => {
    expect(chanceEach(0.05, 0)).toBe(0);
    expect(chanceEach(0.05, 1)).toBeCloseTo(0.05);
  });
});

/** A farm whose random number makes the pest `id` drop one, or not. */
function luckFor(id: number, wanted: boolean, tonight = nightOf(6)): number {
  for (let random = 1; random < 100_000; random += 1) {
    const world = { ...inNight({ tonight, random }), events: [killed(id)] };
    if (wobblers(rollDrops(world, 0)).length > 0 === wanted) return random;
  }
  throw new Error("no such luck");
}

describe("a pest that dies", () => {
  test("may leave it where it died, and says where", () => {
    const world = { ...inNight({ random: luckFor(7, true) }), events: [killed(7, { x: 3, z: 5 })] };

    const after = rollDrops(world, 0);

    expect(wobblers(after)).toEqual([{ id: world.farm.nextId, kind: "wobbler", crop: "carrot", x: 3, z: 5 }]);
    expect(after.farm.nextId).toBe(world.farm.nextId + 1);
    expect(after.events.at(-1)).toEqual({ type: "rareDropped", drop: "wobbler", x: 3, z: 5 });
  });

  test("moves no other roll of the night: the farm's random number is only read", () => {
    const random = luckFor(7, true);

    expect(rollDrops({ ...inNight({ random }), events: [killed(7)] }, 0).farm.random).toBe(random);
  });

  test("is rolled for once, whatever was said before", () => {
    const world = { ...inNight({ random: luckFor(7, true) }), events: [killed(7)] };

    expect(rollDrops(world, 1)).toBe(world);
  });

  test("leaves nothing by day", () => {
    const world = { ...inNight({ random: luckFor(7, true), phase: "day" }), events: [killed(7)] };

    expect(rollDrops(world, 0)).toBe(world);
  });

  test("leaves nothing once both players own it at its last level, and still does while one can better theirs", () => {
    const random = luckFor(7, true);
    const both = (first: number, second: number): World => {
      const { farm, ...rest } = inNight({ random, weapons: owns(first) });
      return { ...rest, farm: { ...farm, second: { ...farm.second, weapons: owns(second) } }, events: [killed(7)] };
    };

    expect(wobblers(rollDrops(both(3, 3), 0))).toEqual([]);
    expect(wobblers(rollDrops(both(3, 2), 0))).toHaveLength(1);
  });

  test.each<[string, Partial<Farm>, Partial<Player>]>([
    ["a player's shot", { slugs: [aSlug({ id: 7, x: 1, z: -2.5, hp: 1 })] }, { x: 0, z: -2.5, angle: 0, tool: "shooter", firing: true }],
    ["a turret", { slugs: [aSlug({ id: 7, x: 0, z: 0, hp: 1 })], structures: [{ id: 3, kind: "turret", square: 19 * 46 + 24, hp: 0, cooldown: 0 }] }, AWAY],
    ["a wound that bleeds", { slugs: [aSlug({ id: 7, x: 0, z: 0, hp: 1, bleeding: { by: 0, until: 0 } })] }, AWAY],
  ])("rolls whatever killed it: %s", (_by, farm, one) => {
    const start = inNight({ random: luckFor(7, true), ...farm }, one);

    const after = run(start, 1.5);

    expect(after.events.some((event) => event.type === "killed" && event.id === 7)).toBe(true);
    expect(after.events.filter(({ type }) => type === "rareDropped")).toHaveLength(1);
  });

  test("rolls when the boot kills it, before the next tick", () => {
    const start = inNight({ random: luckFor(7, true), slugs: [aSlug({ id: 7, x: 1, z: 0, staggered: 1 })] }, { x: 0, z: 0 });

    const after = applyAction(start, 0, { type: "interact", down: true, tile: null, dish: null });

    expect(after.events.map(({ type }) => type)).toContain("rareDropped");
    expect(stepWorld(after, TICK).events.filter(({ type }) => type === "rareDropped")).toHaveLength(1);
  });

  test("rolls once when Sweep kicks it in the middle of a tick", () => {
    const skills = [{ ...EMPTY_TREE, knacks: ["sweep"] }, EMPTY_TREE] as const;
    const start = inNight({ random: luckFor(7, true), skills, slugs: [aSlug({ id: 7, x: 1, z: 0, staggered: 1 })] }, { x: 0, z: 0, roll: 1, input: { x: 1, z: 0 } });

    const after = stepWorld(start, TICK);

    expect(after.events.map(({ type }) => type)).toContain("finish");
    expect(after.events.filter(({ type }) => type === "rareDropped")).toHaveLength(1);
  });

  test("a crow the Queen called rolls at the same chance as everyone else", () => {
    const start = inNight({ random: luckFor(90, true), crows: [aCrow({ id: 90, x: 1, z: -2.5, height: 1, act: "carry", hp: 1 })] }, { x: 0, z: -2.5, angle: 0, tool: "shooter", firing: true });

    expect(run(start, 0.5).events.some(({ type }) => type === "rareDropped")).toBe(true);
  });
});

describe("what lies there", () => {
  test("is had by whoever walks over it, for that player alone", () => {
    const start = inNight({ finds: [drop] }, AWAY, { x: 0, z: -4 });

    const after = takeDrops(start);

    expect(after.farm.finds).toEqual([]);
    expect(after.farm.second.weapons.wobbler).toBe(1);
    expect(after.farm.weapons.wobbler ?? 0).toBe(0);
    expect(after.events).toEqual([{ type: "rareFound", slot: 1, drop: "wobbler", level: 1, left: false, x: 0, z: -4 }]);
  });

  test("is had by walking, as the night goes on", () => {
    const start = inNight({ finds: [drop], slugs: [aSlug({ x: -11, z: 11 })] }, { x: 2, z: -4 });

    const after = run(applyAction(start, 0, { type: "move", seq: 1, x: -1, z: 0 }), 0.5);

    expect(after.farm.weapons.wobbler).toBe(1);
    expect(after.farm.finds).toEqual([]);
  });

  test("raises the finder's own by a level", () => {
    const after = takeDrops(inNight({ finds: [drop], weapons: owns(1) }, { x: 0, z: -4 }));

    expect(after.farm.weapons.wobbler).toBe(2);
    expect(after.events.at(-1)).toMatchObject({ type: "rareFound", slot: 0, level: 2 });
  });

  test("stays for the partner when whoever stands on it has the best there is, or is down", () => {
    const best = inNight({ finds: [drop], weapons: owns(3) }, { x: 0, z: -4 });
    const { farm } = best;
    const world = { ...best, farm: { ...farm, second: { ...farm.second, weapons: owns(0) } } };
    const fallen = inNight({ finds: [drop] }, { x: 0, z: -4, hp: 0 });

    expect(takeDrops(world)).toBe(world);
    expect(takeDrops(fallen)).toBe(fallen);
  });

  test("is not a find to press E for", () => {
    const start = inNight({ finds: [drop] }, { x: 0, z: -4 });

    expect(applyAction(start, 0, { type: "interact", down: true, tile: null, dish: null })).toBe(start);
  });

  test("goes to the player nearest to it at dawn, if nobody walked over it", () => {
    const dawn = endNight(inNight({ finds: [drop] }, AWAY, { x: 3, z: -4 }), 0);

    expect(dawn.farm.phase).toBe("morning");
    expect(dawn.farm.second.weapons.wobbler).toBe(1);
    expect(dawn.farm.finds.every(({ kind }) => kind !== "wobbler")).toBe(true);
    expect(dawn.events).toEqual([{ type: "rareFound", slot: 1, drop: "wobbler", level: 1, left: true, x: 0, z: -4 }]);
  });

  test("goes at dawn to the one who can still better theirs, however far", () => {
    const start = inNight({ finds: [drop], weapons: owns(3) }, { x: 1, z: -4 });
    const { farm } = start;

    const dawn = endNight({ ...start, farm: { ...farm, second: { ...farm.second, weapons: owns(2) } } }, 0);

    expect([dawn.farm.weapons.wobbler, dawn.farm.second.weapons.wobbler]).toEqual([3, 3]);
  });

  test("goes to someone even when both went down", () => {
    const fallen = inNight({ finds: [drop], slugs: [aSlug({ x: 11, z: 9 })] }, { x: 1, z: -4, hp: 0 }, { ...AWAY, hp: 0 });

    const dawn = run(fallen, LAST_FALL_SECONDS + 0.1);

    expect(dawn.farm.phase).toBe("morning");
    expect(dawn.farm.weapons.wobbler).toBe(1);
    expect(playerIn(dawn, 0).hp).toBeGreaterThan(0);
  });

  test("is not lost when both have gone before the morning comes: a seat that can use it has it", () => {
    const { farm, ...rest } = inNight({ finds: [drop], weapons: owns(3) });

    const dawn = endNight({ ...rest, farm: { ...farm, second: { ...farm.second, weapons: owns(0) } }, players: [] }, 0);

    expect([dawn.farm.weapons.wobbler, dawn.farm.second.weapons.wobbler]).toEqual([3, 1]);
  });
});

test("the chance and the reach are numbers of the game", () => {
  expect(RARE_DROP).toEqual({ perNight: 0.05, reach: 0.9 });
});
