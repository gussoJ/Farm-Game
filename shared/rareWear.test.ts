import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { count } from "./counting";
import { RARES } from "./looks";
import { endNight } from "./phases";
import { nextRandom } from "./random";
import { rollDrops, takeDrops } from "./rare";
import { pointsOf } from "./skills";
import { diff, viewOf } from "./snapshot";
import { type Farm, type Find, type GameEvent, type Night, type Player, seatFarm, type World } from "./state";
import { aSlug, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { RARE_WEAR } from "./tuning";

const AWAY = { x: 11, z: 11 } as const;
const nightOf = (pests: number, kind: Night["kind"] = "pincer"): Night => ({
  kind,
  waves: [{ from: ["west"], slugs: Array.from({ length: pests - 1 }, () => "greedy" as const), crows: 1, after: 0 }],
  next: 1,
  countdown: 0,
});
const killed = (id: number, at = { x: 1, z: 2 }): GameEvent => ({ type: "killed", enemy: "slug", id, slot: null, damage: 1, angle: 0, poise: 0, weak: false, armored: false, ...at });
const crates = ({ farm }: World): readonly Find[] => farm.finds.filter(({ kind }) => kind === "ribbonCrate");
const inNight = (farm: Partial<Farm> = {}, one: Partial<Player> = AWAY, two: Partial<Player> = AWAY): World => testWorld({ farm: { ...QUIET_NIGHT, tonight: nightOf(6), ...farm }, one, two });
/** The same farm, on which each seat has found these. */
const having = ({ farm, ...rest }: World, first: Farm["found"], second: Farm["found"]): World => ({ ...rest, farm: { ...farm, found: first, second: { ...farm.second, found: second } } });

/** A farm whose random number makes the pest `id` leave a crate. */
function luckFor(id: number): number {
  for (let random = 1; random < 100_000; random += 1) if (crates(rollDrops({ ...inNight({ random }), events: [killed(id)] }, 0)).length > 0) return random;
  throw new Error("no such luck");
}

describe("the chance of a crate", () => {
  test("is a number of the game", () => {
    expect(RARE_WEAR).toEqual({ perNight: 0.03 });
  });

  // Four times the plan's ten thousand nights, as for the weapon: with so many, only a wrong chance leaves the band.
  test.each([[3, "pincer"], [12, "pincer"], [38, "pincer"], [40, "swarm"]] as const)("forty thousand nights of %i pests, all killed on a farm that has found nothing, bring one on 2.4%% to 3.6%% of them", (pests, kind) => {
    const NIGHTS = 40_000;
    const start = inNight({ tonight: nightOf(pests, kind) });
    const events = Array.from({ length: pests }, (_, index) => killed(100 + index));
    let random = 20261227;
    let nights = 0;
    for (let each = 0; each < NIGHTS; each += 1) {
      random = nextRandom(random)[1];
      if (crates(rollDrops({ ...start, farm: { ...start.farm, random }, events }, 0)).length > 0) nights += 1;
    }

    expect(nights / NIGHTS).toBeGreaterThanOrEqual(0.024);
    expect(nights / NIGHTS).toBeLessThanOrEqual(0.036);
  });

  test("has nothing to do with the weapon's: a night can bring both, and the weapon's roll is as it was", () => {
    const [NIGHTS, events] = [40_000, Array.from({ length: 12 }, (_, index) => killed(100 + index))];
    const [plain, full] = [inNight({ tonight: nightOf(12) }), having(inNight({ tonight: nightOf(12) }), RARES, RARES)];
    let random = 7;
    let both = 0;
    for (let each = 0; each < NIGHTS; each += 1) {
      random = nextRandom(random)[1];
      const { finds } = rollDrops({ ...plain, farm: { ...plain.farm, random }, events }, 0).farm;
      const weapons = finds.filter(({ kind }) => kind === "wobbler").map(({ x, z }) => ({ x, z }));
      expect(rollDrops({ ...full, farm: { ...full.farm, random }, events }, 0).farm.finds.map(({ x, z }) => ({ x, z }))).toEqual(weapons);
      if (weapons.length > 0 && finds.length > weapons.length) both += 1;
    }

    // 5% of 3%, give or take.
    expect(both / NIGHTS).toBeGreaterThan(0.0007);
    expect(both / NIGHTS).toBeLessThan(0.0025);
  });
});

describe("a pest that dies", () => {
  test("may leave a crate where it died, says where, and moves no other roll of the night", () => {
    const random = luckFor(7);
    const world = { ...inNight({ random }), events: [killed(7, { x: 3, z: 5 })] };

    const after = rollDrops(world, 0);

    expect(crates(after)).toEqual([{ id: world.farm.nextId, kind: "ribbonCrate", crop: "carrot", x: 3, z: 5 }]);
    expect(after.events.at(-1)).toEqual({ type: "rareDropped", drop: "ribbonCrate", x: 3, z: 5 });
    expect(after.farm.random).toBe(random);
  });

  test("leaves no second one while a crate lies there, not even in the same tick", () => {
    const random = luckFor(7);
    const first = rollDrops({ ...inNight({ random }), events: [killed(7), killed(7)] }, 0);

    expect(crates(first)).toHaveLength(1);
    expect(crates(rollDrops({ ...first, events: [killed(7)] }, 0))).toHaveLength(1);
  });

  test("leaves none once both seats have found everything, and still does while one has not", () => {
    const start = { ...inNight({ random: luckFor(7) }), events: [killed(7)] };

    expect(crates(rollDrops(having(start, RARES, RARES), 0))).toEqual([]);
    expect(crates(rollDrops(having(start, RARES, RARES.slice(1)), 0))).toHaveLength(1);
  });
});

const lying: Find = { id: 40, kind: "ribbonCrate", crop: "carrot", x: 0, z: -4 };
const found = ({ farm }: World): readonly [Farm["found"], Farm["found"]] => [farm.found, farm.second.found];

describe("a crate", () => {
  test("is opened by walking over it, with no key, and what is in it is that player's alone", () => {
    const start = inNight({ finds: [lying], slugs: [aSlug({ x: -11, z: 11 })] }, AWAY, { x: 2, z: -4 });

    const after = run(applyAction(start, 1, { type: "move", seq: 1, x: -1, z: 0 }), 0.5);

    const [first, second] = found(after);
    expect(crates(after)).toEqual([]);
    expect(first).toEqual([]);
    expect(second).toHaveLength(1);
    expect(RARES).toContain(second?.[0]);
    expect(after.events.filter(({ type }) => type === "rareFound")).toEqual([{ type: "rareFound", slot: 1, drop: "ribbonCrate", thing: second?.[0], left: false, x: 0, z: -4 }]);
    expect(after.farm.second.weapons.wobbler).toBe(0);
  });

  test("is not a find to press E for", () => {
    const start = inNight({ finds: [lying] }, { x: 0, z: -4 });

    expect(applyAction(start, 0, { type: "interact", down: true, tile: null, dish: null })).toBe(start);
  });

  test("holds something its opener does not have yet, so whoever opens every crate finds each thing once", () => {
    const start = inNight({ finds: [lying] }, { x: 0, z: -4 });
    const opened = Array.from({ length: RARES.length }, (_, index) => index).reduce(
      (now, each) => takeDrops({ ...now, farm: { ...now.farm, finds: [{ ...lying, id: 50 + each }] } }),
      start,
    );

    const [first, second] = found(opened);
    expect(first).toHaveLength(RARES.length);
    expect(new Set(first)).toEqual(new Set(RARES));
    expect(second).toEqual([]);
    expect(opened.events.map((event) => event.type === "rareFound" && event.slot)).toEqual(RARES.map(() => 0));
  });

  test("holds each of them as often as any other", () => {
    const counts = new Map<string, number>();
    const [CRATES, start] = [11_000, inNight({}, { x: 0, z: -4 })];
    let random = 3;
    for (let each = 0; each < CRATES; each += 1) {
      random = nextRandom(random)[1];
      const [thing = ""] = found(takeDrops({ ...start, farm: { ...start.farm, random, finds: [{ ...lying, id: 1 + (each % 900) }] } }))[0] ?? [];
      counts.set(thing, (counts.get(thing) ?? 0) + 1);
    }

    expect(counts.size).toBe(RARES.length);
    for (const count of counts.values()) expect(Math.abs(count - CRATES / RARES.length)).toBeLessThan(150);
  });

  test("moves no other roll when it is opened", () => {
    const start = inNight({ finds: [lying], random: 99 }, { x: 0, z: -4 });

    expect(takeDrops(start).farm.random).toBe(99);
  });

  test("is opened for the partner by a player who has everything", () => {
    const start = having(inNight({ finds: [lying] }, { x: 0, z: -4 }), RARES, ["plunger"]);

    const after = takeDrops(start);

    const [first, second] = found(after);
    expect(first).toEqual(RARES);
    expect(second).toHaveLength(2);
    expect(second?.[0]).toBe("plunger");
    expect(second?.[1]).not.toBe("plunger");
    expect(after.events.at(-1)).toMatchObject({ type: "rareFound", slot: 1, thing: second?.[1] });
  });

  test("goes to the player nearest to it at dawn, if nobody opened it", () => {
    const dawn = endNight(inNight({ finds: [lying] }, AWAY, { x: 3, z: -4 }), 0);

    const [first, second] = found(dawn);
    expect([dawn.farm.phase, first, crates(dawn)]).toEqual(["morning", [], []]);
    expect(second).toHaveLength(1);
    expect(dawn.events).toEqual([{ type: "rareFound", slot: 1, drop: "ribbonCrate", thing: second?.[0], left: true, x: 0, z: -4 }]);
  });

  test("and the weapon can lie there together, and each goes where it belongs", () => {
    const after = takeDrops(inNight({ finds: [{ ...lying, id: 41, kind: "wobbler" }, lying] }, { x: 0, z: -4 }));

    expect(after.farm.weapons.wobbler).toBe(1);
    expect(after.farm.found).toHaveLength(1);
    expect(after.farm.finds).toEqual([]);
  });

  test("stays closed to somebody who is down", () => {
    const fallen = inNight({ finds: [lying] }, { x: 0, z: -4, hp: 0 });

    expect(takeDrops(fallen)).toBe(fallen);
  });
});

describe("what was found", () => {
  const start = inNight({ finds: [lying] }, { x: 0, z: -4 });
  const after = takeDrops(start);
  const [thing] = after.farm.found ?? [];

  test("is a first of the farm, once, and pays no skill point", () => {
    const book = count(after.farm.book, after.events, start.farm, after.farm);
    const again = count(book, after.events, start.farm, { ...having(after, [], after.farm.found).farm, day: 9 });

    expect(book.firsts).toEqual({ [`found.${thing}`]: start.farm.day });
    expect(again.firsts).toEqual(book.firsts);
    expect(pointsOf(book)).toBe(pointsOf(start.farm.book));
  });

  test("turns with the seat, so a rule run as the second seat reads its own", () => {
    const { farm } = having(start, ["plunger"], ["pegLeg", "whoopee"]);
    const turned = seatFarm(farm, 1);

    expect([turned.found, turned.second.found]).toEqual([["pegLeg", "whoopee"], ["plunger"]]);
    expect(seatFarm(turned, 1)).toEqual(farm);
  });

  test("reaches both players, in the view one joins with and in the tick it is found, whoever found it", () => {
    for (const [from, to] of [[start, after], [start, takeDrops(inNight({ finds: [lying] }, AWAY, { x: 0, z: -4 }))]] as const) {
      const told = diff(from, to, 5)?.header;

      expect([told?.found, told?.second.found]).toEqual(found(to));
      expect(viewOf(to, 5)).toMatchObject({ found: to.farm.found, second: { found: to.farm.second.found } });
    }
  });
});
