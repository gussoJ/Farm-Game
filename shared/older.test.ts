import { describe, expect, test } from "vitest";
import { slugPose } from "../client/src/scene/slugPose";
import { waveLine } from "../client/src/ui/night";
import { swollen } from "./bloated";
import { forOlder } from "./older";
import { KNOWS } from "./protocol";
import { applySnapshot, diff, type View, viewOf } from "./snapshot";
import { spawnHarvester } from "./harvesters";
import { spawnMole } from "./moles";
import type { Find, GameEvent } from "./state";
import { aSlug, QUIET_NIGHT, testWorld } from "./testWorld";

const PING: GameEvent = { type: "pinged", slot: 0, kind: "place", id: null, x: 1, z: 1 };
const NEW: readonly GameEvent[] = [
  { type: "swung", slot: 1, angle: 0, x: 1, z: 1 },
  { type: "rareDropped", drop: "wobbler", x: 1, z: 1 },
  { type: "rareFound", slot: 1, drop: "wobbler", level: 1, left: false, x: 1, z: 1 },
  { type: "rareFound", slot: 0, drop: "ribbonCrate", thing: "chickenSuit", left: true, x: 1, z: 1 },
];
const BRANCH: Find = { id: 1, kind: "branch", crop: "carrot", x: 2, z: 2 };
const DROPS: readonly Find[] = [{ ...BRANCH, id: 2, kind: "wobbler" }, { ...BRANCH, id: 3, kind: "ribbonCrate" }];

test("a client from before phase 16 is told of no event it has no sound for, and of every other in its order", () => {
  const told = forOlder({ tick: 4, events: [NEW[0], PING, ...NEW.slice(1), PING].flatMap((each) => each ?? []) });

  expect(told.events).toEqual([PING, PING]);
  expect(told.tick).toBe(4);
});

test("nor of a drop, which it would draw as a seedling: not in a snapshot and not in the welcome", () => {
  expect(forOlder({ tick: 4, finds: [...DROPS, BRANCH], findsGone: [3] })).toEqual({ tick: 4, finds: [BRANCH], findsGone: [3] });
  expect(forOlder({ finds: DROPS }).finds).toEqual([]);
});

test("what holds nothing new goes out as it is, the very same object", () => {
  const plain = { tick: 4, events: [PING], finds: [BRANCH] };
  const bare: { readonly tick: number; readonly events?: readonly GameEvent[] } = { tick: 5 };

  expect(forOlder(plain)).toBe(plain);
  expect(forOlder(bare)).toBe(bare);
});

const CLAP: GameEvent = { type: "rattled", turret: 7, crow: 9, x: 1, z: 1 };
const BOUGHT_NEW: GameEvent = { type: "boughtTech", slot: 0, tech: "boltThrower" };
const BOUGHT_OLD: GameEvent = { type: "boughtTech", slot: 0, tech: "turret" };
const FIRED: GameEvent = { type: "turretShot", turret: 7, make: "mortar", angle: 0, distance: 6, x: 1, z: 1 };

test("a client that knows phase 16 and not 17 keeps phase 16's events and drops, and is spared a rattle's clap and the purchase of a kind it cannot name", () => {
  const told = forOlder({ tick: 4, events: [...NEW, CLAP, BOUGHT_NEW, BOUGHT_OLD, FIRED, PING], finds: [...DROPS, BRANCH] }, 16);

  // A shot of a make it does not know it draws as a scarecrow's, which breaks nothing.
  expect(told.events).toEqual([...NEW, BOUGHT_OLD, FIRED, PING]);
  expect(told.finds).toEqual([...DROPS, BRANCH]);
});

test("a client of this build is told everything, in the very same object", () => {
  const all = { tick: 4, events: [...NEW, CLAP, BOUGHT_NEW, PING], finds: [...DROPS, BRANCH] };

  expect(forOlder(all, KNOWS)).toBe(all);
});

test("a client from before phase 16 is spared phase 17's as well", () => {
  expect(forOlder({ events: [CLAP, BOUGHT_NEW, BOUGHT_OLD, PING] }).events).toEqual([BOUGHT_OLD, PING]);
});

describe("a client that knows phase 17 and not phase 8, which was released after it", () => {
  const at = { x: 1, z: 1 };
  const blow = { id: 9, slot: 0, damage: 5, angle: 0, poise: 1, weak: false, armored: false, ...at } as const;
  const OF_NEW_PESTS: readonly GameEvent[] = (["mole", "harvester"] as const).flatMap((enemy): GameEvent[] => [
    { type: "hit", enemy, ...blow },
    { type: "killed", enemy, ...blow },
    { type: "staggered", enemy, id: 9, ...at },
    { type: "finish", slot: 0, enemy, id: 9, ...at },
    { type: "bleeding", enemy, id: 9, seconds: 2, ...at },
    { type: "tagged", enemy, id: 9, by: 0, seconds: 2, ...at },
    { type: "stuck", slot: 0, enemy, id: 9, seconds: 1, ...at },
  ]);
  const DUG: readonly GameEvent[] = [
    { type: "surfaced", id: 9, ...at },
    { type: "surfaced", id: 9, by: 1, ...at },
    { type: "gnawed", id: 9, ...at },
    { type: "burrowed", id: 9, ...at },
    { type: "thrownOff", enemy: "mole", id: 9, tile: 3 },
    { type: "thrownOff", enemy: "harvester", id: 9, tile: 3 },
    { type: "goldenSeed", crop: "carrot", ...at },
    { type: "sackBurst", material: "slime", ...at },
  ];
  const DIG: GameEvent = { type: "nightKind", kind: "dig", from: ["north"] };
  const OLD: readonly GameEvent[] = [{ type: "killed", enemy: "slug", ...blow }, CLAP, BOUGHT_NEW, { type: "nightKind", kind: "raid", from: ["north"] }, PING];

  test("hears of no blow to a pest it has no picture and no sound for, nor of a golden seed, and of all the rest in its order", () => {
    const all = { tick: 4, events: [...OF_NEW_PESTS, ...DUG, DIG, ...OLD] };

    expect(forOlder(all, 17).events).toEqual(OLD);
    expect(forOlder(all, KNOWS)).toBe(all);
  });

  test("hears of no mushroom thrown or taken along, and sees one that lies there as the kind it knows", () => {
    const tossed: GameEvent = { type: "tossed", slot: 0, x: 1, z: 1, to: { x: 5, z: 1 } };
    const thrown: Find = { ...BRANCH, kind: "mushrooms", lands: 40 };
    const all = { tick: 4, events: [tossed, { type: "pocketed", slot: 1, x: 5, z: 1 } as const, PING], finds: [thrown] };

    expect(forOlder(all, 17)).toEqual({ tick: 4, events: [PING], finds: [thrown] });
    expect(forOlder(all, KNOWS)).toBe(all);
  });

  const digging = testWorld({ farm: { ...QUIET_NIGHT, tonight: { kind: "dig", waves: [{ from: ["north"], slugs: ["shy"], crows: 0, after: 0 }], next: 0, countdown: 9 } } });

  test("reads a dig night under a name it has, in the welcome and in every header", () => {
    const later = { ...digging, farm: { ...digging.farm, money: digging.farm.money + 1 } };
    const news = diff(digging, later, 2);
    if (!news) throw new Error("nothing to tell");

    expect(forOlder(viewOf(digging, 1), 17).night).toMatchObject({ kind: "swarm", waves: 1 });
    expect(forOlder(news, 17).header).toMatchObject({ night: { kind: "swarm" }, money: later.farm.money });
    expect(forOlder(viewOf(digging, 1), KNOWS).night?.kind).toBe("dig");
    expect(news.header?.night?.kind).toBe("dig");
  });

  test("reads the new pests at dusk too, since its line says whatever words it is sent", () => {
    const dusk = { ...digging, farm: { ...digging.farm, phase: "dusk" as const, tonight: { kind: "raid" as const, waves: [{ from: ["north" as const], slugs: [], crows: 0, after: 0, loners: ["mole" as const, "bloated" as const] }], next: 0, countdown: 9 } } };

    // The line of phase 17 is this one, word for word.
    expect(waveLine("dusk", forOlder(viewOf(dusk, 1), 17).night)?.from).toBe("From the north: moles and bloated slugs");
  });

  test("passes over the bodies it does not know: what it keeps of a night with them is what it keeps of one without", () => {
    const { moles: _m, harvesters: _h, ...known } = viewOf(digging, 1);
    const withBodies = { ...digging, farm: spawnHarvester(spawnMole(digging.farm, at), at) };
    const moved = { ...withBodies, farm: { ...withBodies.farm, moles: withBodies.farm.moles.map((mole) => ({ ...mole, x: 2 })) } };
    const [came, went] = [diff(digging, withBodies, 2), diff(withBodies, moved, 3)];
    if (!came || !went) throw new Error("nothing to tell");
    const start = { ...known, moles: [], harvesters: [] };

    const seen = [came, went].reduce<View>((view, news) => {
      const { moles: _moles, harvesters: _harvesters, ...rest } = forOlder(news, 17);
      return applySnapshot(view, rest);
    }, start);

    expect(seen).toEqual({ ...start, tick: 3 });
  });

  test("hears nothing of a swell and a burst it has no sound for, and sees a bloated slug as one that rears up", () => {
    const BURST: readonly GameEvent[] = [{ type: "bloating", id: 9, seconds: 1.2, ...at }, { type: "popped", id: 9, ...at }, { type: "popped", id: 9, swelled: true, ...at }];
    const bloated = { ...swollen(aSlug({ id: 9 })), act: "windup" as const };
    const before = testWorld({ farm: QUIET_NIGHT });
    const news = diff(before, { ...before, farm: { ...before.farm, slugs: [bloated] }, events: [...BURST, PING] }, 2);
    if (!news) throw new Error("nothing to tell");

    const told = forOlder(news, 17);

    expect(told.events).toEqual([PING]);
    expect(applySnapshot(viewOf(before, 1), told).slugs).toEqual([bloated]);
    // All its picture asks of a slug's act, and its sounds of an event.
    expect(slugPose(bloated.act, 0.5, 0).rear).toBeGreaterThan(0);
    expect(forOlder({ events: BURST }, KNOWS).events).toEqual(BURST);
  });
});

/** Every event phase 17's own code has a sound, a picture or a line for, as its state.ts lists them. */
type KnownIn17 =
  "bellRung" | "bleeding" | "blocked" | "bought" | "boughtBlueprint" | "boughtGear" | "boughtLand" | "boughtTech" | "broken" | "burnt" | "burst" | "called" |
  "chopped" | "chosenOrder" | "clearedTile" | "composted" | "cooking" | "crafted" | "crashed" | "delivered" | "dived" | "done" | "downed" | "dropped" | "eaten" |
  "empty" | "escaped" | "fed" | "finish" | "fitted" | "found" | "gained" | "gifted" | "glued" | "harvested" | "hit" | "hurt" | "interrupted" | "jammed" | "killed" |
  "lunged" | "madeGadget" | "marked" | "nightKind" | "perfectDodge" | "pickedUp" | "pinged" | "placed" | "planted" | "pricked" | "puffed" | "raised" |
  "rareDropped" | "rareFound" | "rattled" | "refilled" | "repaired" | "revived" | "ricochet" | "rolled" | "scraped" | "shot" | "slammed" | "sown" | "splashed" |
  "sprinkled" | "staggered" | "stole" | "stuck" | "swelled" | "swung" | "tagged" | "taken" | "thrown" | "thrownOff" | "turretShot" | "uprooted" | "vanArrived" |
  "vanLeft" | "watered" | "waveCame" | "waveComing" | "windup" | "wore";
type NewSince17 = Exclude<GameEvent["type"], KnownIn17>;

test("a client of phase 17 is spared every event it has no name for, and one of this build none", () => {
  const at = { x: 1, z: 1 };
  // The type asks for a line for each new event, so none can be added and forgotten here.
  const BY_TYPE: { readonly [T in NewSince17]: GameEvent & { readonly type: T } } = {
    surfaced: { type: "surfaced", id: 9, ...at },
    gnawed: { type: "gnawed", id: 9, ...at },
    burrowed: { type: "burrowed", id: 9, ...at },
    goldenSeed: { type: "goldenSeed", crop: "carrot", ...at },
    sackBurst: { type: "sackBurst", material: "slime", ...at },
    tossed: { type: "tossed", slot: 0, to: at, ...at },
    pocketed: { type: "pocketed", slot: 0, ...at },
    bloating: { type: "bloating", id: 9, seconds: 1.2, ...at },
    popped: { type: "popped", id: 9, ...at },
  };
  const all = { events: [...Object.values(BY_TYPE), PING] };

  for (const knows of [0, 16, 17]) expect(forOlder(all, knows).events).toEqual([PING]);
  expect(forOlder(all, KNOWS)).toBe(all);
});
