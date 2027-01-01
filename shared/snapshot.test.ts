import { describe, expect, test } from "vitest";
import { zoneOfTile } from "./world";
import { type Action, applyAction } from "./actions";
import { squareAt, tileCenter } from "./field";
import { encode } from "./protocol";
import { stepWorld } from "./simulation";
import { EMPTY_TREE, KNACKS, RANKS, type Tree } from "./skills";
import { applySnapshot, diff, viewOf } from "./snapshot";
import { distance, EMPTY_TILE, nearest, newFarm, newPlayer, type Night, NO_OUTFIT, seatFarm, type World, NO_TECH } from "./state";
import { aCrow, aSlug, aStructure, QUIET_NIGHT, testWorld } from "./testWorld";
import { DAY_SECONDS, DUSK_SECONDS, KITCHEN, NIGHT_SECONDS, SKILLS, SPITTER, TICK_HZ, WORKBENCH } from "./tuning";

const start: World = {
  farm: { ...newFarm(7), phase: "dusk", secondsLeft: DUSK_SECONDS, byproducts: { carrot: 500, tomato: 0, pumpkin: 0, mushroom: 0 } },
  players: [{ ...newPlayer(0, "One"), tool: "shooter" }, newPlayer(1, "Two")],
  shots: [],
  events: [],
};

/** What a client has, without the clock it runs itself and the turrets' waits it is never told. */
const shown = (view: ReturnType<typeof viewOf>) => ({ ...view, tick: 0, secondsLeft: 0, structures: view.structures.map((each) => ({ ...each, cooldown: 0 })) });
/** Everything a client can see. */
const visible = (world: World) => shown(viewOf(world, 0));

test("a quiet farm sends only the clock, and only once a second", () => {
  let world = start;
  let sent = 0;
  for (let tick = 1; tick <= 5 * TICK_HZ; tick += 1) {
    const next = stepWorld(world, 1 / TICK_HZ);
    const snapshot = diff(world, next, tick);
    if (snapshot) {
      sent += 1;
      expect(Object.keys(snapshot)).toEqual(["tick", "header"]);
    }
    world = next;
  }
  expect(sent).toBeGreaterThanOrEqual(4);
  expect(sent).toBeLessThanOrEqual(5);
});

test("a client that only gets the differences always matches the server, through a whole night", () => {
  let world = start;
  let view = viewOf(start, 0);
  const seen = new Set<string>();
  const ticks = (DUSK_SECONDS + NIGHT_SECONDS + 5) * TICK_HZ;
  const homeTiles = start.farm.tiles.filter((_, index) => zoneOfTile(index) === "home").length;

  for (let tick = 1; tick <= ticks; tick += 1) {
    const before = { ...world, events: [] };
    world = before;
    const tile = Math.floor(tick / 2) % homeTiles;
    // Player 1 hops between tiles planting and watering, and shoots at the nearest slug. Player 2 wanders.
    world = { ...world, players: world.players.map((each) => (each.slot === 0 ? { ...each, ...tileCenter(tile) } : each)) };
    world = applyAction(world, 0, tick % 2 ? { type: "use", tool: "seeds", tile, crop: "carrot" } : { type: "use", tool: "can", tile });
    const target = nearest(tileCenter(tile), world.farm.slugs);
    if (target) {
      const angle = Math.atan2(target.z - tileCenter(tile).z, target.x - tileCenter(tile).x);
      world = applyAction(world, 0, { type: "aim", angle, distance: 5 });
    }
    if (tick % 100 === 0) world = applyAction(world, 0, { type: "shoot", down: tick % 200 === 0 });
    if (tick % 40 === 0) world = applyAction(world, 1, { type: "move", x: tick % 80 ? 1 : -1, z: 0, seq: tick });
    world = stepWorld(world, 1 / TICK_HZ);

    for (const event of world.events) seen.add(event.type);
    const snapshot = diff(before, world, tick);
    if (snapshot) view = applySnapshot(view, snapshot);
    expect(shown(view)).toEqual(visible(world));
  }

  expect(world.farm.phase).toBe("morning");
  expect([...seen]).toEqual(expect.arrayContaining(["planted", "watered", "shot", "hit", "killed"]));
});

test("an enemy that only moved is sent as a few numbers, and the client counts its time in the act itself", () => {
  const before = testWorld({ farm: { ...QUIET_NIGHT, slugs: [aSlug({ x: -10, z: 9, slowed: 2 })], crows: [aCrow({ id: 2, x: -15, z: 0 })] }, one: { x: 11, z: -11 }, two: { x: 11, z: -11 } });
  const after = stepWorld(before, 1 / TICK_HZ);

  const snapshot = diff(before, after, 1);

  expect(snapshot).toMatchObject({ aged: 1 / TICK_HZ, moved: [expect.any(Array), expect.any(Array)] });
  expect(snapshot?.slugs).toBeUndefined();
  expect(snapshot?.crows).toBeUndefined();
  const view = applySnapshot(viewOf(before, 0), snapshot ?? { tick: 1 });
  expect(shown(view)).toEqual(visible(after));
});

test("a player who only walked sends only what changed, and joining sends them whole", () => {
  const before = applyAction(start, 0, { type: "move", x: 1, z: 0, seq: 1 });
  const after = stepWorld(before, 1 / TICK_HZ);

  const players = diff(before, after, 1)?.players ?? [];

  expect(players).toHaveLength(1);
  expect(Object.keys(players[0] ?? {}).sort()).toEqual(["moveTicks", "slot", "velocity", "x"].sort());
  const alone = { ...start, players: start.players.slice(0, 1) };
  expect(diff(alone, start, 1)?.players).toEqual([start.players[1]]);
});

test("a player leaving is part of the difference", () => {
  const after = { ...start, players: start.players.slice(0, 1) };
  const snapshot = diff(start, after, 1);

  expect(snapshot?.playersGone).toEqual([1]);
  expect(snapshot && applySnapshot(viewOf(start, 0), snapshot).players).toEqual(after.players);
});

test("a whole day of cooking reaches the client too, with stoves never more than a second behind", () => {
  const { board, stoves, crate } = KITCHEN;
  const kitchen = { x: (board.x + stoves[0].x) / 2, z: board.z + 0.9 };
  let world: World = {
    ...start,
    farm: { ...start.farm, phase: "day", secondsLeft: DAY_SECONDS, crops: { carrot: 40, tomato: 0, pumpkin: 0, mushroom: 0 } },
    players: [
      { ...newPlayer(0, "Cook"), ...kitchen },
      { ...newPlayer(1, "Runner"), x: stoves[0].x, z: stoves[0].z + 0.9 },
    ],
  };
  let view = viewOf(world, 0);
  const seen = new Set<string>();

  for (let tick = 1; tick <= (DAY_SECONDS + 1) * TICK_HZ; tick += 1) {
    const before = { ...world, events: [] };
    world = before;
    // The cook holds interact all day. The runner carries finished dishes between the stove and the crate.
    const hands = world.players[1]?.carrying;
    const spot = hands ? crate : stoves[0];
    world = { ...world, players: world.players.map((each) => (each.slot === 1 ? { ...each, x: spot.x, z: spot.z + 0.9 } : each)) };
    world = applyAction(world, 0, { type: "interact", down: true, tile: null, dish: "soup" });
    if (tick % 10 === 0) world = applyAction(world, 1, { type: "interact", down: true, tile: null, dish: null });
    world = stepWorld(world, 1 / TICK_HZ);

    for (const event of world.events) seen.add(event.type);
    const snapshot = diff(before, world, tick);
    if (snapshot) view = applySnapshot(view, snapshot);
    const lag = world.farm.stoves.map((pot, index) => (pot?.seconds ?? 0) - (view.stoves[index]?.seconds ?? 0));
    expect(Math.max(...lag)).toBeLessThanOrEqual(1.01);
    const clean = (each: typeof view) => ({ ...each, tick: 0, secondsLeft: 0, stoves: each.stoves.map((pot) => pot?.dish ?? null) });
    expect(clean(view)).toEqual(clean(viewOf(world, 0)));
  }

  expect([...seen]).toEqual(expect.arrayContaining(["chopped", "cooking", "done", "taken", "delivered", "vanArrived", "vanLeft"]));
  expect(world.farm.money).toBeGreaterThan(start.farm.money);
});

test("a defended night reaches the client too: weapons, walls, turrets, crows, repairs, rolls and pings", () => {
  const post = squareAt({ x: -5.6, z: -3 }) ?? 0;
  const wall = squareAt({ x: 0, z: -3 }) ?? 0;
  let world: World = {
    ...start,
    farm: {
      ...start.farm,
      day: 12,
      byproducts: { carrot: 500, tomato: 500, pumpkin: 500, mushroom: 0 },
      weapons: { crossbow: 2, mortar: 1, blunderbuss: 0 },
      second: { byproducts: { carrot: 500, tomato: 500, pumpkin: 500, mushroom: 0 }, weapons: { crossbow: 2, mortar: 1, blunderbuss: 0 }, bigCan: 1, outfit: NO_OUTFIT },
      tech: { ...NO_TECH, bigCan: 1, quickStove: 1, sprinkler: 1, turret: 2 },
      walls: 3,
      // Last night was a swarm, so tonight's slugs are not the kind that fall to one bolt.
      tonight: { kind: "swarm", waves: [], next: 1, countdown: 0 },
      tiles: start.farm.tiles.map((tile) => ({ ...tile, crop: "pumpkin" })),
      structures: [aStructure({ id: 900, square: wall, hp: 40 }), aStructure({ id: 901, kind: "turret", square: post, hp: 0 })],
    },
  };
  let view = viewOf(world, 0);
  const seen = new Set<string>();

  for (let tick = 1; tick <= (DUSK_SECONDS + NIGHT_SECONDS + 1) * TICK_HZ; tick += 1) {
    const before = { ...world, events: [] };
    world = before;
    // Player 1 stands in the field with a weapon in each hand, so to speak. Player 2 looks after the wall.
    const spot = { x: -1.5, z: -1.6 };
    world = { ...world, players: world.players.map((each) => ({ ...each, ...(each.slot === 0 ? spot : { x: 1.2, z: -1.6 }), hp: 100 })) };
    const target = nearest(spot, [...world.farm.slugs, ...world.farm.crows]);
    if (tick % 200 === 0) world = applyAction(world, 0, { type: "tool", tool: tick % 400 ? "mortar" : "crossbow" });
    if (target) {
      world = applyAction(world, 0, { type: "aim", angle: Math.atan2(target.z - spot.z, target.x - spot.x), distance: distance(spot, target) });
      world = applyAction(world, 0, { type: "shoot", down: tick % 10 !== 0 });
      world = applyAction(world, 0, { type: "ping", x: target.x, z: target.z });
    }
    if (tick % 300 === 0) world = applyAction(world, 1, { type: "roll", x: 1, z: 0, seq: tick });
    if (tick % 500 === 400) world = applyAction(world, 1, { type: "pickUp", square: wall });
    if (tick % 500 === 401) world = applyAction(world, 1, { type: "place", item: "wall", square: wall });
    world = applyAction(world, 1, { type: "interact", down: true, tile: null, dish: null });
    world = stepWorld(world, 1 / TICK_HZ);

    for (const event of world.events) seen.add(event.type);
    const snapshot = diff(before, world, tick);
    if (snapshot) view = applySnapshot(view, snapshot);
    expect(shown(view)).toEqual(visible(world));
  }

  expect(world.farm.phase).toBe("morning");
  const expected = ["shot", "burst", "turretShot", "hit", "killed", "pinged", "rolled", "pickedUp", "placed", "repaired"];
  expect([...seen]).toEqual(expect.arrayContaining(expected));
});

test("buying, crafting and sprinkling reach the client as well", () => {
  const morning: World = {
    ...start,
    farm: { ...start.farm, phase: "morning", secondsLeft: 0, money: 1000, crops: { carrot: 9, tomato: 9, pumpkin: 9, mushroom: 0 } },
    players: start.players.map((player) => ({ ...player, x: WORKBENCH.x, z: WORKBENCH.z + 1 })),
  };
  const actions: readonly Action[] = [
    { type: "buyTech", tech: "turret" },
    { type: "ready", ready: true },
    { type: "craft", recipe: "wall" },
    { type: "craft", recipe: "mortar" },
  ];
  let world = morning;
  let view = viewOf(world, 0);

  for (const action of actions) {
    const before = { ...world, events: [] };
    world = applyAction(applyAction(before, 0, action), 1, action);
    world = stepWorld(world, 1 / TICK_HZ);
    const snapshot = diff(before, world, 1);
    if (snapshot) view = applySnapshot(view, snapshot);
    expect(shown(view)).toEqual(visible(world));
  }

  // Each of the two made walls once.
  expect(view).toMatchObject({ tech: { turret: 2 }, walls: 2 * 3, weapons: { mortar: 1 }, phase: "day" });
});

test("tonight reaches the client as only what the screen says: the kind, its elite, the next wave, its way in, and whether it is close", () => {
  const wave = { from: ["west", "north"], slugs: ["greedy"], crows: 0, after: 30 } as const;
  const night = { kind: "pincer", waves: [wave, { ...wave, from: ["east"] }], next: 1, countdown: 2.5 } as const;
  const world = { ...start, farm: { ...start.farm, tonight: night } };

  expect(viewOf(world, 0).night).toEqual({ kind: "pincer", elite: null, waves: 2, next: 1, from: ["east"], ways: ["west", "north", "east"], warning: true, brings: [] });
  expect(viewOf({ ...world, farm: { ...world.farm, tonight: { ...night, countdown: 20 } } }, 0).night?.warning).toBe(false);
  expect(viewOf(start, 0).night).toBeNull();
  expect(viewOf({ ...world, farm: { ...world.farm, tonight: { ...night, elite: "ironback" } } }, 0).night?.elite).toBe("ironback");
});

test("a glob reaches the client once, and grows older there by itself, tick for tick", () => {
  const glob = { id: 9, kind: "glob", from: { x: 0, z: 0 }, to: { x: 4, z: 0 }, since: 0, seconds: 0.9, by: 3 } as const;
  const thrown = { ...start, farm: { ...start.farm, lobs: [glob] } };
  const later = { ...thrown, farm: { ...thrown.farm, lobs: [{ ...glob, since: 0.1 }] } };

  const first = diff(start, thrown, 1);
  const second = diff(thrown, later, 3);
  const seen = applySnapshot(applySnapshot(viewOf(start, 0), first ?? { tick: 1 }), second ?? { tick: 3 });

  expect(first?.lobs).toEqual([glob]);
  expect(second).toBeNull();
  expect(seen.lobs[0]?.since).toBeCloseTo(0.1);
});

test("a wave counting down sends no header until it is close", () => {
  const wave = { from: ["west"], slugs: ["greedy"], crows: 0, after: 30 } as const;
  const night = { kind: "swarm", waves: [wave], next: 0, countdown: 20 } as const;
  const before = { ...start, farm: { ...start.farm, secondsLeft: 50.5, tonight: night } };
  const later = (countdown: number) => ({ ...before, farm: { ...before.farm, secondsLeft: 50.4, tonight: { ...night, countdown } } });

  expect(diff(before, later(19.9), 1)).toBeNull();
  expect(diff(before, later(2.9), 1)?.header?.night?.warning).toBe(true);
});

test("mortar pulp is not sent again while it lies, only once when it dries", () => {
  const pulp = { id: 99, kind: "pulp" as const, radius: 2, seconds: 4, dries: NIGHT_SECONDS - 4, x: 3, z: 3 };
  let world = testWorld({ farm: { ...QUIET_NIGHT, secondsLeft: NIGHT_SECONDS } });
  let view = viewOf(world, 0);
  const sent: number[] = [];
  world = { ...world, farm: { ...world.farm, patches: [pulp] } };
  for (let tick = 1; tick <= 5 * TICK_HZ; tick += 1) {
    const next = stepWorld(world, 1 / TICK_HZ);
    const snapshot = diff(world, next, tick);
    if (snapshot?.patches) sent.push(snapshot.patches.length);
    if (snapshot) view = applySnapshot(view, snapshot);
    world = next;
  }

  expect(sent).toEqual([0]);
  expect(view.patches).toEqual([]);
});

test("puddles are not sent again while a glob is in the air, only once when it lands", () => {
  const glob = { id: 9, kind: "glob" as const, from: { x: -7, z: -6 }, to: { x: 0, z: -6 }, since: 0, seconds: SPITTER.flightSeconds, by: 5 };
  let world = testWorld({ farm: { ...QUIET_NIGHT, lobs: [glob] } });
  const sent: number[] = [];
  for (let tick = 1; tick <= (SPITTER.flightSeconds + 0.5) * TICK_HZ; tick += 1) {
    const next = stepWorld(world, 1 / TICK_HZ);
    const snapshot = diff(world, next, tick);
    if (snapshot?.patches) sent.push(snapshot.patches.length);
    world = next;
  }

  expect(sent).toEqual([1]);
});

test("tonight's view names the beetles and spitters its squads bring, and Old Ironback as a beetle", () => {
  const squad = { kind: "ram" as const, from: "west" as const, slugs: [], beetles: 0, spitters: 2, crows: 0, late: 0 };
  const night = { kind: "siege" as const, next: 0, countdown: 8, elite: "ironback" as const, waves: [{ from: ["west" as const], slugs: [], crows: 0, after: 0, squads: [squad], elite: "ironback" as const }] };
  const world = testWorld({ farm: { ...QUIET_NIGHT, tonight: night } });

  expect(viewOf(world, 0).night?.brings).toEqual(["beetles", "spitters"]);
});

test("tonight's view names the pests of phase 8 that come, a squad's too, and keeps a gold sack a surprise", () => {
  const wave = { from: ["west" as const], slugs: [], crows: 0, after: 0 };
  const tunnel = { kind: "tunnel" as const, from: "west" as const, slugs: [], beetles: 0, spitters: 0, crows: 0, late: 0, loners: ["mole" as const] };
  const bringsOf = (waves: Night["waves"]) => viewOf(testWorld({ farm: { ...QUIET_NIGHT, tonight: { kind: "raid", next: 0, countdown: 8, waves } } }), 0).night?.brings;

  expect(bringsOf([wave, { ...wave, squads: [tunnel] }])).toEqual(["moles"]);
  expect(bringsOf([{ ...wave, loners: ["bloated", "harvester", "loaded"] }])).toEqual(["harvesters", "bloated slugs"]);
  expect(bringsOf([{ ...wave, loners: ["loaded"] }])).toEqual([]);
});

test("a Big Watering Can the second seat buys reaches the client, and is that seat's only", () => {
  const before: World = { ...start, farm: { ...start.farm, phase: "morning", secondsLeft: 0, money: 1000 } };

  const after = applyAction(before, 1, { type: "buyTech", tech: "bigCan" });
  const view = applySnapshot(viewOf(before, 0), diff(before, after, 1) ?? { tick: 1 });

  expect([view.tech.bigCan, seatFarm(view, 1).tech.bigCan]).toEqual([0, 1]);
});

test("watering by the second seat sends no header while only the first seat has the Big Watering Can", () => {
  const tiles = start.farm.tiles.map((_, index) => (index === 5 ? { ...EMPTY_TILE, crop: "carrot" as const } : EMPTY_TILE));
  const tech = { ...start.farm.tech, bigCan: 1 };
  const before = testWorld({ farm: { tiles, tech, second: { ...start.farm.second, bigCan: 0 } }, two: tileCenter(5) });

  const after = applyAction(before, 1, { type: "use", tool: "can", tile: 5 });

  expect(after.farm.tiles[5]?.watered).toBe(true);
  expect(diff(before, after, 1)?.header).toBeUndefined();
});

test("blueprints and gear the second seat buys reach the client, and are that seat's only", () => {
  const before: World = { ...start, farm: { ...start.farm, phase: "morning", secondsLeft: 0, money: 1000, materials: { slime: 9, feathers: 9, shell: 9 } } };

  const after = applyAction(applyAction(before, 1, { type: "buyBlueprint", blueprint: "rapid" }), 1, { type: "buyGear", gear: "light" });
  const view = applySnapshot(viewOf(before, 0), diff(before, after, 1) ?? { tick: 1 });

  expect(seatFarm(view, 1).outfit).toEqual({ ...NO_OUTFIT, blueprints: ["rapid"], fitted: { ...NO_OUTFIT.fitted, shooter: "rapid" }, gear: ["light"], worn: { boots: "light", belt: null } });
  expect(view.outfit).toEqual(NO_OUTFIT);
});

test("work by the second seat sends no header while its blueprints and gear stay as they were", () => {
  const tiles = start.farm.tiles.map((_, index) => (index === 5 ? { ...EMPTY_TILE, crop: "carrot" as const } : EMPTY_TILE));
  const geared = { ...NO_OUTFIT, gear: ["muddy" as const], worn: { boots: "muddy" as const, belt: null } };
  const before = testWorld({ farm: { tiles, second: { ...start.farm.second, outfit: geared } }, two: tileCenter(5) });

  const after = applyAction(before, 1, { type: "use", tool: "can", tile: 5 });

  expect(after.farm.tiles[5]?.watered).toBe(true);
  expect(diff(before, after, 1)?.header).toBeUndefined();
});

describe("the two skill trees", () => {
  const windy = { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, wind: 2 } };
  const strong = { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, grit: 3 } };
  const planted = start.farm.tiles.map((_, index) => (index === 5 ? { ...EMPTY_TILE, crop: "carrot" as const } : EMPTY_TILE));

  test("come whole on joining, and never in the header", () => {
    const world = testWorld({ farm: { skills: [windy, strong] } });

    expect(viewOf(world, 0).skills).toEqual([windy, strong]);
    expect(Object.keys(diff(start, { ...start, farm: { ...start.farm, money: 1 } }, 1)?.header ?? {})).not.toContain("skills");
  });

  test("are sent alone, both of them, when either seat's changes, and each seat finds its own first", () => {
    const before = testWorld({ farm: { skills: [windy, EMPTY_TREE] } });
    const after: World = { ...before, farm: { ...before.farm, skills: [windy, strong] } };

    const snapshot = diff(before, after, 3);
    const view = applySnapshot(viewOf(before, 0), snapshot ?? { tick: 3 });

    expect(snapshot).toEqual({ tick: 3, slow: { skills: [windy, strong] } });
    expect([seatFarm(view, 0).skills, seatFarm(view, 1).skills]).toEqual([[windy, strong], [strong, windy]]);
  });

  test("stay out of what an action of the second seat sends, though its farm is put together again each time", () => {
    const before = testWorld({ farm: { tiles: planted, skills: [windy, strong] }, two: tileCenter(5) });

    const after = applyAction(before, 1, { type: "use", tool: "can", tile: 5 });

    expect(after.farm.tiles[5]?.watered).toBe(true);
    expect(diff(before, after, 1)?.slow).toBeUndefined();
  });

  test("with everything bought take less than a thousand characters", () => {
    const full = { ranks: Object.fromEntries(RANKS.map((id) => [id, SKILLS.steps])) as Tree["ranks"], knacks: KNACKS };
    const after: World = { ...start, farm: { ...start.farm, skills: [full, full] } };

    expect(encode({ type: "snapshot", ...(diff(start, after, 1) ?? { tick: 1 }) }).length).toBeLessThan(1000);
  });
});

test("money still owed for the fine dishes in the crate reaches the client", () => {
  const owed: World = { ...start, farm: { ...start.farm, crateBonus: 6 } };

  const snapshot = diff(start, owed, 1);

  expect(snapshot?.header?.crateBonus).toBe(6);
  expect(applySnapshot(viewOf(start, 0), snapshot ?? { tick: 1 }).crateBonus).toBe(6);
});

describe("a turret's cooldown stays off the wire, since a client draws its shots from what it is told and never reads the wait", () => {
  const post = squareAt({ x: 0, z: 9 }) ?? 0;
  const turret = aStructure({ id: 901, kind: "turret", square: post, hp: 0 });
  const wall = aStructure({ id: 902, square: post + 3, hp: 40 });

  test("a turret that only cools down sends nothing", () => {
    const before = testWorld({ farm: { ...QUIET_NIGHT, structures: [{ ...turret, cooldown: 0.4 }, wall] } });

    const after = stepWorld(before, 1 / TICK_HZ);

    expect(after.farm.structures[0]?.cooldown).toBeLessThan(0.4);
    expect(diff(before, after, 1)?.structures).toBeUndefined();
  });

  test("a turret that fires sends its shot, and not itself", () => {
    const before = testWorld({ farm: { ...QUIET_NIGHT, structures: [turret, wall], slugs: [aSlug({ x: 3, z: 9 })] } });

    const after = stepWorld(before, 1 / TICK_HZ);
    const snapshot = diff(before, after, 1);

    expect(snapshot?.events).toEqual(expect.arrayContaining([expect.objectContaining({ type: "turretShot", turret: 901 })]));
    expect(snapshot?.structures).toBeUndefined();
  });

  test("whatever else changes about something built is sent, whole", () => {
    const before = testWorld({ farm: { ...QUIET_NIGHT, structures: [{ ...turret, cooldown: 0.4 }, wall] } });
    const bitten = { ...wall, hp: 30, cooldown: 0.2 };
    const after = { ...before, farm: { ...before.farm, structures: [{ ...turret, cooldown: 0.35 }, bitten] } };

    expect(diff(before, after, 1)?.structures).toEqual([bitten]);
  });
});
