import { describe, expect, test } from "vitest";
import { NEW_BOOK } from "./book";
import { count } from "./counting";
import { finishable, strikeEnemy } from "./hits";
import { OPENED_BY, withoutWorth } from "./loners";
import { spawnMole } from "./moles";
import { countOf, eatersOf, pestsOf, planNight, wayAside, waysOf } from "./nights";
import { stepWorld } from "./simulation";
import { applySnapshot, diff, viewOf } from "./snapshot";
import { snatchFrom } from "./squads";
import { distance, EMPTY_TILE, type Farm, type LonerId, nearest, type Night, NO_LAND, type Slug, type Squad, type Wave, type World } from "./state";
import { aSlug, bareFarm, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BLOATED, LONERS, MOST_MOLES, NIGHT_MOST_PER_CROP, NIGHT_SECONDS, SHOOTER, SNATCH_LATE, SQUAD_WORTH, TARGETS } from "./tuning";
import { fireTurrets } from "./turrets";
import { entrancesFor, squareAt } from "./world";

const ALL = { mole: true, dig: true, harvester: true, loaded: true, bloated: true };
const NONE = { mole: false, dig: false, harvester: false, loaded: false, bloated: false };
const away = { x: 11, z: -11 };
/** A farm that has beaten a mole and a harvester pest, unless `firsts` says otherwise. */
const farmOn = (day: number, seed: number, firsts: Farm["book"]["firsts"] = { "beaten.mole": 9, "beaten.harvester": 18 }, crops = 40): Farm => {
  const farm = bareFarm();
  return { ...farm, day, random: seed * 7919 + 1, tiles: farm.tiles.map((_, index) => (index < crops ? { ...EMPTY_TILE, crop: "carrot", grown: 1 } : EMPTY_TILE)), book: { ...NEW_BOOK, firsts } };
};
const SEEDS = Array.from({ length: 120 }, (_, seed) => seed);
const nightsOn = (day: number, firsts?: Farm["book"]["firsts"]): readonly Night[] => SEEDS.map((seed) => planNight(farmOn(day, seed, firsts), ALL)[0]);
const lonersIn = (night: Night): readonly LonerId[] => night.waves.flatMap((wave) => [...(wave.loners ?? []), ...(wave.squads ?? []).flatMap((squad) => squad.loners ?? [])]);
const snatchesIn = (night: Night) => night.waves.flatMap((wave) => wave.squads ?? []).filter(({ kind }) => kind === "snatch");
/** What a night weighs in loose slugs, crows included. */
const weightOf = (night: Night): number =>
  night.waves.reduce((sum, wave) => sum + wave.slugs.length + wave.crows + (wave.squads ?? []).reduce((all, squad) => all + squad.slugs.length + squad.crows, 0), 0) + lonersIn(night).reduce((sum, id) => sum + LONERS[id].worth, 0);
/** Kinds of phase 8 on a night: a harvester pest with a sack is a harvester pest. */
const kindsIn = (night: Night): number => new Set(lonersIn(night).map((id) => (id === "loaded" ? "harvester" : id))).size;
const ordinary = (night: Night): boolean => night.kind !== "dig";

describe("the pests of phase 8 in a night's plan", () => {
  test("are worth their slugs: a mole three, and one each a harvester pest, which hurts nobody, and a bloated slug, which hurts its own", () => {
    expect([LONERS.mole.worth, LONERS.harvester.worth, LONERS.loaded.worth, LONERS.bloated.worth]).toEqual([3, 1, 1, 1]);
    expect([TARGETS.mole, TARGETS.harvester, TARGETS.bloated].map(({ player, crop, wall }) => [player, crop, wall])).toEqual([[0, 1, 0.4], [0, 1, 0], [1, 0, 1]]);
  });

  test("come from their rounds on and not before: the mole 9, the harvester pest 18, the gold sack 26, the bloated slug 28", () => {
    const first: Readonly<Record<LonerId, number>> = { mole: 9, harvester: 18, loaded: 26, bloated: 28 };
    for (const id of Object.keys(first) as LonerId[]) {
      expect(LONERS[id].fromDay, id).toBe(first[id]);
      expect(Array.from({ length: first[id] - 1 }, (_, index) => index + 1).flatMap((day) => nightsOn(day).slice(0, 25).flatMap(lonersIn)), id).not.toContain(id);
      expect([0, 1, 2, 3].flatMap((later) => nightsOn(first[id] + later).flatMap(lonersIn)), id).toContain(id);
    }
  });

  test("come alone on the first night of their round, as a lesson", () => {
    for (const night of nightsOn(9)) expect(lonersIn(night)).toEqual(["mole"]);
    for (const night of nightsOn(18)) expect(lonersIn(night)).toEqual(["harvester"]);
    // Not even a dig night takes the place of a lesson.
    for (const night of nightsOn(28)) expect(lonersIn(night)).toEqual(["bloated"]);
  });

  test("leave about one night in three to the older pests, a tunnel's mole too, so the same one does not come night after night", () => {
    const without = (days: readonly number[]) => {
      const nights = days.flatMap((day) => nightsOn(day)).filter(ordinary);
      return nights.filter((night) => lonersIn(night).length === 0).length / nights.length;
    };

    for (const days of [[10, 11, 12, 13, 14, 16, 17], [19, 21, 23, 24]]) {
      expect(without(days)).toBeGreaterThan(0.27);
      expect(without(days)).toBeLessThan(0.4);
    }
    // A gold sack comes on a third of nights by itself, and the quiet ones are among the rest.
    expect(without([27, 29, 31, 33, 36])).toBeGreaterThan(0.15);
    expect(without([27, 29, 31, 33, 36])).toBeLessThan(0.3);
  });

  test("are of one kind a night until round 30, then of two", () => {
    for (let day = 9; day < 30; day += 1) for (const night of nightsOn(day)) expect(kindsIn(night)).toBeLessThanOrEqual(1);
    // A tunnel's mole and a snatch's harvester pests count too.
    for (const day of [30, 31, 36, 45]) expect(Math.max(...nightsOn(day).filter(ordinary).map(kindsIn)), `round ${day}`).toBe(2);
  });

  test("never make a night bigger or smaller: it weighs what it weighed without them", () => {
    for (const day of [9, 10, 18, 21, 24, 27, 29, 33]) {
      for (const seed of SEEDS.slice(0, 40)) {
        const farm = farmOn(day, seed);
        const [plain] = planNight(farm, { ...ALL, mole: false, harvester: false, loaded: false, bloated: false, dig: false });
        const [night] = planNight(farm, { ...ALL, dig: false });
        expect(night.kind).toBe(plain.kind);
        expect(weightOf(night), `round ${day}, farm ${seed}`).toBe(weightOf(plain));
      }
    }
  });

  test("are at most three bloated slugs a night, two harvester pests and, dig nights aside, two moles", () => {
    const nights = [19, 25, 29, 31, 40].flatMap((day) => nightsOn(day)).filter(ordinary);
    const most = (id: LonerId) => Math.max(...nights.map((night) => lonersIn(night).filter((each) => each === id).length));

    expect([most("mole"), most("harvester"), most("loaded"), most("bloated")]).toEqual([2, 2, 1, 3]);
  });

  test("bring a gold sack on about one night in three, once a harvester pest was beaten", () => {
    const share = (nights: readonly Night[]) => nights.filter((night) => lonersIn(night).includes("loaded")).length / nights.length;
    const nights = [26, 27, 29].flatMap((day) => nightsOn(day)).filter(ordinary);

    expect(share(nights)).toBeGreaterThan(0.25);
    expect(share(nights)).toBeLessThan(0.42);
    expect(OPENED_BY.loaded).toBe("beaten.harvester");
    expect(share([26, 27, 29].flatMap((day) => nightsOn(day, { "beaten.mole": 9 })))).toBe(0);
  });

  test("come two at once as a snatch, worth 5: harvester pests that wait in the trees behind a screen of three shy slugs", () => {
    const nights = [19, 21, 23, 24, 27].flatMap((day) => nightsOn(day)).filter(ordinary);
    const snatches = nights.filter((night) => snatchesIn(night).length > 0);

    expect(snatches.length / nights.length).toBeGreaterThan(0.1);
    expect(snatches.length / nights.length).toBeLessThan(0.35);
    expect(SQUAD_WORTH.snatch).toBe(5);
    for (const night of snatches) {
      const [screen, thieves, ...more] = snatchesIn(night);
      expect(more).toEqual([]);
      expect(screen?.slugs).toEqual(["shy", "shy", "shy"]);
      expect(thieves).toMatchObject({ from: screen?.from, slugs: [], loners: ["harvester", "harvester"], late: SNATCH_LATE });
      expect(lonersIn(night)).toEqual(["harvester", "harvester"]);
      expect(3 + 2 * LONERS.harvester.worth).toBe(SQUAD_WORTH.snatch);
    }
    expect(nightsOn(18).flatMap(snatchesIn)).toEqual([]);
  });

  test("send harvester pests, with a sack or without, by a way in that nobody else of the night uses, so somebody must leave the gate", () => {
    const waves = [18, 19, 21, 27, 29, 31].flatMap((day) => nightsOn(day)).flatMap((night) => night.waves.map((wave) => ({ wave, used: waysOf(night) })));
    const isThief = (id: LonerId): boolean => id === "harvester" || id === "loaded";
    const thieves = waves.filter(({ wave }) => lonersIn({ kind: "raid", waves: [wave], next: 0, countdown: 0 }).some(isThief));

    expect(thieves.length).toBeGreaterThan(100);
    for (const { wave, used } of thieves) expect([wave.aside !== undefined, used.includes(wave.aside ?? "north")]).toEqual([true, false]);
    expect(waves.filter((each) => !thieves.includes(each)).every(({ wave }) => wave.aside === undefined)).toBe(true);
  });

  test("have no such way once all are in use, and take the one furthest from those that are", () => {
    const all = entrancesFor().map(({ id }) => id);

    expect(wayAside(all, NO_LAND)).toBeUndefined();
    expect(wayAside(all.filter((id) => id !== "south"), NO_LAND)).toBe("south");
    expect(wayAside(["west"], NO_LAND)).toBe("gate");
  });

  test("take the place of slugs that go for the crops and not of those that hunt the players", () => {
    const hunters = (night: Night): number => night.waves.flatMap((wave) => [...wave.slugs, ...(wave.squads ?? []).flatMap((squad) => squad.slugs)]).filter((temper) => temper === "bold").length;
    const mean = (comes: typeof ALL): number => SEEDS.reduce((sum, seed) => sum + hunters(planNight(farmOn(19, seed), comes)[0]), 0) / SEEDS.length;

    expect(mean({ ...NONE, harvester: true })).toBeGreaterThan(mean(NONE) * 0.85);
  });

  test("leave the last wave its slugs, since those hunt the players, but for a mole", () => {
    const waves = [19, 27, 28, 29].flatMap((day) => nightsOn(day)).filter(ordinary).flatMap((night) => night.waves.flatMap((wave, index) => (wave.loners?.some((id) => id !== "mole") ? [index] : [])));

    expect(waves.length).toBeGreaterThan(20);
    expect(Math.max(...waves)).toBe(2);
  });

  test("keep the cap of eaters for each crop, a mole counted as three", () => {
    const wave = { from: ["north"], slugs: ["bold"], crows: 1, after: 0 } as const;
    expect(eatersOf({ waves: [{ ...wave, loners: ["mole"] }] })).toBe(5);
    expect(eatersOf({ waves: [{ ...wave, loners: ["harvester", "loaded", "bloated"] }] })).toBe(3);
    expect(eatersOf({ waves: [{ ...wave, squads: [{ kind: "ram", from: "north", slugs: [], beetles: 0, spitters: 0, crows: 0, late: 0, loners: ["mole"] }] }] })).toBe(5);

    for (const crops of [3, 6, 12, 24]) {
      for (let day = 9; day <= 40; day += 1) {
        const [night] = planNight(farmOn(day, day, undefined, crops), ALL);
        expect(eatersOf(night)).toBeLessThanOrEqual(Math.max(2, crops * NIGHT_MOST_PER_CROP));
      }
    }
  });

  test("change nothing on a night while they are turned off", () => {
    for (const day of [9, 18, 22, 26, 30]) {
      const [night] = planNight(farmOn(day, day), NONE);
      expect([night.kind === "dig", lonersIn(night)]).toEqual([false, []]);
    }
  });
});

describe("what a mole stands in for", () => {
  const wave: Wave = { from: ["north"], slugs: ["bold", "greedy", "bold"], crows: 2, after: 0, loners: ["mole"] };
  const screen: Squad = { kind: "screen", from: "north", slugs: ["shy", "shy", "shy"], beetles: 0, spitters: 1, crows: 0, late: 0 };

  test("is slugs on their way to a crop first, a squad's too, so the hunters still come", () => {
    const left = withoutWorth({ ...wave, squads: [screen] });

    expect(left.slugs).toEqual(["bold", "bold"]);
    expect(left.squads?.[0]?.slugs).toEqual(["shy"]);
    expect(left.crows).toBe(2);
  });

  test("is loose crows before hunters, and hunters when there is nobody else; a wave without one is left as it is", () => {
    const plain: Wave = { ...wave, loners: [] };

    expect(withoutWorth(wave)).toMatchObject({ slugs: ["bold", "bold"], crows: 0 });
    expect(withoutWorth({ ...wave, crows: 0 }).slugs).toEqual([]);
    expect(withoutWorth(plain)).toBe(plain);
  });
});

describe("a dig night", () => {
  const digs = [22, 23, 24, 26, 27, 31].flatMap((day) => nightsOn(day)).filter((night) => night.kind === "dig");

  test("comes from round 22, and only once a mole was beaten", () => {
    expect(OPENED_BY.dig).toBe("beaten.mole");
    expect(nightsOn(22).some((night) => night.kind === "dig")).toBe(true);
    for (let day = 4; day < 22; day += 1) expect(nightsOn(day).some((night) => night.kind === "dig")).toBe(false);
    expect([22, 24, 30].flatMap((day) => nightsOn(day, { "beaten.harvester": 18 })).some((night) => night.kind === "dig")).toBe(false);
  });

  test("sends part of its slugs at the players, so it is no rest, and leaves the others to the crops", () => {
    const slugs = digs.flatMap((night) => night.waves.flatMap((wave) => wave.slugs));
    const hunters = slugs.filter((temper) => temper === "bold").length / slugs.length;

    expect(hunters).toBeGreaterThan(0.4);
    expect(hunters).toBeLessThan(0.9);
  });

  test("is half moles, counted in slugs, and for the rest shy and bold slugs from one side", () => {
    expect(digs.length).toBeGreaterThan(10);
    for (const night of digs) {
      const moles = lonersIn(night);
      expect(new Set(moles)).toEqual(new Set(["mole"]));
      expect(Math.abs((moles.length * LONERS.mole.worth) / weightOf(night) - 0.5)).toBeLessThanOrEqual(0.15);
      expect(night.waves.flatMap((wave) => wave.slugs).every((temper) => temper === "shy" || temper === "bold")).toBe(true);
      expect(night.waves.every((wave) => (wave.squads ?? []).length === 0 && wave.crows === 0)).toBe(true);
      expect(waysOf(night)).toHaveLength(1);
      expect(night.waves.every((wave) => (wave.loners ?? []).length <= MOST_MOLES)).toBe(true);
    }
  });
});

describe("a pest of phase 8 on the farm", () => {
  const night = (loners: readonly LonerId[]): Night => ({ kind: "raid", waves: [{ from: ["north"], slugs: ["bold"], crows: 0, after: 0, loners }], next: 0, countdown: 0.01 });
  // A mole leaves a farm that has nothing for it.
  const ONE_CROP = farmOn(9, 1, {}, 1).tiles;
  const sent = (loners: readonly LonerId[]): World => {
    const tonight = night(loners);
    return run(testWorld({ farm: { ...QUIET_NIGHT, tiles: ONE_CROP, tonight, slugsToCome: countOf(tonight.waves[0] ?? { from: [], slugs: [], crows: 0, after: 0 }).ground }, one: away, two: away }), 0.1);
  };

  test("comes with its wave, counted as every other", () => {
    const { farm } = sent(["mole", "harvester", "loaded", "bloated"]);

    expect(pestsOf(night(["mole", "harvester", "loaded", "bloated"]))).toBe(5);
    expect(farm.slugsToCome).toBe(0);
    expect(farm.moles).toHaveLength(1);
    expect(farm.harvesters.map(({ loaded }) => loaded === true)).toEqual([false, true]);
    expect(farm.slugs.map(({ bloated, hp }) => [bloated === true, hp])).toEqual([[false, farm.slugs[0]?.hp], [true, 20]]);
    expect([farm.moles[0]?.hp, farm.harvesters[0]?.hp]).toEqual([50, 35]);
  });

  test("comes by the way its plan keeps for it if it is a harvester pest, in a snatch too; one planned before there was such a way comes with the slugs", () => {
    const [screen, thieves] = snatchFrom("north");
    const planned = (wave: Partial<Wave>): Night => ({ ...night([]), waves: [{ from: ["north"], slugs: ["bold"], crows: 0, after: 0, ...wave }] });
    const cameBy = (tonight: Night) => run(testWorld({ farm: { ...QUIET_NIGHT, tiles: ONE_CROP, tonight }, one: away, two: away }), 0.1).farm.harvesters.map((each) => nearest(each, entrancesFor().map(({ id, spawn }) => ({ ...spawn, id })))?.id);

    expect(cameBy(planned({ loners: ["harvester", "loaded"], aside: "east" }))).toEqual(["east", "east"]);
    expect(cameBy(planned({ squads: [screen, thieves].flatMap((each) => each ?? []), aside: "east" }))).toEqual(["east", "east"]);
    expect(cameBy(planned({ loners: ["harvester"] }))).toEqual(["north"]);
  });

  describe("that is a bloated slug", () => {
    const wave = { from: ["north"], slugs: [], crows: 0, after: 0, loners: ["bloated"] } as const;
    const came = (changes: Partial<Wave>, seconds = 0.05) => run(testWorld({ farm: { ...QUIET_NIGHT, tiles: farmOn(28, 1).tiles, slugsToCome: 20, tonight: { ...night([]), waves: [{ ...wave, ...changes }] } }, one: away, two: away }), seconds).farm.slugs;
    const packOf = (slugs: readonly Slug[]) => {
      const swollen = slugs.find(({ bloated }) => bloated);
      if (!swollen) throw new Error("it is gone");
      const others = slugs.filter(({ bloated }) => !bloated);
      return { swollen, others, near: others.filter((each) => distance(each, swollen) <= BLOATED.radius) };
    };
    const greedy = (many: number) => Array.from({ length: many }, () => "greedy" as const);
    const squad = { kind: "crossfire", from: "south", slugs: ["bold", "bold", "bold"], beetles: 0, spitters: 0, crows: 0, late: 0 } as const;

    test("walks in amid the slugs of its wave and keeps their pace, each on a spot of its own", () => {
      for (const many of [3, 6, 9]) {
        const { swollen, others, near } = packOf(came({ slugs: greedy(many) }));
        const middle = others.reduce((sum, { x }) => sum + x / many, 0);
        const gaps = [swollen, ...others].flatMap((each, index, all) => all.slice(index + 1).map((other) => distance(each, other)));

        expect(Math.abs(swollen.x - middle)).toBeLessThan(0.5);
        expect(near.length).toBeGreaterThanOrEqual(Math.min(many, 6) - 1);
        expect(Math.min(...gaps)).toBeGreaterThan(0.6);
        expect(packOf(came({ slugs: greedy(many) }, 6)).near.length).toBeGreaterThanOrEqual(Math.min(many, 5) - 1);
      }
    });

    test("is never alone when there are others, if only a squad at the other gate or one slug more", () => {
      const hunters = packOf(came({ squads: [squad] }));

      expect(hunters.near).toHaveLength(3);
      expect(hunters.swollen.temper).toBe("bold");
      expect(packOf(came({ slugs: ["greedy"] })).near).toHaveLength(1);
      expect(packOf(came({})).others).toEqual([]);
    });

    test("leaves the slugs of the wave before it where they are", () => {
      const before = aSlug({ id: 0, x: 0, z: 0 });
      const start = testWorld({ farm: { ...QUIET_NIGHT, slugs: [before], tonight: { ...night([]), waves: [wave] } }, one: away, two: away });

      expect(packOf(run(start, 0.05).farm.slugs).near).toEqual([]);
    });
  });

  test("is said at dusk to come from elsewhere, a gold sack without its name", () => {
    const toldOf = (loners: readonly LonerId[], aside?: "east") => viewOf(testWorld({ farm: { phase: "dusk", tonight: { ...night([]), waves: [{ from: ["north"], slugs: [], crows: 0, after: 0, loners, ...(aside && { aside }) }] } } }), 0).night;

    expect(toldOf(["mole", "harvester", "loaded"], "east")).toMatchObject({ ways: ["north"], brings: ["moles", "harvesters"], elsewhere: "harvesters" });
    expect(toldOf(["loaded"], "east")).toMatchObject({ ways: ["north"], brings: [], elsewhere: "something" });
    expect(toldOf(["harvester"])).not.toHaveProperty("elsewhere");
  });

  test("is never a third mole", () => {
    expect(sent(["mole", "mole", "mole"]).farm.moles).toHaveLength(2);
  });

  test("keeps the night from ending until it is gone, either kind", () => {
    const start = sent(["mole", "harvester"]);
    const alone = { ...start, farm: { ...start.farm, slugs: [], secondsLeft: NIGHT_SECONDS - 1 } };
    const without = (gone: Partial<Farm>) => run({ ...alone, farm: { ...alone.farm, ...gone } }, 8).farm;

    expect(without({ harvesters: [] })).toMatchObject({ phase: "night", moles: [{}] });
    // Given a crop to go for, or it turns round at once.
    const hungry = alone.farm.harvesters.map((each) => ({ ...each, act: "run" as const }));
    expect(without({ moles: [], harvesters: hungry, tiles: farmOn(18, 1).tiles })).toMatchObject({ phase: "night", harvesters: [{ loot: "carrot" }] });
    expect(without({ moles: [], harvesters: [] }).phase).toBe("morning");
  });

  test("reaches the other side whole, moved and gone", () => {
    const start = sent(["mole", "harvester"]);
    const told = viewOf(start, 1);
    const moved: World = { ...start, farm: { ...start.farm, harvesters: start.farm.harvesters.map((each) => ({ ...each, x: each.x + 1, since: each.since + 0.05 })), moles: [] } };

    const news = diff(start, moved, 2);

    expect(told.moles).toHaveLength(1);
    expect(news).toMatchObject({ molesGone: [start.farm.moles[0]?.id] });
    expect(news?.moved).toHaveLength(1);
    expect(news && applySnapshot(told, news)).toMatchObject({ moles: [], harvesters: moved.farm.harvesters });
  });

  const at = { x: 0, z: 0 };
  const upFarm = (act: "blink" | "tunnel"): Farm => {
    const farm = spawnMole({ ...bareFarm(), ...QUIET_NIGHT }, at);
    return { ...farm, moles: farm.moles.map((mole) => ({ ...mole, act })) };
  };

  test("is aimed at by a scarecrow turret while it is up, and never as a mound", () => {
    const square = squareAt({ x: 3, z: 0 }) ?? -1;
    const shotsAt = (act: "blink" | "tunnel") => fireTurrets(testWorld({ farm: { ...upFarm(act), structures: [{ id: 90, kind: "turret", square, hp: 100, cooldown: 0 }] }, one: away, two: away }), 0.05).shots.length;

    expect([shotsAt("blink"), shotsAt("tunnel")]).toEqual([1, 0]);
  });

  test("takes a hit: thrown and staggered like the others, dead at nothing, and stunned only within the boot's reach", () => {
    const farm = upFarm("blink");
    const id = farm.moles[0]?.id ?? -1;
    const gun = { ...SHOOTER, pierces: false, splash: 0, slowSeconds: 0, poise: 99 };

    const hit = strikeEnemy(farm, [], id, { gun: { ...gun, damage: 1 }, angle: 0, slot: 0 });
    const dead = strikeEnemy(farm, [], id, { gun: { ...gun, damage: 999 }, angle: 0, slot: 0 });

    expect(hit).toMatchObject({ weak: true, damage: 2 });
    expect(hit.farm.moles[0]?.x).toBeGreaterThan(0);
    expect(finishable(hit.farm, at)).toEqual({ enemy: "mole", id });
    expect(dead.farm.moles).toEqual([]);
  });

  test("has a first of its own once beaten, a gold sack and a bloated slug beside a harvester's and a slug's", () => {
    const { farm } = sent(["loaded", "bloated"]);
    const killed = (enemy: "harvester" | "slug", id: number) => ({ type: "killed", enemy, id, slot: 0, damage: 1, poise: 0, weak: false, armored: false, angle: 0, ...at }) as const;
    const swollen = farm.slugs.find(({ bloated }) => bloated)?.id ?? -1;

    const book = count(NEW_BOOK, [killed("harvester", farm.harvesters[0]?.id ?? -1), killed("slug", swollen)], farm, farm);

    expect(Object.keys(book.firsts).sort()).toEqual(["beaten.bloated", "beaten.harvester", "beaten.loaded", "beaten.slug"]);
    expect(book.beaten).toEqual({ harvester: 1, slug: 1 });
  });

  test("is gone by morning", () => {
    const start = sent(["mole", "harvester"]);
    const dawn = stepWorld({ ...start, farm: { ...start.farm, secondsLeft: 0.01 } }, 0.05).farm;

    expect([dawn.phase, dawn.moles, dawn.harvesters]).toEqual(["morning", [], []]);
  });
});
