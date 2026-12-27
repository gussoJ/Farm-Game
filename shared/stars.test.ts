import { describe, expect, test } from "vitest";
import { NEW_BOOK, NEW_NIGHT, type NightTally, starsOf } from "./book";
import { count } from "./counting";
import { stepWorld } from "./simulation";
import { payNight, payOf, starCount } from "./stars";
import { EMPTY_TILE, type Farm, type GameEvent, type World } from "./state";
import { aBeetle, aSlug, QUIET_NIGHT, testWorld } from "./testWorld";
import { CROPS, FINDS, NIGHT_SECONDS, TICK_HZ } from "./tuning";

/** A night that earns all three: nothing lost, nobody down, half the players' kills with skill. */
const fine: NightTally = { crops: 20, lost: 0, downs: 0, beaten: { slug: 6, crow: 2 }, byPlayers: 6, skilled: 3 };
const earned = (tally: NightTally) => starCount(starsOf(tally));

describe("how many stars a night earns", () => {
  test("all three for a night that kept its field, its players and its craft", () => {
    expect(earned(fine)).toBe(3);
  });

  test("a night on which turrets and plants did all the killing has no Craft star, whatever else went well", () => {
    const watched = { ...fine, byPlayers: 0, skilled: 0 };

    expect(starsOf(watched).craft).toEqual({ earned: false, skilled: 0, needed: 0 });
    expect(earned(watched)).toBe(2);
  });

  test("a farm with one crop keeps its Field star only if that crop still stands", () => {
    expect(starsOf({ ...fine, crops: 1 }).field).toEqual({ earned: true, lost: 0, allowed: 0 });
    expect(starsOf({ ...fine, crops: 1, lost: 1 }).field.earned).toBe(false);
  });

  test("a night with no crop in the field has two stars at most, and so no material", () => {
    expect(earned({ ...fine, crops: 0 })).toBe(2);
    expect(payOf({ ...fine, crops: 0 })).toEqual({ find: true, material: null });
  });

  test("both players down costs the Standing star once, however often they fell", () => {
    expect(earned({ ...fine, downs: 2 })).toBe(2);
    expect(earned({ ...fine, downs: 5 })).toBe(2);
  });
});

describe("what the stars pay", () => {
  test("one star pays nothing", () => {
    expect(payOf({ ...fine, downs: 1, lost: 9 })).toEqual({ find: false, material: null });
  });

  test("two stars pay one more find and no material", () => {
    expect(payOf({ ...fine, downs: 1 })).toEqual({ find: true, material: null });
  });

  test("three stars also pay one material, whichever the night's pests leave most of", () => {
    expect(payOf(fine)).toEqual({ find: true, material: "slime" });
    expect(payOf({ ...fine, beaten: { slug: 2, crow: 5, beetle: 1 } }).material).toBe("feathers");
    expect(payOf({ ...fine, beaten: { slug: 1, spitter: 1, crow: 1, beetle: 3 } }).material).toBe("shell");
  });

  test("slugs and spitters both leave slime, so together they can outweigh the rest", () => {
    expect(payOf({ ...fine, beaten: { slug: 2, spitter: 2, crow: 3 } }).material).toBe("slime");
  });

  test("on a swarm night the slugs are out of the Craft share but still decide the material", () => {
    const swarm = { ...NEW_NIGHT, crops: 20, beaten: { slug: 30, crow: 3 }, byPlayers: 3, skilled: 1 };

    expect(payOf(swarm)).toEqual({ find: true, material: "slime" });
  });
});

describe("dawn", () => {
  const field: Farm["tiles"] = testWorld().farm.tiles.map((tile, index) => (index < 20 ? { ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days } : tile));
  const night: Farm = { ...testWorld().farm, ...QUIET_NIGHT, day: 4, tiles: field, finds: [] };
  const find = { id: 90, kind: "branch", x: -12, z: 9, crop: "carrot" } as const;
  const dawnWith = (lastNight: NightTally, changes: Partial<Farm> = {}): Farm => ({ ...night, day: 5, phase: "morning", finds: [find], book: { ...NEW_BOOK, lastNight }, ...changes });

  test("a three-star night puts one more find on the farm and one material in the store, and no money", () => {
    const dawn = dawnWith({ ...fine, beaten: { beetle: 4 } });

    const paid = payNight(night, dawn);

    expect(paid.finds).toHaveLength(2);
    expect(paid.finds[0]).toBe(find);
    expect(paid.finds[1]?.id).toBe(dawn.nextId);
    expect(paid.nextId).toBe(dawn.nextId + 1);
    expect(paid.materials).toEqual({ ...dawn.materials, shell: dawn.materials.shell + 1 });
    expect(paid.money).toBe(dawn.money);
    expect(paid.random).not.toBe(dawn.random);
  });

  test("a two-star night pays the find alone", () => {
    const dawn = dawnWith({ ...fine, downs: 1 });

    const paid = payNight(night, dawn);

    expect(paid.finds).toHaveLength(2);
    expect(paid.materials).toBe(dawn.materials);
  });

  test("a night of one star, and any tick that is not dawn, give the same farm back", () => {
    const poor = dawnWith({ ...fine, downs: 1, lost: 9 });
    const good = dawnWith(fine);

    expect(payNight(night, poor)).toBe(poor);
    expect(payNight(good, good)).toBe(good);
    expect(payNight(night, { ...good, phase: "night" })).toEqual({ ...good, phase: "night" });
  });

  test("the same farm is paid the same find every time", () => {
    const dawn = dawnWith(fine);

    expect(payNight(night, dawn)).toEqual(payNight(night, dawn));
  });

  /** Plays a night by the real rules, counted and paid the way the server does it, until morning. */
  function untilMorning(start: World): World {
    let world = start;
    for (let tick = 0; tick < (NIGHT_SECONDS + 5) * TICK_HZ && world.farm.phase === "night"; tick += 1) {
      const published = { ...world, events: [] };
      const next = stepWorld(published, 1 / TICK_HZ);
      const book = count(next.farm.book, next.events, published.farm, next.farm);
      world = { ...next, farm: payNight(published.farm, { ...next.farm, book }) };
    }
    return world;
  }
  /** Nightfall as the server counts it: the tally starts with the crops standing. */
  const fallen = (world: World): World => ({ ...world, farm: { ...world.farm, book: count(NEW_BOOK, [], { ...world.farm, phase: "dusk" }, world.farm) } });

  test("a quiet night nobody fought in earns two stars and so one more find than the morning brings", () => {
    const world = untilMorning(fallen(testWorld({ farm: { ...night, secondsLeft: 2 } })));

    expect(world.farm.phase).toBe("morning");
    expect(world.farm.book).toMatchObject({ nights: 1, cleanNights: 1, standingNights: 1, threeStarNights: 0 });
    expect(world.farm.finds.length).toBeGreaterThanOrEqual(FINDS.least + 1);
    expect(world.farm.finds.length).toBeLessThanOrEqual(FINDS.most + 1);
    expect(new Set(world.farm.finds.map(({ id }) => id)).size).toBe(world.farm.finds.length);
    expect(world.farm.materials).toEqual(night.materials);
  });

  test("a night that ends with both players down is counted and pays nothing", () => {
    const beetle = aBeetle({ x: 3, z: 0 });
    const down = { hp: 0, x: 0, z: 0 };

    const world = untilMorning(fallen(testWorld({ farm: { ...night, beetles: [beetle] }, one: down, two: down })));

    expect(world.farm.phase).toBe("morning");
    expect(world.farm.book).toMatchObject({ nights: 1, cleanNights: 0, threeStarNights: 0 });
    expect(world.farm.book.lastNight?.lost).toBeGreaterThan(2);
    expect(world.farm.finds.length).toBeLessThanOrEqual(FINDS.most);
    expect(world.farm.materials).toEqual(night.materials);
  });

  test("a slug killed through its weak point on a kept field makes it three stars, counted and paid in slime", () => {
    const kill: GameEvent = { type: "killed", enemy: "slug", id: 1, slot: 0, damage: 10, angle: 0, poise: 0, weak: true, armored: false, x: 0, z: 0 };
    const start = fallen(testWorld({ farm: { ...night, secondsLeft: 2, slugs: [aSlug()] } }));
    const fought = { ...start, farm: { ...start.farm, slugs: [], book: count(start.farm.book, [kill], start.farm, { ...start.farm, slugs: [] }) } };

    const world = untilMorning(fought);

    expect(world.farm.book).toMatchObject({ threeStarNights: 1, cleanNights: 1, runs: { threeStar: 1 } });
    expect(world.farm.materials.slime).toBe(night.materials.slime + 1);
  });
});
