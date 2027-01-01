// Whatever deals with turrets deals with every make: docs/PHASE17.md, section 3. A make stands as a turret, as a shell wall stands as a wall.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { NEW_BOOK } from "./book";
import { count, ownedFirsts } from "./counting";
import { squareAt, squareCenter, tileCenter } from "./field";
import { upgradeFarm } from "./migrate";
import { isInside } from "./movement";
import { parseClientMessage } from "./protocol";
import { SAVED_IN_P16 } from "./savedInP16";
import { type Farm, type GameEvent, NO_TECH, type Player, type World } from "./state";
import { aroundTurret, boxOf, canBuildNow, inStock, itemOf, solidsOf } from "./structures";
import { aBeetle, aSlug, aSpitter, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { PLAYER_RADIUS, SLUG, SPITTER, TILE_SIZE, TURRET } from "./tuning";
import { makeOf, TURRET_GUNS, TURRET_ITEMS, type TurretMake } from "./turrets";

const MAKES: readonly TurretMake[] = ["scarecrow", "mortar", "bolt", "rattle"];
const NEW_MAKES = ["mortar", "bolt", "rattle"] as const;
const ITEMS = MAKES.map((make) => TURRET_ITEMS[make]);
const SQUARE = squareAt({ x: 0, z: -3 }) ?? -1;
const spot = squareCenter(SQUARE);
const beside = { x: spot.x + TILE_SIZE, z: spot.z };
const away = { x: 11, z: 11 };
/** A farm with two of every make in stock. */
const owning: Partial<Farm> = { tech: { ...NO_TECH, turret: 2, mortarTurret: 2, boltThrower: 2, crowRattle: 2 } };
const builder = (farm: Partial<Farm> = {}, one: Partial<Player> = {}): World => testWorld({ farm: { ...owning, ...farm }, one: { ...beside, ...one }, two: away });
const place = (make: TurretMake, square = SQUARE) => ({ type: "place", item: TURRET_ITEMS[make], square }) as const;
const standing = (make: TurretMake, square = SQUARE, id = 3) => aStructure({ id, kind: "turret", hp: 0, square, ...(make !== "scarecrow" && { make }) });
const ofType = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

test("each make is held, bought and counted under one name of its own", () => {
  expect(TURRET_ITEMS).toEqual({ scarecrow: "turret", mortar: "mortarTurret", bolt: "boltThrower", rattle: "crowRattle" });
  expect(MAKES.map((make) => itemOf(standing(make)))).toEqual(ITEMS);
});

describe.each(MAKES)("a %s turret", (make) => {
  const item = TURRET_ITEMS[make];

  test("goes from stock onto a free square, where it stands as a turret of its make", () => {
    const after = applyAction(builder(), 0, place(make));

    const [built] = after.farm.structures;
    expect(built).toMatchObject({ kind: "turret", square: SQUARE, hp: 0, cooldown: 0 });
    expect(built && makeOf(built)).toBe(make);
    expect(built && "make" in built).toBe(make !== "scarecrow");
    expect(inStock(after.farm, item)).toBe(1);
    expect(after.events).toEqual([{ type: "placed", slot: 0, item, square: SQUARE }]);
  });

  test("takes only its own make from stock, and none is set down when none is left", () => {
    const built = applyAction(builder(), 0, place(make));
    const none = builder({ tech: { ...NO_TECH, turret: 2, mortarTurret: 2, boltThrower: 2, crowRattle: 2, [item]: 0 } });

    expect(ITEMS.filter((each) => each !== item).map((each) => inStock(built.farm, each))).toEqual([2, 2, 2]);
    expect(applyAction(none, 0, place(make))).toBe(none);
  });

  test("is set down by day and at dusk, never at night or in the morning, and never on soil or a thornbush", () => {
    const soil = squareAt(tileCenter(12)) ?? -1;
    const night = builder(QUIET_NIGHT);

    expect((["day", "dusk", "night", "morning"] as const).map((phase) => canBuildNow({ ...builder().farm, phase }, item))).toEqual([true, true, false, false]);
    expect(applyAction(night, 0, place(make))).toBe(night);
    expect(applyAction(builder(), 0, place(make, soil)).farm.structures).toEqual([]);
    expect(applyAction(builder({ thorns: [{ id: 50, square: SQUARE, grown: 2, uses: 5 }] }), 0, place(make)).farm.structures).toEqual([]);
  });

  test("is picked up by day, goes back in stock, and is set down somewhere else as the same make", () => {
    const built = applyAction(builder(), 0, place(make));
    const next = squareAt({ x: spot.x, z: spot.z - TILE_SIZE }) ?? -1;

    const lifted = applyAction(built, 0, { type: "pickUp", square: SQUARE });
    const moved = applyAction(lifted, 0, place(make, next));

    expect(lifted.farm.structures).toEqual([]);
    expect(inStock(lifted.farm, item)).toBe(2);
    expect(lifted.events.at(-1)).toEqual({ type: "pickedUp", slot: 0, item, square: SQUARE });
    expect(moved.farm.structures.map((each) => [each.square, makeOf(each)])).toEqual([[next, make]]);
    const night = { ...built, farm: { ...built.farm, ...QUIET_NIGHT } };
    expect(applyAction(night, 0, { type: "pickUp", square: SQUARE })).toBe(night);
  });

  test("stops players at its post and can never shut one in, as a wall could", () => {
    const start = builder({ structures: [standing(make)] });

    const after = run(applyAction(start, 0, { type: "move", x: -1, z: 0, seq: 1 }), 2);

    expect(playerIn(after, 0).x).toBeCloseTo(spot.x + TURRET.halfWidth + PLAYER_RADIUS, 2);
    expect(solidsOf(start.farm).filter((box) => box.x === spot.x && box.z === spot.z)).toEqual([{ ...spot, halfWidth: TURRET.halfWidth, halfDepth: TURRET.halfWidth, wall: false }]);
  });

  test("is walked round by a slug on its way to a crop", () => {
    const tiles = testWorld().farm.tiles.map((tile, index) => (index === 2 ? { ...tile, crop: "carrot" as const } : tile));
    const goal = tileCenter(2);
    const square = squareAt({ x: goal.x, z: goal.z - 3 * TILE_SIZE }) ?? -1;
    const post = squareCenter(square);
    const from = { x: post.x + 0.1, z: post.z - TURRET.halfWidth - SLUG.clearance - 0.05 };
    const to = { x: from.x, z: from.z + 0.2 };
    const farm = { structures: [standing(make, square)] };

    const step = aroundTurret(farm, from, to, goal);

    expect(Math.hypot(to.x - post.x, to.z - post.z)).toBeLessThan(TURRET.halfWidth + SLUG.clearance);
    expect(Math.hypot(step.x - post.x, step.z - post.z)).toBeGreaterThanOrEqual(TURRET.halfWidth + SLUG.clearance - 0.06);
    let world = testWorld({ farm: { ...QUIET_NIGHT, tiles, ...farm, slugs: [aSlug({ x: post.x, z: post.z - 3, hp: 1e6, maxHp: 1e6 })] }, one: away, two: away });
    world = run(world, 60);
    expect(world.farm.report.eaten).toBe(1);
    expect(world.farm.slugs.every((slug) => !isInside(slug, boxOf(standing(make, square)), 0))).toBe(true);
  });

  test("is stopped by a spitter's glob for as long as any turret, and says so", () => {
    const square = squareAt({ x: -2, z: -6 }) ?? -1;
    const spitter = aSpitter({ x: -9, z: squareCenter(square).z, since: SPITTER.spitRest, hp: 1e6, maxHp: 1e6 });
    const start = testWorld({ farm: { ...QUIET_NIGHT, spitters: [spitter], structures: [standing(make, square)] }, one: { x: 30, z: 26 }, two: { x: 30, z: 26 } });

    const after = run(start, SPITTER.swellSeconds + SPITTER.flightSeconds + 0.2);

    expect(ofType(after, "jammed")).toEqual([{ type: "jammed", turret: 3 }]);
    expect(after.farm.structures[0]?.cooldown).toBeGreaterThan(SPITTER.jamSeconds - 0.5);
    expect(after.farm.structures[0]?.cooldown).toBeLessThanOrEqual(Math.max(SPITTER.jamSeconds, TURRET_GUNS[make].cooldown));
  });

  test("is knocked out of action by a beetle's charge for as long, says so as after a glob, and turns the beetle over", () => {
    const square = squareAt({ x: -2, z: -6 }) ?? -1;
    const beetle = aBeetle({ x: -5, z: squareCenter(square).z, act: "charge", angle: 0, hp: 1e6, maxHp: 1e6 });
    const start = testWorld({ farm: { ...QUIET_NIGHT, beetles: [beetle], structures: [standing(make, square)] }, one: { x: 30, z: 26 }, two: { x: 30, z: 26 } });

    const after = run(start, 0.5);

    expect(ofType(after, "crashed")).toEqual([expect.objectContaining({ id: beetle.id, flipped: true })]);
    // The wait itself is not sent, so this is all a screen hears of it.
    expect(ofType(after, "jammed")).toEqual([{ type: "jammed", turret: 3 }]);
    expect(after.farm.structures).toHaveLength(1);
    expect(after.farm.structures[0]?.cooldown).toBeGreaterThan(SPITTER.jamSeconds - 0.6);
  });

  test("is counted in the book under its own name, the day one is first set down", () => {
    const before = { ...builder().farm, day: 4 };
    const after = { ...before, structures: [standing(make, SQUARE, 11)] };

    const book = count(NEW_BOOK, [{ type: "placed", slot: 0, item, square: SQUARE }], before, after);

    expect(book.built).toEqual({ [item]: 1 });
    expect(book.firsts).toMatchObject({ [`built.${item}`]: 4 });
    expect(ownedFirsts(after)).toContain(`built.${item}`);
  });

  test("can be held and set down by a message from a client", () => {
    expect(parseClientMessage(JSON.stringify({ type: "tool", tool: item }))).toEqual({ type: "tool", tool: item });
    expect(parseClientMessage(JSON.stringify(place(make)))).toEqual(place(make));
  });
});

test("a rattle that has just clapped is not made ready sooner by a charge", () => {
  const square = squareAt({ x: -2, z: -6 }) ?? -1;
  const waiting = { ...standing("rattle", square), cooldown: TURRET_GUNS.rattle.cooldown };
  const beetle = aBeetle({ x: -5, z: squareCenter(square).z, act: "charge", angle: 0 });
  const start = testWorld({ farm: { ...QUIET_NIGHT, beetles: [beetle], structures: [waiting] }, one: { x: 30, z: 26 }, two: { x: 30, z: 26 } });

  const after = run(start, 0.5);

  expect(ofType(after, "crashed")).toHaveLength(1);
  expect(after.farm.structures[0]?.cooldown).toBeGreaterThan(SPITTER.jamSeconds);
});

test("a farm saved in phase 16, version 8, opens with every turret a scarecrow turret: none has a make", () => {
  const farm = upgradeFarm(SAVED_IN_P16);
  const turrets = farm.structures.filter(({ kind }) => kind === "turret");

  expect(turrets.length).toBeGreaterThan(0);
  expect(turrets.every((each) => !("make" in each) && makeOf(each) === "scarecrow")).toBe(true);
  expect(NEW_MAKES.map((make) => inStock(farm, TURRET_ITEMS[make]))).toEqual([0, 0, 0]);
  expect(inStock(farm, "turret")).toBe(farm.tech.turret - turrets.length);
});
