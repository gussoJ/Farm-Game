import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter, tileCenter } from "./field";
import { isInside } from "./movement";
import { stepWorld } from "./simulation";
import { type Buildable, distance, type Farm, type Player, type World, NO_TECH } from "./state";
import { freeSpot, inStock, solidsOf } from "./structures";
import { aCrow, aSlug, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { GRID, KITCHEN, PLAYER_RADIUS, SLUG, TICK_HZ, TILE_SIZE, TURRET, WALL, WELL } from "./tuning";

const squareOn = (x: number, z: number) => {
  const square = squareAt({ x, z });
  if (square === null) throw new Error("not on the grid");
  return square;
};
/** Free ground behind the field. */
const SQUARE = squareOn(0, -3);
const spot = squareCenter(SQUARE);
const beside = { x: spot.x + TILE_SIZE, z: spot.z };
const away = { x: 11, z: 11 };
const owning: Partial<Farm> = { walls: 2, tech: { ...NO_TECH, sprinkler: 2, turret: 2 } };
const place = (item: Buildable, square = SQUARE) => ({ type: "place", item, square }) as const;
const builder = (farm: Partial<Farm> = {}, one: Partial<Player> = {}) =>
  testWorld({ farm: { ...owning, ...farm }, one: { ...beside, ...one }, two: away });

describe("building", () => {
  test.each(["wall", "turret"] as const)("a %s goes from stock onto a free square", (item) => {
    const before = builder();

    const after = applyAction(before, 0, place(item));

    expect(after.farm.structures).toMatchObject([{ kind: item, square: SQUARE, hp: item === "wall" ? WALL.hp : 0 }]);
    expect(inStock(after.farm, item)).toBe(1);
    expect(after.events).toEqual([{ type: "placed", slot: 0, item, square: SQUARE }]);
  });

  test.each(["wall", "turret"] as const)("a %s never goes on a thornbush, just as a thornbush never goes under one", (item) => {
    const thorns = [{ id: 50, square: SQUARE, grown: 2, uses: 5 }];

    expect(applyAction(builder({ thorns }), 0, place(item)).farm.structures).toEqual([]);
  });

  test("a sprinkler goes on soil, and everything else next to it", () => {
    const soil = squareOn(tileCenter(12).x, tileCenter(12).z);

    expect(applyAction(builder(), 0, place("sprinkler", soil)).farm.structures).toHaveLength(1);
    expect(applyAction(builder(), 0, place("wall", soil)).farm.structures).toEqual([]);
    expect(applyAction(builder(), 0, place("turret", soil)).farm.structures).toEqual([]);
    expect(applyAction(builder(), 0, place("sprinkler")).farm.structures).toEqual([]);
  });

  test.each<[string, World, number?]>([
    ["none are left", builder({ walls: 0 })],
    ["the square is taken", builder({ structures: [aStructure({ square: SQUARE, kind: "turret" })] })],
    ["it is out of reach", builder({}, away)],
    ["someone stands there", testWorld({ farm: owning, one: beside, two: spot })],
    ["the player's own foot is on it", builder({}, { x: spot.x + TILE_SIZE / 2 + PLAYER_RADIUS - 0.01, z: spot.z })],
    ["the well is there", builder({}, { x: WELL.x + 2, z: WELL.z }), squareOn(WELL.x, WELL.z)],
    ["the kitchen is there", builder({}, { x: KITCHEN.board.x, z: KITCHEN.board.z + 1 }), squareOn(KITCHEN.board.x, KITCHEN.board.z)],
    ["it is morning", builder({ phase: "morning" })],
    ["the player is downed", builder({}, { hp: 0 })],
    ["the square does not exist", builder(), GRID.columns * GRID.rows],
    ["the square is no number", builder(), NaN],
    ["the well is less than a meter away", builder({}, { x: WELL.x + 2, z: WELL.z }), squareOn(WELL.x + 1.9, WELL.z)],
    ["it is outside the fence", builder({}, { x: 17.9, z: 0 }), squareOn(19.5, 0)],
  ])("nothing is built when %s", (_why, before, square = SQUARE) => {
    expect(applyAction(before, 0, place("wall", square))).toBe(before);
  });

  test.each([60, 200])("one more wall goes up when %i stand already: none is refused for its number", (standing) => {
    const before = builder({ structures: Array.from({ length: standing }, (_, index) => aStructure({ id: 100 + index, square: index })) });

    expect(applyAction(before, 0, place("wall")).farm.structures).toHaveLength(standing + 1);
  });

  test.each(["turret", "sprinkler"] as const)("the thirtieth %s goes from stock onto its square as the first did", (item) => {
    const square = item === "sprinkler" ? squareOn(tileCenter(12).x, tileCenter(12).z) : SQUARE;
    const at = squareCenter(square);
    const standing = Array.from({ length: 29 }, (_, index) => aStructure({ id: 100 + index, kind: item, square: index }));
    const before = testWorld({ farm: { tech: { ...NO_TECH, [item]: 30 }, structures: standing }, one: { x: at.x + TILE_SIZE, z: at.z }, two: away });

    const after = applyAction(before, 0, place(item, square));

    expect(after.farm.structures).toHaveLength(30);
    expect(inStock(after.farm, item)).toBe(0);
  });

  test("a wall can be put up in the middle of a night, a turret cannot", () => {
    const night = builder(QUIET_NIGHT);

    expect(applyAction(night, 0, place("wall")).farm.structures).toHaveLength(1);
    expect(applyAction(night, 0, place("turret"))).toBe(night);
  });

  test("a turret or sprinkler can be picked up by day and put somewhere else", () => {
    const built = applyAction(builder(), 0, place("turret"));

    const lifted = applyAction(built, 0, { type: "pickUp", square: SQUARE });

    expect(lifted.farm.structures).toEqual([]);
    expect(inStock(lifted.farm, "turret")).toBe(2);
    expect(lifted.events.at(-1)).toEqual({ type: "pickedUp", slot: 0, item: "turret", square: SQUARE });

    const night = { ...built, farm: { ...built.farm, ...QUIET_NIGHT } };
    expect(applyAction(night, 0, { type: "pickUp", square: SQUARE })).toBe(night);
  });

  test("a whole wall goes back in stock, a damaged one falls apart", () => {
    const withWall = (hp: number) => builder({ ...QUIET_NIGHT, structures: [aStructure({ square: SQUARE, hp })] });
    const pickUp = { type: "pickUp", square: SQUARE } as const;

    expect(applyAction(withWall(WALL.hp), 0, pickUp).farm).toMatchObject({ walls: 3, structures: [] });
    expect(applyAction(withWall(WALL.hp - 1), 0, pickUp).farm).toMatchObject({ walls: 2, structures: [] });
    const empty = builder();
    expect(applyAction(empty, 0, pickUp)).toBe(empty);
  });

  test.each([
    ["wall", TILE_SIZE / 2],
    ["turret", TURRET.halfWidth],
  ] as const)("a %s stops players", (kind, half) => {
    const start = builder({ structures: [aStructure({ kind, square: SQUARE })] });

    const after = run(applyAction(start, 0, { type: "move", x: -1, z: 0, seq: 1 }), 2);

    expect(playerIn(after, 0).x).toBeCloseTo(spot.x + half + PLAYER_RADIUS, 2);
  });

  test("a player walled in on every side can always pull a wall down", () => {
    const around = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => squareOn(spot.x + dx * TILE_SIZE, spot.z + dz * TILE_SIZE)));
    const ring = around.filter((square) => square !== SQUARE).map((square, index) => aStructure({ id: 20 + index, square, hp: 50 }));
    const trapped = builder({ ...QUIET_NIGHT, structures: ring }, spot);

    const freed = applyAction(trapped, 0, { type: "pickUp", square: squareOn(spot.x, spot.z - TILE_SIZE) });
    const out = run(applyAction(freed, 0, { type: "move", x: 0, z: -1, seq: 1 }), 1);

    expect(playerIn(run(applyAction(trapped, 0, { type: "move", x: 0, z: -1, seq: 1 }), 1), 0).z).toBeGreaterThan(spot.z - TILE_SIZE);
    expect(playerIn(out, 0).z).toBeLessThan(spot.z - TILE_SIZE);
  });
});

describe("repairing a wall", () => {
  const hold = { type: "interact", down: true, tile: null, dish: null } as const;
  const damaged = (hp: number, seeds: number) =>
    builder({ ...QUIET_NIGHT, structures: [aStructure({ square: SQUARE, hp })], byproducts: { carrot: 9, tomato: 9, pumpkin: seeds, mushroom: 0 } });

  test("uses one pumpkin seed at a time for as long as interact is held", () => {
    const after = run(applyAction(damaged(50, 10), 0, hold), 2 * WALL.repairSeconds + 0.1);

    expect(after.farm.structures[0]?.hp).toBe(50 + 2 * WALL.repairHp);
    expect(after.farm.byproducts).toEqual({ carrot: 9, tomato: 9, pumpkin: 8, mushroom: 0 });
    expect(after.events.filter((event) => event.type === "repaired")).toHaveLength(2);
  });

  test("stops when the wall is whole, the seeds run out, or the key is let go", () => {
    const whole = run(applyAction(damaged(WALL.hp - 1, 10), 0, hold), 3);
    expect(whole.farm).toMatchObject({ structures: [{ hp: WALL.hp }], byproducts: { pumpkin: 9, mushroom: 0 } });
    expect(playerIn(whole, 0).repairing).toBeNull();

    const out = run(applyAction(damaged(10, 1), 0, hold), 3);
    expect(out.farm).toMatchObject({ structures: [{ hp: 10 + WALL.repairHp }], byproducts: { pumpkin: 0, mushroom: 0 } });

    const released = applyAction(run(applyAction(damaged(10, 5), 0, hold), 0.3), 0, { ...hold, down: false });
    expect(run(released, 1).farm.structures[0]?.hp).toBe(10);
  });

  test("the second seat mends with its own pumpkin seeds", () => {
    const base = damaged(50, 0);
    const second = { ...base.farm.second, byproducts: { carrot: 0, tomato: 0, pumpkin: 3, mushroom: 0 } };
    const world = { ...base, farm: { ...base.farm, second }, players: base.players.map((each) => ({ ...each, ...beside })) };

    const after = run(applyAction(world, 1, hold), WALL.repairSeconds + 0.1);

    expect(after.farm.structures[0]?.hp).toBe(50 + WALL.repairHp);
    expect(after.farm.second.byproducts.pumpkin).toBe(2);
    expect(after.farm.byproducts).toBe(world.farm.byproducts);
  });

  test("pressing again does not start the count over", () => {
    let now = damaged(50, 10);
    for (let tick = 0; tick < TICK_HZ; tick += 1) now = run(applyAction(now, 0, hold), 1 / TICK_HZ);

    expect(now.farm.structures[0]?.hp).toBeGreaterThan(50);
  });

  test("does nothing for a wall that is whole, or without pumpkin seeds", () => {
    for (const before of [damaged(WALL.hp, 5), damaged(50, 0)]) {
      expect(applyAction(before, 0, hold)).toBe(before);
    }
  });
});

describe("a wall in a slug's way", () => {
  const planted = testWorld().farm.tiles.map((tile, index) => (index === 2 ? { ...tile, crop: "carrot" as const } : tile));
  const target = tileCenter(2);
  const wallSquare = squareOn(target.x, target.z - TILE_SIZE);
  const slug = aSlug({ x: target.x, z: target.z - 2 * TILE_SIZE - 0.5 });
  const siege = (walls: Farm["structures"], slugs = [slug]) =>
    testWorld({ farm: { ...QUIET_NIGHT, tiles: planted, structures: walls, slugs }, one: away, two: away });

  test("holds it up until it has chewed through, and then it goes on", () => {
    const wall = aStructure({ square: wallSquare });
    const chewing = run(siege([wall]), 5);
    expect(chewing.farm.structures[0]?.hp).toBeLessThan(WALL.hp);
    expect(chewing.farm.slugs[0]?.z).toBeLessThan(squareCenter(wallSquare).z - TILE_SIZE / 2 - SLUG.clearance + 0.05);

    const through = run(chewing, WALL.hp / WALL.chewDamage + (3 * TILE_SIZE) / SLUG.speed + SLUG.eatSeconds);
    expect(through.farm.structures).toEqual([]);
    expect(through.events).toContainEqual({ type: "broken", square: wallSquare });
    expect(through.farm.report.eaten).toBe(1);
  });

  test("falls faster to two slugs than to one", () => {
    const left = (count: number) => {
      const slugs = Array.from({ length: count }, (_, index) => ({ ...slug, id: 10 + index }));
      return run(siege([aStructure({ square: wallSquare })], slugs), 6).farm.structures[0]?.hp ?? 0;
    };

    expect(left(2)).toBeLessThan(left(1));
  });

  test("built right on top of a slug does not hold it forever", () => {
    const on = { ...slug, ...squareCenter(wallSquare) };

    expect(run(siege([aStructure({ square: wallSquare })], [on]), 40).farm.report.eaten).toBe(1);
  });

  test("means nothing to a crow", () => {
    const crow = aCrow({ x: target.x, z: -11 });
    const start = testWorld({
      farm: { ...QUIET_NIGHT, tiles: planted, structures: [aStructure({ square: wallSquare })], crows: [crow] },
      one: away,
      two: away,
    });

    const after = run(start, 15);

    expect(after.events).toContainEqual(expect.objectContaining({ type: "stole" }));
    expect(after.farm).toMatchObject({ structures: [{ hp: WALL.hp }] });
  });
});

describe("the Scarecrow Turret", () => {
  const post = { kind: "turret", square: SQUARE } as const;
  const guarded = (farm: Partial<Farm>) =>
    testWorld({ farm: { ...QUIET_NIGHT, structures: [aStructure(post)], ...farm }, one: away, two: away });

  test("shoots the nearest slug in range, again and again, without ammo", () => {
    const slugs = [aSlug({ id: 10, x: spot.x - 3, z: spot.z, slowed: 60 }), aSlug({ id: 11, x: spot.x + 4.5, z: spot.z, slowed: 60 })];

    const after = run(guarded({ slugs }), 2.5 * TURRET.cooldown);

    const hits = after.events.filter((event) => event.type === "hit");
    expect(hits.length).toBeGreaterThanOrEqual(2);
    for (const hit of hits) expect(hit).toMatchObject({ enemy: "slug", id: 10, slot: null, damage: TURRET.damage });
    expect(after.farm.byproducts).toEqual(guarded({}).farm.byproducts);
  });

  test("leaves slugs alone that are too far away", () => {
    const far = aSlug({ x: spot.x, z: spot.z - TURRET.range - 1, slowed: 60 });

    expect(run(guarded({ slugs: [far] }), 1).events).toEqual([]);
  });

  test("never hits a crow, not even one in front of a slug", () => {
    const crows = [aCrow({ x: spot.x + 2, z: spot.z, act: "leave", full: true, slowed: 9 })];
    expect(run(guarded({ crows }), 1).events).toEqual([]);

    const slugs = [aSlug({ id: 10, x: spot.x + 4, z: spot.z, slowed: 60 })];
    const after = run(guarded({ crows, slugs }), 0.6);
    expect(after.events.filter((event) => event.type === "hit")).toMatchObject([{ enemy: "slug" }]);
  });
});

describe("a slug with a turret in its way", () => {
  const tiles = testWorld().farm.tiles.map((tile, index) => (index === 2 ? { ...tile, crop: "carrot" as const } : tile));
  const goal = tileCenter(2);
  /** On the straight line from the slug to the only crop. */
  const square = squareOn(goal.x, goal.z - 3 * TILE_SIZE);
  const post = squareCenter(square);
  const crawling = (structures: Farm["structures"], x = post.x) =>
    testWorld({ farm: { ...QUIET_NIGHT, tiles, structures, slugs: [aSlug({ x, z: post.z - 3, hp: 1e6 })] }, one: away, two: away });

  test.each([0, 0.2, -0.5])("goes around it and still gets its crop, %s meters off the middle", (offset) => {
    const turret = aStructure({ kind: "turret", square });
    let world = crawling([turret], post.x + offset);
    let closest = Infinity;
    // Every turret hit breaks off its meal for a moment, so it needs a while.
    for (let tick = 0; tick < 40 * TICK_HZ; tick += 1) {
      world = stepWorld(world, 1 / TICK_HZ);
      for (const slug of world.farm.slugs) closest = Math.min(closest, distance(slug, post));
    }

    expect(closest).toBeGreaterThan(TURRET.halfWidth + SLUG.clearance - 0.05);
    expect(world.farm.report.eaten).toBe(1);
  });

  test("squeezes through where there is no room to go around", () => {
    const row = [square - 1, square, square + 1].map((each, index) => aStructure({ id: 50 + index, kind: "turret", square: each }));

    expect(run(crawling(row), 40).farm.report.eaten).toBe(1);
  });
});

describe("a free spot for someone who joins", () => {
  const spawn = { x: -1.5, z: -2.5 };
  const wallAt = (square: number, id: number) => aStructure({ id, kind: "wall", square });

  test("is where they were, if nothing stands there", () => {
    expect(freeSpot({ structures: [] }, spawn)).toBe(spawn);
  });

  test("is close by and clear of every wall, if someone built on it", () => {
    const square = squareAt(spawn);
    if (square === null) throw new Error("no square there");
    const structures = [square, square + 1, square - 1].map(wallAt);

    const spot = freeSpot({ structures }, spawn);

    expect(solidsOf({ structures }).some((box) => isInside(spot, box, PLAYER_RADIUS))).toBe(false);
    expect(distance(spot, spawn)).toBeLessThan(TILE_SIZE * 2.5);
  });

  test("is never on top of the partner already there", () => {
    const square = squareAt(spawn);
    if (square === null) throw new Error("no square there");
    const structures = [wallAt(square, 1)];
    const partner = freeSpot({ structures }, spawn);

    const spot = freeSpot({ structures }, spawn, [partner]);

    expect(distance(spot, partner)).toBeGreaterThanOrEqual(PLAYER_RADIUS * 2);
  });
});
