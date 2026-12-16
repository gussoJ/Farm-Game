import { expect, test } from "vitest";
import { applyAction } from "./actions";
import { tileCenter } from "./field";
import { stepWorld } from "./simulation";
import { applySnapshot, diff, viewOf } from "./snapshot";
import { nearest, newFarm, newPlayer, type World } from "./state";
import { DUSK_SECONDS, NIGHT_SECONDS, TICK_HZ } from "./tuning";

const start: World = {
  farm: { ...newFarm(7), phase: "dusk", secondsLeft: DUSK_SECONDS, ammo: 500 },
  players: [newPlayer(0, "One"), newPlayer(1, "Two")],
  shots: [],
  events: [],
};

/** Everything a client can see, without the clock it runs itself. */
const visible = (world: World) => ({ ...viewOf(world, 0), secondsLeft: 0 });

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

  for (let tick = 1; tick <= ticks; tick += 1) {
    const before = { ...world, events: [] };
    world = before;
    const tile = Math.floor(tick / 2) % world.farm.tiles.length;
    // Player 1 hops between tiles planting and watering, and shoots at the nearest slug. Player 2 wanders.
    world = { ...world, players: world.players.map((each) => (each.slot === 0 ? { ...each, ...tileCenter(tile) } : each)) };
    world = applyAction(world, 0, { type: "use", tool: tick % 2 ? "seeds" : "can", tile });
    const target = nearest(tileCenter(tile), world.farm.slugs);
    if (target) {
      const angle = Math.atan2(target.z - tileCenter(tile).z, target.x - tileCenter(tile).x);
      world = applyAction(world, 0, { type: "aim", angle });
    }
    if (tick % 100 === 0) world = applyAction(world, 0, { type: "shoot", down: tick % 200 === 0 });
    if (tick % 40 === 0) world = applyAction(world, 1, { type: "move", x: tick % 80 ? 1 : -1, z: 0, seq: tick });
    world = stepWorld(world, 1 / TICK_HZ);

    for (const event of world.events) seen.add(event.type);
    const snapshot = diff(before, world, tick);
    if (snapshot) view = applySnapshot(view, snapshot);
    expect({ ...view, tick: 0, secondsLeft: 0 }).toEqual(visible(world));
  }

  expect(world.farm.phase).toBe("morning");
  expect([...seen]).toEqual(expect.arrayContaining(["planted", "watered", "shot", "hit", "killed"]));
});

test("a player leaving is part of the difference", () => {
  const after = { ...start, players: start.players.slice(0, 1) };
  const snapshot = diff(start, after, 1);

  expect(snapshot?.playersGone).toEqual([1]);
  expect(snapshot && applySnapshot(viewOf(start, 0), snapshot).players).toEqual(after.players);
});
