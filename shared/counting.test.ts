import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { type Book, NEW_BOOK, NEW_NIGHT } from "./book";
import { count } from "./counting";
import { harvestAt } from "./harvest";
import { stepWorld } from "./simulation";
import { EMPTY_TILE, type Farm, type GameEvent, type Tile, type World } from "./state";
import { aBeetle, aCrow, aSlug, aStructure, QUIET_NIGHT, testWorld } from "./testWorld";
import { CROPS, LAND, NIGHT_SECONDS, TICK_HZ } from "./tuning";

const day = testWorld().farm;
const night: Farm = { ...day, ...QUIET_NIGHT, day: 4 };
const AT = { x: 0, z: 0 };
type Kill = Extract<GameEvent, { readonly weak: boolean }>;
const kill = (changes: Partial<Kill> = {}): Kill => ({ type: "killed", enemy: "slug", id: 1, slot: 0, damage: 10, angle: 0, poise: 0, weak: false, armored: false, ...AT, ...changes });
/** What the server does with a tick: the events it made, and the farm before and after. */
const counted = (events: readonly GameEvent[], before: Farm = day, after: Farm = before, book: Book = NEW_BOOK) => count(book, events, before, after);
const ripe = (change: Partial<Tile> = {}): Tile => ({ ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days, ...change });
const withTile = (world: World, tile: Tile): World => ({ ...world, farm: { ...world.farm, tiles: world.farm.tiles.map((each, index) => (index === 5 ? tile : each)) } });

describe("pests", () => {
  test("a pest that died is beaten, whoever or whatever did it, and the first of its kind is written down", () => {
    const book = counted([kill({ slot: null }), kill({ id: 2, enemy: "crow" }), kill({ id: 3 })], night);

    expect(book.beaten).toEqual({ slug: 2, crow: 1 });
    expect(book.firsts).toMatchObject({ "beaten.slug": 4, "beaten.crow": 4 });
  });

  test("a kill through a weak point is a weak hit, and one with the boot is finished", () => {
    const boot: GameEvent = { type: "finish", slot: 0, enemy: "slug", id: 2, ...AT };

    const book = counted([kill({ weak: true }), boot, kill({ id: 2 })], night);

    expect(book).toMatchObject({ beaten: { slug: 2 }, weakHits: { slug: 1 }, finished: { slug: 1 } });
  });

  test("a beetle that got up again after the boot is not beaten", () => {
    const before = testWorld({ farm: { ...night, beetles: [aBeetle({ act: "flipped", x: 1, z: 0 })] }, one: { x: 0, z: 0 } });
    const after = applyAction(before, 0, { type: "interact", down: true, tile: null, dish: null });

    const book = counted(after.events, before.farm, after.farm);

    // The rules say so themselves, so nothing that takes the beetle away later in the tick can make it a kill.
    expect(after.events.map(({ type }) => type)).toEqual(expect.arrayContaining(["finish", "hit"]));
    expect(after.events.map(({ type }) => type)).not.toContain("killed");
    expect([book.beaten, book.finished, book.night]).toEqual([{}, {}, NEW_NIGHT]);
  });

  test("a beetle the boot left standing and a shot then killed is beaten once, and not by the boot", () => {
    const before = { ...night, beetles: [aBeetle({ elite: true })] };
    const boot: GameEvent = { type: "finish", slot: 0, enemy: "beetle", id: 4, ...AT };
    const events = [boot, kill({ type: "hit", enemy: "beetle", id: 4 }), kill({ enemy: "beetle", id: 4, slot: 1 })];

    const book = counted(events, before, { ...night, beetles: [] });

    expect([book.beaten, book.finished, book.elites]).toEqual([{ beetle: 1 }, {}, { ironback: 1 }]);
    expect(book.night).toMatchObject({ byPlayers: 1, skilled: 0 });
  });

  test("a beetle the boot left standing as the night ran out is not beaten", () => {
    const before = { ...night, beetles: [aBeetle()] };
    const boot: GameEvent = { type: "finish", slot: 0, enemy: "beetle", id: 4, ...AT };

    const book = counted([boot, kill({ type: "hit", enemy: "beetle", id: 4 })], before, { ...night, phase: "morning", beetles: [] });

    expect([book.beaten, book.finished]).toEqual([{}, {}]);
  });

  test("a turret's kill through a weak point is beaten, and no weak hit of the players", () => {
    const book = counted([kill({ slot: null, weak: true })], night);

    expect([book.beaten, book.weakHits]).toEqual([{ slug: 1 }, {}]);
  });

  test("an elite counts as itself and as its kind", () => {
    const before = { ...night, beetles: [aBeetle({ elite: true })], crows: [aCrow({ queen: true })] };
    const after = { ...night, beetles: [], crows: [] };

    const book = counted([kill({ enemy: "beetle", id: 4 }), kill({ enemy: "crow", id: 2 })], before, after);

    expect(book.elites).toEqual({ ironback: 1, queen: 1 });
    expect(book.beaten).toEqual({ beetle: 1, crow: 1 });
    expect(book.firsts).toMatchObject({ "elite.ironback": 4, "elite.queen": 4 });
  });

  test("a beetle turned over, a perfect dodge and a partner helped up are each counted", () => {
    const events: GameEvent[] = [
      { type: "crashed", id: 4, flipped: true, ...AT },
      { type: "crashed", id: 4, flipped: false, ...AT },
      { type: "perfectDodge", slot: 0 },
      { type: "revived", slot: 1 },
    ];

    expect(counted(events, night)).toMatchObject({ flipped: 1, perfectDodges: 1, revives: 1 });
  });
});

describe("the field and the kitchen", () => {
  test("a crop picked is counted by crop and quality, a twin as two", () => {
    const before = withTile(testWorld(), ripe({ quality: "good", surprise: "twin" }));
    const after = harvestAt(before, 0, 5);

    const book = counted(after.events, before.farm, after.farm);

    expect(book.picked).toEqual({ carrot: { good: 2 } });
    expect(book.firsts).toMatchObject({ "picked.good": 1 });
  });

  test("the dearest crop picked is a best, and a finer one beats it", () => {
    const pick = (quality: "normal" | "golden"): GameEvent => ({ type: "harvested", slot: 0, tile: 5, crop: "pumpkin", quality, count: 1, extra: 0, note: 0, surprise: null });

    const plain = counted([pick("normal")]);
    const golden = counted([pick("golden")], { ...day, day: 2 }, undefined, plain);

    expect(plain.bests.crop).toEqual({ value: CROPS.pumpkin.seedPrice, day: 1, was: 0, what: "pumpkin.normal" });
    expect(golden.bests.crop).toEqual({ value: CROPS.pumpkin.seedPrice * 2, day: 2, was: CROPS.pumpkin.seedPrice, what: "pumpkin.golden" });
  });

  test("a best beaten twice in a day remembers what stood before that day", () => {
    const pick = (crop: "carrot" | "tomato" | "pumpkin"): GameEvent => ({ type: "harvested", slot: 0, tile: 5, crop, quality: "normal", count: 1, extra: 0, note: 0, surprise: null });
    const yesterday = counted([pick("carrot")]);

    const today = counted([pick("tomato"), pick("pumpkin")], { ...day, day: 2 }, undefined, yesterday);

    expect(today.bests.crop).toMatchObject({ day: 2, was: CROPS.carrot.seedPrice, what: "pumpkin.normal" });
  });

  test("a dish the van takes is served, and what it is worth can be the dearest dish", () => {
    const one: GameEvent = { type: "delivered", slot: 0, dish: "soup", paid: 0, worth: 28 };
    const late: GameEvent = { type: "delivered", slot: 1, dish: "pie", paid: 45, worth: 45 };

    const book = counted([one, late]);

    expect(book.served).toEqual({ soup: 1, pie: 1 });
    expect(book.earned).toBe(45);
    expect(book.bests.dish).toEqual({ value: 45, day: 1, was: 0, what: "pie" });
    expect(book.firsts).toMatchObject({ "served.soup": 1, "served.pie": 1 });
  });

  test("a dish left in the crate after the van has gone was not served", () => {
    expect(counted([{ type: "delivered", slot: 0, dish: "soup", paid: 0, worth: 0 }])).toBe(NEW_BOOK);
  });

  test("the van's pay, its tip and a special order's extra are all earned, and a tip means the order stood ready", () => {
    const gift = { kind: "seeds", seed: "marigold", count: 4 } as const;

    const book = counted([{ type: "vanArrived", paid: 100, tip: 20 }, { type: "gifted", gift, paid: 50 }]);

    expect(book).toMatchObject({ earned: 170, tipped: 1 });
    expect(counted([{ type: "vanArrived", paid: 100, tip: 0 }]).tipped).toBe(0);
  });

  test("the van leaving with a full order counts it, lengthens the run and sets the bests", () => {
    const left: GameEvent = { type: "vanLeft", orderMet: true, raised: false };
    const paid = { ...day, report: { ...day.report, earned: 200, tips: 40 } };

    const first = counted([left], paid);
    const second = counted([left], { ...paid, day: 2 }, undefined, first);
    const missed = counted([{ type: "vanLeft", orderMet: false, raised: false }], { ...paid, day: 3 }, undefined, second);

    expect(second).toMatchObject({ orders: 2, runs: { orders: 2 } });
    expect(second.bests.orderStreak).toEqual({ value: 2, day: 2, was: 1 });
    expect(first.bests.van).toEqual({ value: 240, day: 1, was: 0 });
    expect(missed).toMatchObject({ orders: 2, runs: { orders: 0 }, bests: { orderStreak: { value: 2 } } });
  });

  test("crops eaten, carried off and trampled are lost, as the morning's report counts them", () => {
    const some = { ...night, report: { ...night.report, eaten: 1 } };
    const more = { ...night, report: { ...night.report, eaten: 3, trampled: 2 } };

    const book = counted([], some, more);

    expect(book.lost).toBe(4);
    expect(book.night.lost).toBe(4);
  });

  test("a new day's empty report takes nothing back", () => {
    const some = { ...day, phase: "morning", report: { ...day.report, eaten: 3 } } as const;

    expect(counted([], some, { ...day, report: day.report })).toBe(NEW_BOOK);
  });
});

describe("things built", () => {
  test("a structure placed is built, and one broken is wrecked as what stood there", () => {
    const before = { ...night, structures: [aStructure({ square: 7, shell: true }), aStructure({ id: 9, square: 8 })] };
    const events: GameEvent[] = [{ type: "placed", slot: 0, item: "turret", square: 3 }, { type: "broken", square: 7 }, { type: "broken", square: 8 }];

    const book = counted(events, before, { ...before, structures: [aStructure({ id: 11, kind: "turret", square: 3 })] });

    expect(book.built).toEqual({ turret: 1 });
    expect(book.wrecked).toEqual({ shellWall: 1, wall: 1 });
    expect(book.firsts).toMatchObject({ "built.turret": 4 });
  });

  test("what the farm comes to own is a first on the day it does", () => {
    const before = testWorld({ farm: { money: LAND.south.price, day: 6 }, one: LAND.south.sign });
    const after = applyAction(before, 0, { type: "buyLand", land: "south" });

    const book = counted(after.events, before.farm, after.farm);

    expect(book.firsts).toEqual({ "land.south": 6 });
    expect(counted(after.events, before.farm, { ...after.farm, day: 9 }, book)).toBe(book);
  });
});

describe("a night", () => {
  const field = (crops: number): Farm["tiles"] => day.tiles.map((tile, index) => (index < crops ? ripe() : tile));
  const dusk: Farm = { ...day, day: 4, phase: "dusk", tiles: field(20) };
  const fallen: Farm = { ...dusk, phase: "night", secondsLeft: NIGHT_SECONDS };
  const dawn: Farm = { ...fallen, day: 5, phase: "morning" };
  const downed: GameEvent = { type: "downed", slot: 1 };

  test("nightfall starts a new tally with the crops standing", () => {
    const stale = { ...NEW_BOOK, night: { ...NEW_NIGHT, lost: 5, downs: 2 } };

    expect(counted([], dusk, fallen, stale).night).toEqual({ ...NEW_NIGHT, crops: 20 });
  });

  test("the night's tally counts its kills, the players' own apart, and their skill", () => {
    const boot: GameEvent = { type: "finish", slot: 0, enemy: "slug", id: 3, ...AT };

    const book = counted([kill({ slot: null }), kill({ id: 2, weak: true }), boot, kill({ id: 3 }), downed], fallen);

    expect(book.night).toMatchObject({ beaten: { slug: 3 }, byPlayers: 2, skilled: 2, downs: 1 });
  });

  test("the slugs of a swarm night are not in the Craft share, its other pests are", () => {
    const swarm = { ...fallen, tonight: { kind: "swarm", waves: [], next: 0, countdown: 0 } } as const;

    const book = counted([kill({ weak: true }), kill({ id: 2, enemy: "crow" })], swarm);

    expect(book.night).toMatchObject({ beaten: { slug: 1, crow: 1 }, byPlayers: 1, skilled: 0 });
  });

  test("a swarm night's tally says so from day 2, for the morning's Craft line", () => {
    const tonight = { kind: "swarm", waves: [], next: 0, countdown: 0 } as const;

    expect(counted([], { ...dusk, tonight }, { ...fallen, tonight }).night).toEqual({ ...NEW_NIGHT, crops: 20, swarm: true });
    expect(counted([], { ...dusk, tonight, day: 1 }, { ...fallen, tonight, day: 1 }).night).toEqual({ ...NEW_NIGHT, crops: 20 });
  });

  test("dawn counts the night, its stars and its bests, and keeps the tally for the morning", () => {
    const tally = { crops: 20, lost: 2, downs: 0, beaten: { slug: 9 }, byPlayers: 9, skilled: 3 };

    const book = counted([], fallen, dawn, { ...NEW_BOOK, night: tally });

    expect(book).toMatchObject({ nights: 1, cleanNights: 1, standingNights: 1, threeStarNights: 1, lastNight: tally });
    expect(book.runs).toMatchObject({ clean: 1, threeStar: 1 });
    expect(book.bests).toMatchObject({ pests: { value: 9, day: 4, was: 0 }, cleanRun: { value: 1, day: 4 }, threeStarRun: { value: 1, day: 4 } });
  });

  test("a night that lost too much or saw someone go down ends the runs", () => {
    const good = { ...NEW_BOOK, runs: { orders: 0, clean: 3, threeStar: 2 }, night: { ...NEW_NIGHT, crops: 20 } };

    const eaten = { ...dawn, report: { ...dawn.report, eaten: 3 } };

    const book = counted([downed], fallen, eaten, good);

    expect(book).toMatchObject({ nights: 1, cleanNights: 0, standingNights: 0, threeStarNights: 0, runs: { clean: 0, threeStar: 0 } });
  });

  test("a night with no crop standing is not a clean night, and ends the runs of Field stars and of three stars", () => {
    const good = { ...NEW_BOOK, runs: { orders: 0, clean: 3, threeStar: 2 }, night: { ...NEW_NIGHT, beaten: { slug: 3 }, byPlayers: 3, skilled: 3 } };

    const book = counted([], fallen, dawn, good);

    expect(book).toMatchObject({ nights: 1, cleanNights: 0, standingNights: 1, threeStarNights: 0, runs: { clean: 0, threeStar: 0 } });
    expect(book.bests).toEqual({ pests: { value: 3, day: 4, was: 0 } });
  });

  test("crops trampled as both go down still count against the night they ended", () => {
    const trampled = { ...dawn, report: { ...dawn.report, trampled: 3 } };

    const book = counted([downed], fallen, trampled, { ...NEW_BOOK, night: { ...NEW_NIGHT, crops: 20 } });

    expect(book.lastNight).toMatchObject({ lost: 3, downs: 1 });
    expect(book.cleanNights).toBe(0);
  });
});

test("a tick in which nothing worth counting happened gives the same book back", () => {
  const events: GameEvent[] = [{ type: "rolled", slot: 0 }, { type: "watered", slot: 0, tile: 1 }];

  expect(counted(events, day, { ...day, secondsLeft: day.secondsLeft - 1 })).toBe(NEW_BOOK);
});

test("a slug shot dead in a real night is beaten once, and the night it ends is counted", () => {
  const before = testWorld({ farm: { ...QUIET_NIGHT, slugs: [aSlug({ x: 2, z: 0, hp: 1 })] }, one: { x: 0, z: 0, angle: 0, tool: "shooter" } });
  let world = applyAction(before, 0, { type: "shoot", down: true });
  let book = NEW_BOOK;
  for (let tick = 0; tick < 10 * TICK_HZ; tick += 1) {
    const published = { ...world, events: [] };
    world = stepWorld(published, 1 / TICK_HZ);
    book = count(book, world.events, published.farm, world.farm);
  }

  expect(book.beaten).toEqual({ slug: 1 });
  expect(book).toMatchObject({ nights: 1, standingNights: 1, lastNight: { beaten: { slug: 1 }, byPlayers: 1 } });
});
