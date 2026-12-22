import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { type Box, isInside, isSafe, movePlayers, rollDirection, rollStage, stepPlayer, takeMove, walk } from "./movement";
import { newPlayer, type Player, type World } from "./state";
import { playerIn, run, testWorld } from "./testWorld";
import { CONTACT_GAP, FARM_HALF_SIZE, HEAVY_WALK, OBSTACLES, PLAYER_RADIUS, PLAYER_SPEED, ROLL, SPRINT_SPEED, STAMINA, TICK_HZ, TIMING } from "./tuning";

const origin = { x: 0, z: 0 };
const TICK = 1 / TICK_HZ;
const OPEN = { x: 0, z: -2.5 };
const RIGHT = { x: 1, z: 0, seq: 1, roll: false } as const;

function ticks(player: Player, count: number, solids?: readonly Box[]): Player {
  let now = player;
  for (let tick = 0; tick < count; tick += 1) now = stepPlayer(now, solids);
  return now;
}

const speed = (player: Player) => Math.hypot(player.velocity.x, player.velocity.z);
const somebody = (changes: Partial<Player> = {}): Player => ({ ...newPlayer(0, "One"), ...OPEN, ...changes });

describe("walking", () => {
  test("reaches full speed within two ticks, already most of it in the first", () => {
    const first = ticks(takeMove(somebody(), RIGHT), 1);

    expect(speed(first)).toBeGreaterThan(PLAYER_SPEED * 0.6);
    expect(speed(ticks(first, 1))).toBeCloseTo(PLAYER_SPEED);
  });

  test("stops within two ticks of letting go", () => {
    const walking = ticks(takeMove(somebody(), RIGHT), 10);

    const stopped = ticks(takeMove(walking, { ...RIGHT, x: 0, seq: 2 }), 2);

    expect(speed(stopped)).toBe(0);
    expect(stopped.x - walking.x).toBeLessThan(PLAYER_SPEED * TICK);
  });

  test("walks at player speed, no faster on the diagonal", () => {
    const { x, z } = walk(origin, { x: 1, z: -1 }, PLAYER_SPEED, 1);

    expect(Math.hypot(x, z)).toBeCloseTo(PLAYER_SPEED);
  });

  test("stops at the edge of the farm", () => {
    expect(walk({ x: FARM_HALF_SIZE - 1, z: 0 }, { x: 1, z: 0 }, PLAYER_SPEED, 1).x).toBeCloseTo(FARM_HALF_SIZE, 2);
  });

  test("slides along an obstacle instead of walking through it or sticking", () => {
    const [well] = OBSTACLES;
    const touching = well.x - well.halfWidth - PLAYER_RADIUS - CONTACT_GAP;

    const after = walk({ x: touching - 0.01, z: well.z }, { x: 1, z: 1 }, PLAYER_SPEED, 0.05);

    expect(after.x).toBeCloseTo(touching, 9);
    expect(after.z).toBeGreaterThan(well.z);
  });

  test("goes round the corner of an obstacle when walking along it", () => {
    const [well] = OBSTACLES;
    const beside = { x: well.x - well.halfWidth - PLAYER_RADIUS - CONTACT_GAP, z: well.z };
    const walking = takeMove(somebody(beside), { x: 1, z: 1, seq: 1, roll: false });

    const after = ticks(walking, 20);

    expect(after.z).toBeGreaterThan(well.z + well.halfDepth + PLAYER_RADIUS);
    expect(after.x).toBeGreaterThan(well.x);
  });

  test("a player who ended up inside something can walk out", () => {
    const [well] = OBSTACLES;

    expect(walk({ x: well.x, z: well.z }, { x: 1, z: 0 }, PLAYER_SPEED, 1).x).toBeGreaterThan(well.x + well.halfWidth + PLAYER_RADIUS);
  });

  test("a player standing still is not touched, so snapshots can skip them", () => {
    const players = [newPlayer(0, "One")];

    expect(movePlayers(players, TICK)).toBe(players);
  });
});

describe("sprinting and stamina", () => {
  const sprint = { ...RIGHT, sprint: true } as const;

  test("Shift makes the player run at sprinting speed and spends stamina", () => {
    const running = ticks(takeMove(somebody(), sprint), TICK_HZ);

    expect(speed(running)).toBeCloseTo(SPRINT_SPEED);
    expect(running.stamina).toBeCloseTo(STAMINA.max - STAMINA.sprint);
  });

  test("a mortar or blunderbuss in hand slows walking and running a little", () => {
    const walking = ticks(takeMove(somebody({ tool: "blunderbuss" }), RIGHT), TICK_HZ);
    const running = ticks(takeMove(somebody({ tool: "mortar" }), sprint), TICK_HZ);

    expect(speed(walking)).toBeCloseTo(PLAYER_SPEED * HEAVY_WALK);
    expect(speed(running)).toBeCloseTo(SPRINT_SPEED * HEAVY_WALK);
  });

  test("out of stamina the run becomes a walk, and the breath comes back only after resting", () => {
    const spent = ticks(takeMove(somebody({ stamina: 1 }), sprint), 2);
    expect(spent.stamina).toBe(0);
    expect(speed(ticks(spent, 2))).toBeCloseTo(PLAYER_SPEED);

    const rested = ticks(spent, STAMINA.rest);
    expect(rested.stamina).toBe(0);
    expect(ticks(rested, TICK_HZ).stamina).toBeCloseTo(STAMINA.regain);
  });

  test("is not possible while firing", () => {
    expect(speed(ticks(takeMove(somebody({ firing: true }), sprint), 5))).toBeCloseTo(PLAYER_SPEED);
  });
});

describe("the dodge", () => {
  const roll = { type: "roll", x: 1, z: 0, seq: 5 } as const;
  const dodge = { x: 1, z: 0, seq: 5, roll: true } as const;
  const meters = ROLL.steps.reduce((sum, step) => sum + step, 0);

  test("covers 3.9 meters in ten ticks, fast out and soft at the end, then stands", () => {
    const rolling = applyAction(testWorld({ one: OPEN }), 0, roll);
    expect(rolling.events).toEqual([{ type: "rolled", slot: 0 }]);

    const halfway = ticks(playerIn(rolling, 0), 5);
    const after = ticks(halfway, ROLL.ticks - 5 + 3);

    expect(meters).toBeCloseTo(3.9);
    expect(halfway.x - OPEN.x).toBeGreaterThan(meters * 0.6);
    expect(after.x - OPEN.x).toBeCloseTo(meters);
    expect(after).toMatchObject({ roll: 0, moveSeq: 5, input: { x: 0, z: 0 } });
  });

  test("is a whole dodge even when a throw cut off by leaving was still marked", () => {
    const back = applyAction(testWorld({ one: { ...OPEN, thrown: true } }), 0, roll);

    const after = ticks(playerIn(back, 0), ROLL.ticks + 3);

    expect(back.events).toEqual([{ type: "rolled", slot: 0 }]);
    expect(after.x - OPEN.x).toBeCloseTo(meters);
  });

  test("costs stamina, and with too little nothing happens but the number counts", () => {
    const tired = applyAction(testWorld({ one: { ...OPEN, stamina: ROLL.cost - ROLL.leniency - 1 } }), 0, roll);

    expect(playerIn(tired, 0)).toMatchObject({ roll: 0, moveSeq: 5 });
    expect(tired.events).toEqual([]);
    expect(playerIn(applyAction(testWorld({ one: OPEN }), 0, roll), 0).stamina).toBe(STAMINA.max - ROLL.cost);
  });

  test("nothing can hurt during its ticks 1 to 6, and from tick 7 on it can", () => {
    let player = takeMove(somebody(), dodge);
    const safe: boolean[] = [];
    for (let tick = 0; tick < ROLL.ticks; tick += 1) {
      player = stepPlayer(player);
      safe.push(isSafe(player));
    }

    expect(safe).toEqual([true, true, true, true, true, true, false, false, false, false]);
  });

  test("a move pressed during it starts on the tick it ends", () => {
    const rolling = ticks(takeMove(somebody(), dodge), 2);
    const turned = takeMove(rolling, { x: 0, z: -1, seq: 6, roll: false });

    const landed = ticks(turned, ROLL.ticks - 2);

    expect(landed).toMatchObject({ roll: 0, moveSeq: 6, moveTicks: 0, input: { x: 0, z: -1 }, queued: [] });
    expect(landed.x - OPEN.x).toBeCloseTo(meters);
  });

  test("a dodge pressed during the recovery runs as soon as it can, and the keys after it", () => {
    const recovering = ticks(takeMove(somebody(), dodge), ROLL.recovery);
    const again = takeMove(takeMove(recovering, { x: -1, z: 0, seq: 6, roll: true }), { x: 0, z: 1, seq: 7, roll: false });

    const second = ticks(again, ROLL.ticks - ROLL.recovery);
    expect(second).toMatchObject({ moveSeq: 6, input: { x: -1, z: 0 } });
    expect(rollStage(stepPlayer(second))).toBe(1);

    expect(ticks(second, ROLL.ticks)).toMatchObject({ moveSeq: 7, input: { x: 0, z: 1 } });
  });

  test("is not possible while downed", () => {
    const after = applyAction(testWorld({ one: { ...OPEN, hp: 0 } }), 0, roll);

    expect(playerIn(after, 0).roll).toBe(0);
  });

  test("goes where the player walks, or the closest of the eight ways to where they face", () => {
    const standing = { x: 0, z: 0 } as const;
    expect(rollDirection({ x: 0, z: -1 }, 0)).toEqual({ x: 0, z: -1 });
    expect(rollDirection(standing, 0.1)).toEqual({ x: 1, z: 0 });
    expect(rollDirection(standing, -Math.PI / 4)).toEqual({ x: 1, z: -1 });
    for (let facing = -Math.PI; facing <= Math.PI; facing += 0.05) {
      expect(rollDirection(standing, facing)).not.toEqual(standing);
    }
  });
});

describe("a move that says when it began", () => {
  const LEFT = { x: -1, z: 0, roll: false, sprint: true } as const;
  /** Player one sprinting right for `ticks` server ticks. */
  function running(count: number): World {
    let world = applyAction(testWorld({ one: OPEN }), 0, { type: "move", ...RIGHT, sprint: true, after: 0 });
    for (let tick = 0; tick < count; tick += 1) world = run(world, TICK);
    return world;
  }
  /** Where the player is after the turn, from the server's ticks alone, as if every message arrived exactly in time. */
  function onTime(after: number, count: number): Player {
    let world = running(Math.floor(after));
    world = applyAction(world, 0, { type: "move", ...LEFT, seq: 2, after });
    return playerIn(run(world, (count - Math.floor(after)) * TICK), 0);
  }

  test("that arrives late is played from when it began, the same as if it had come in time", () => {
    const late = applyAction(running(6), 0, { type: "move", ...LEFT, seq: 2, after: 4.4 });

    expect(playerIn(run(late, 4 * TICK), 0)).toEqual(onTime(4.4, 10));
  });

  test("that arrives early waits for its moment", () => {
    const early = applyAction(running(3), 0, { type: "move", ...LEFT, seq: 2, after: 4.4 });

    expect(playerIn(early, 0).moveSeq).toBe(1);
    expect(playerIn(run(early, 7 * TICK), 0)).toEqual(onTime(4.4, 10));
  });

  test("cannot bend time by more than a few ticks either way", () => {
    const tooLate = applyAction(running(10), 0, { type: "move", ...LEFT, seq: 2, after: 10 - TIMING.most - 1 });
    const tooEarly = applyAction(running(2), 0, { type: "move", ...LEFT, seq: 2, after: 50 });

    expect(playerIn(tooLate, 0)).toMatchObject({ moveSeq: 2, moveTicks: 0, x: playerIn(running(10), 0).x });
    expect(playerIn(run(tooEarly, (TIMING.most + 1) * TICK), 0).moveSeq).toBe(2);
  });

  test("that waits behind another move cannot name a moment that holds the line up", () => {
    const early = applyAction(running(2), 0, { type: "move", ...LEFT, seq: 2, after: 3 });
    const behind = applyAction(early, 0, { type: "move", ...RIGHT, seq: 3, after: 1e7 });

    const later = playerIn(run(behind, 2 * (TIMING.most + 1) * TICK), 0);

    expect(later).toMatchObject({ moveSeq: 3, queued: [] });
  });

  test("that waits behind a dodge starts within a few ticks of its end, whatever moment it names", () => {
    const rolling = applyAction(testWorld({ one: OPEN }), 0, { type: "roll", x: 1, z: 0, seq: 1, after: 0 });
    const behind = applyAction(rolling, 0, { type: "move", ...LEFT, seq: 2, after: 1e7 });

    const later = playerIn(run(behind, (ROLL.ticks + TIMING.most + 1) * TICK), 0);

    expect(later).toMatchObject({ moveSeq: 2, queued: [] });
  });

  test("in a flood does not grow the line, and the newest still has its turn", () => {
    const newest = 1 + 5 * TIMING.line;
    let world = applyAction(testWorld({ one: OPEN }), 0, { type: "roll", x: 1, z: 0, seq: 1, after: 0 });
    for (let seq = 2; seq <= newest; seq += 1) world = applyAction(world, 0, { type: "move", ...LEFT, seq, after: 0 });

    const { queued } = playerIn(world, 0);

    expect(queued).toHaveLength(TIMING.line);
    expect(queued.at(-1)?.seq).toBe(newest);
    expect(playerIn(run(world, (ROLL.ticks + 1) * TICK), 0)).toMatchObject({ moveSeq: newest, queued: [] });
  });

  test("that begins between ticks while rounding a corner starts beside the corner, and cannot walk on through it", () => {
    const box = { ...OPEN, halfWidth: 1, halfDepth: 0.5 };
    const edge = { x: box.x + box.halfWidth + PLAYER_RADIUS, z: box.z + box.halfDepth + PLAYER_RADIUS };
    const sprinting = ticks(takeMove(somebody(), { x: 1, z: -1, seq: 1, roll: false, sprint: true }), 3, []);
    const step = sprinting.velocity.x * TICK;
    // One tick from here ends just round the corner: along the long side first, then down the short one.
    const rounding = { ...sprinting, x: edge.x - step + 0.01, z: edge.z + 0.01 };
    const turning: Player = { ...rounding, queued: [{ seq: 2, x: 0, z: -1, roll: false, sprint: false, after: rounding.moveTicks + 0.5 }] };

    const begun = stepPlayer(turning, [box]);
    const later = ticks(begun, 10, [box]);

    expect(isInside(stepPlayer(rounding, [box]), box, PLAYER_RADIUS)).toBe(false);
    expect(begun.moveSeq).toBe(2);
    expect(isInside(begun, box, PLAYER_RADIUS)).toBe(false);
    expect(later.z).toBeGreaterThanOrEqual(edge.z);
  });
});
