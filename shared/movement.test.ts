import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { movePlayers, rollDirection, walk } from "./movement";
import { newPlayer, type Player } from "./state";
import { playerIn, run, testWorld } from "./testWorld";
import { CONTACT_GAP, FARM_HALF_SIZE, OBSTACLES, PLAYER_RADIUS, PLAYER_SPEED, ROLL, SLUG, TICK_HZ } from "./tuning";

const origin = { x: 0, z: 0 };
const TICK = 1 / TICK_HZ;

test("walks at player speed along one axis", () => {
  expect(walk(origin, { x: 1, z: 0 }, PLAYER_SPEED, 0.5)).toEqual({ x: PLAYER_SPEED * 0.5, z: 0 });
});

test("is no faster on the diagonal than along one axis", () => {
  const { x, z } = walk(origin, { x: 1, z: -1 }, PLAYER_SPEED, 1);

  expect(Math.hypot(x, z)).toBeCloseTo(PLAYER_SPEED);
});

test("stops at the edge of the farm", () => {
  expect(walk({ x: FARM_HALF_SIZE, z: 0 }, { x: 1, z: 0 }, PLAYER_SPEED, 1).x).toBe(FARM_HALF_SIZE);
});

test("slides along an obstacle instead of walking through it or sticking", () => {
  const [well] = OBSTACLES;
  const touching = well.x - well.halfWidth - PLAYER_RADIUS - CONTACT_GAP;

  const after = walk({ x: touching - 0.01, z: well.z }, { x: 1, z: 1 }, PLAYER_SPEED, 0.05);

  expect(after.x).toBeCloseTo(touching, 9);
  expect(after.z).toBeGreaterThan(well.z);
});

test("ends in the same place however the time is cut up, even against an obstacle", () => {
  const [well] = OBSTACLES;
  const start = { x: well.x - 2.5, z: well.z + 0.2 };
  const inSteps = (count: number) => {
    let at: { x: number; z: number } = start;
    for (let step = 0; step < count; step += 1) at = walk(at, { x: 1, z: 1 }, ROLL.speed, 0.15 / count);
    return at;
  };

  expect(inSteps(3).x).toBeCloseTo(inSteps(10).x, 9);
  expect(inSteps(3).z).toBeCloseTo(inSteps(10).z, 9);
});

test("a player who ended up inside something can walk out", () => {
  const [well] = OBSTACLES;

  expect(walk({ x: well.x, z: well.z }, { x: 1, z: 0 }, PLAYER_SPEED, 1).x).toBeGreaterThan(well.x + well.halfWidth + PLAYER_RADIUS);
});

test("a player standing still is not touched, so snapshots can skip them", () => {
  const players = [newPlayer(0, "One")];

  expect(movePlayers(players, 1)).toBe(players);
});

describe("the dodge-roll", () => {
  const roll = { type: "roll", x: 1, z: 0, seq: 5 } as const;
  const rollMeters = ROLL.ticks * TICK * ROLL.speed;
  const open = { x: 0, z: -2.5 };
  const standing = { x: 0, z: 0 } as const;
  const ticks = (player: Player, count: number) => {
    let players: readonly Player[] = [player];
    for (let tick = 0; tick < count; tick += 1) players = movePlayers(players, TICK);
    return players[0] ?? player;
  };

  test("covers its full distance in a fixed number of ticks, then stands", () => {
    const rolling = applyAction(testWorld({ one: open }), 0, roll);
    expect(rolling.events).toEqual([{ type: "rolled", slot: 0 }]);

    const after = ticks(playerIn(rolling, 0), ROLL.ticks + 3);

    expect(after.x).toBeCloseTo(rollMeters);
    expect(after).toMatchObject({ roll: 0, moveSeq: 5, moveTicks: ROLL.ticks, input: { x: 0, z: 0 } });
  });

  test("finishes before a move that arrived during it begins", () => {
    const rolling = applyAction(testWorld({ one: open }), 0, roll);
    const turned = applyAction(run(rolling, 2 * TICK), 0, { type: "move", x: 0, z: -1, seq: 6 });

    const landed = ticks(playerIn(turned, 0), ROLL.ticks - 2);
    expect(landed).toMatchObject({ moveSeq: 6, moveTicks: 0, input: { x: 0, z: -1 }, nextMove: null, z: open.z });
    expect(landed.x).toBeCloseTo(rollMeters);

    expect(ticks(landed, 2).z).toBeCloseTo(open.z - 2 * TICK * PLAYER_SPEED);
  });

  test("cannot be repeated until it has cooled down", () => {
    const rolled = run(applyAction(testWorld({ one: open }), 0, roll), ROLL.cooldown - ROLL.leniency - 0.1);
    const tooSoon = applyAction(rolled, 0, { ...roll, seq: 7 });
    expect(playerIn(tooSoon, 0)).toMatchObject({ roll: 0, moveSeq: 7, moveTicks: 0 });

    const later = applyAction(run(tooSoon, 0.2), 0, { ...roll, seq: 8 });
    expect(playerIn(later, 0).roll).toBe(ROLL.ticks);
  });

  test("is not possible while downed", () => {
    const after = applyAction(testWorld({ one: { ...open, hp: 0 } }), 0, roll);

    expect(playerIn(after, 0).roll).toBe(0);
  });

  test("dodges bites for as long as it lasts", () => {
    const slugs = Array.from({ length: 30 }, (_, index) => ({ id: index, x: open.x + index * 0.1, z: open.z, hp: SLUG.hp, eating: 0, full: false, slowed: 0 }));
    const night = testWorld({ farm: { phase: "night", secondsLeft: 100, slugs }, one: open, two: { x: 11, z: 11 } });

    const rolled = run(applyAction(night, 0, roll), (ROLL.ticks - 1) * TICK);
    const stood = run(night, (ROLL.ticks - 1) * TICK);

    expect(playerIn(rolled, 0).hp).toBe(playerIn(night, 0).hp);
    expect(playerIn(stood, 0).hp).toBeLessThan(playerIn(night, 0).hp);
  });

  test("goes where the player walks, or the closest of the eight ways to where they face", () => {
    expect(rollDirection({ x: 0, z: -1 }, 0)).toEqual({ x: 0, z: -1 });
    expect(rollDirection(standing, 0.1)).toEqual({ x: 1, z: 0 });
    expect(rollDirection(standing, -Math.PI / 4)).toEqual({ x: 1, z: -1 });
    expect(rollDirection(standing, Math.PI)).toEqual({ x: -1, z: 0 });
    for (let facing = -Math.PI; facing <= Math.PI; facing += 0.05) {
      expect(rollDirection(standing, facing)).not.toEqual(standing);
    }
  });
});
