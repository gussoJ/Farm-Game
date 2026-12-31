import { describe, expect, test } from "vitest";
import { squareAt, squareCenter } from "../../../shared/field";
import { EMPTY_TREE, type RankId } from "../../../shared/skills";
import { type Farm, type GearId, NO_OUTFIT, type Patch, type Structure } from "../../../shared/state";
import { QUIET_NIGHT } from "../../../shared/testWorld";
import { BLUEPRINT_EFFECTS, GEAR_EFFECTS, HIT, PLAYER_SPEED, ROLL, SPITTER, WELL } from "../../../shared/tuning";
import { error, even, FRAME_MS, jittery, type Key, OPEN, play, RIGHT, STOP, TICK_MS } from "./testPlay";

const ROLL_METERS = ROLL.steps.reduce((sum, step) => sum + step, 0);
const oneTickOfWalking = (TICK_MS / 1000) * PLAYER_SPEED;

describe("a predicted dodge", () => {
  test.each([
    ["a fast connection", even(15), 0],
    ["80 ms ping with 20 ms of jitter", jittery, 13],
    ["a slow connection", even(150), 31],
  ])("from standing still never needs a correction on %s", (_name, delay, offset) => {
    const { path, server, rolled } = play([[100, "roll"]], 1500, { delay, offset });

    expect(rolled).toBe(1);
    expect(error(path)).toBeLessThan(1e-6);
    // Facing a quarter turn, which is toward the camera.
    expect(server.z).toBeCloseTo(OPEN.z + ROLL_METERS);
    expect(path.at(-1)?.drawn.z).toBeCloseTo(server.z, 6);
  });

  // From rest the server starts a move on the tick before the one it arrived in, which on such a connection is before the key was pressed here.
  test.each([10, 20, 30, 40])("on a connection quicker than a tick, with the server's tick %i ms after the key: its first word moves what is drawn, and no later word does", (offset) => {
    const { corrections, server, path } = play([[100, "roll"]], 1500, { delay: even(1), offset });

    expect(corrections.filter((meters) => meters > 1e-6).length).toBeLessThanOrEqual(1);
    expect(path.at(-1)?.drawn.z).toBeCloseTo(server.z, 6);
  });

  test("the same when walking off from rest", () => {
    const { corrections, server, path } = play([[100, RIGHT], [700, STOP]], 1500, { delay: even(1), offset: 10 });

    expect(corrections.filter((meters) => meters > 1e-6).length).toBeLessThanOrEqual(1);
    expect(path.at(-1)?.drawn.x).toBeCloseTo(server.x, 6);
  });

  test("moves on the very next frame", () => {
    const { path } = play([[0, "roll"]], 60, { delay: even(150) });

    expect((path[1]?.drawn.z ?? 0) - OPEN.z).toBeGreaterThan(0.1);
  });

  test("walks on right after landing in the direction of the keys held by then, and still needs no correction", () => {
    const keys: readonly Key[] = [[100, "roll"], [180, RIGHT], [260, { x: 1, z: -1 }]];

    for (const offset of [0, 13, 31]) {
      const { path } = play(keys, 1200, { delay: jittery, offset });
      expect(error(path)).toBeLessThan(1e-6);
      expect(path.at(-1)?.drawn.x).toBeGreaterThan(OPEN.x + 1);
    }
  });

  test("pressed again during the recovery runs right after the first, with no correction", () => {
    const { path, server, answers } = play([[0, "roll"], [ROLL.recovery * TICK_MS + 5, "roll"]], 2000, { delay: jittery, offset: 13 });

    expect(answers).toEqual(["rolled", "rolled", "remembered", "remembered"]);
    expect(error(path)).toBeLessThan(1e-6);
    expect(server.z).toBeCloseTo(OPEN.z + 2 * ROLL_METERS);
  });

  test("against the well ends in the same spot on both sides", () => {
    const from = { x: WELL.x + 0.2, z: WELL.z - 2.2 };

    const { path, server } = play([[100, "roll"]], 1500, { from, delay: jittery, offset: 13 });

    expect(error(path)).toBeLessThan(1e-6);
    expect(path.at(-1)?.drawn.z).toBeCloseTo(server.z, 6);
    expect(server.z).toBeLessThan(WELL.z);
  });

  test("out of a run adds no more correction than a turn does", () => {
    const correction = (then: Key) => error(play([[0, RIGHT], then, [1100, STOP]], 2500, { delay: jittery, offset: 13 }).path);

    expect(correction([333, { x: 0, z: 1 }])).toBeLessThan(oneTickOfWalking * 1.5);
    expect(correction([333, "roll"])).toBeLessThan(oneTickOfWalking * 1.5);
  });

  test("with too little stamina does nothing and sends nothing", () => {
    const { answers, rolled, sent, path } = play([[100, "roll"]], 500, { delay: jittery, start: { stamina: 10, rest: 10 } });

    expect(answers).toEqual(["tired", "tired"]);
    expect(rolled).toBe(0);
    // Only the server's own updates were counted.
    expect(sent).toBeLessThan(15);
    expect(path.at(-1)?.drawn).toEqual(OPEN);
  });

  test("stops at a wall someone built, without ever being pulled back out of it", () => {
    const square = squareAt({ x: OPEN.x, z: OPEN.z - 2.5 });
    if (square === null) throw new Error("no square there");
    const wall: Structure = { id: 1, kind: "wall", square, hp: 100, cooldown: 0 };

    const { path, server } = play([[0, { x: 0, z: -1 }], [1200, "roll"]], 2500, { delay: jittery, offset: 13, structures: [wall] });

    expect(server.z).toBeGreaterThan(squareCenter(square).z);
    expect(error(path)).toBeLessThan(oneTickOfWalking * 1.5);
  });
});

describe("predicted walking", () => {
  test("ends exactly where the server says", () => {
    const { path, server } = play([[0, RIGHT], [333, { x: 1, z: 1 }], [710, STOP]], 2500, { delay: jittery, offset: 7 });

    expect(path.at(-1)?.drawn.x).toBeCloseTo(server.x, 3);
    expect(path.at(-1)?.drawn.z).toBeCloseTo(server.z, 3);
  });

  test("sprinting until the breath runs out is predicted with no more correction than starting to run", () => {
    const { path, server } = play([[0, "shift"], [10, RIGHT], [4000, STOP]], 4500, { delay: jittery, offset: 7, from: { x: -11, z: -5 }, start: { stamina: 30 }, farm: QUIET_NIGHT });

    expect(error(path)).toBeLessThan(1e-6);
    expect(path.at(-1)?.drawn.x).toBeCloseTo(server.x, 3);
  });

  test("turning back while sprinting needs no correction, as each move says when it began", () => {
    const keys: readonly Key[] = [[0, "shift"], [10, RIGHT], [1500, STOP], [1502, { x: -1, z: 0 }], [3000, STOP], [3002, RIGHT], [4500, STOP]];
    for (const offset of [0, 13, 31, 47]) {
      const { path } = play(keys, 5000, { delay: jittery, offset, from: { x: -5, z: -5 } });
      expect(error(path)).toBeLessThan(1e-6);
    }
  });

  test("turning back while sprinting after standing a while needs no correction either", () => {
    const keys: readonly Key[] = [[3000, "shift"], [3010, RIGHT], [4500, STOP], [4502, { x: -1, z: 0 }], [6000, STOP]];
    const { path } = play(keys, 6500, { delay: jittery, offset: 13, from: { x: -5, z: -5 } });
    expect(error(path)).toBeLessThan(1e-6);
  });

  test("a knockback from the server slides the player away, with no jump", () => {
    const { path, server } = play([[0, { x: 0, z: 1 }], [400, STOP]], 1500, { delay: jittery, offset: 7, hitAt: 600 });
    const steps = path.slice(1).map(({ drawn }, index) => Math.hypot(drawn.x - (path[index]?.drawn.x ?? 0), drawn.z - (path[index]?.drawn.z ?? 0)));

    // The knock's own first tick is its fastest; three quarters of a walking frame on top would be a jump.
    const fastest = (HIT.knock * HIT.knockShare * FRAME_MS) / TICK_MS;
    expect(server.hp).toBeLessThan(100);
    expect(path.at(-1)?.drawn.x).toBeCloseTo(server.x, 3);
    expect(Math.max(...steps)).toBeLessThan(fastest + ((PLAYER_SPEED * FRAME_MS) / 1000) * 0.75);
  });

  test("corrections never show as a jump, even on a slow connection", () => {
    const { path } = play([[0, RIGHT], [333, STOP], [480, { x: -1, z: 0 }], [901, STOP]], 2500, { delay: even(120), offset: 21 });
    const steps = path.slice(1).map(({ drawn }, index) => Math.abs(drawn.x - (path[index]?.drawn.x ?? 0)));

    // A normal walking frame covers about 8 cm. Twice that would be visible as a hitch.
    expect(Math.max(...steps)).toBeLessThan(((PLAYER_SPEED * FRAME_MS) / 1000) * 2);
  });
});

describe("boots, predicted at 80 ms ping with jitter", () => {
  const wearing = (boots: GearId): Partial<Farm> => ({ outfit: { ...NO_OUTFIT, gear: [boots], worn: { boots, belt: null } } });
  const walkRight: readonly Key[] = [[0, RIGHT], [1500, STOP]];
  const from = { x: -8, z: -5 };

  test("light boots walk 8% farther, with no correction", () => {
    const plain = play(walkRight, 2500, { delay: jittery, offset: 13, from });
    const light = play(walkRight, 2500, { delay: jittery, offset: 13, from, farm: wearing("light") });

    expect(error(light.path)).toBeLessThan(1e-6);
    expect(light.server.x - from.x).toBeCloseTo((plain.server.x - from.x) * GEAR_EFFECTS.lightSpeed, 1);
  });

  test("grippy boots dodge 0.8 m farther, with no correction", () => {
    const { path, server } = play([[100, "roll"]], 1500, { delay: jittery, offset: 13, farm: wearing("grippy") });

    expect(error(path)).toBeLessThan(1e-6);
    expect(server.z).toBeCloseTo(OPEN.z + ROLL_METERS + GEAR_EFFECTS.grippyDodge);
  });

  test("muddy boots wade through a puddle at full speed, with no correction", () => {
    const puddle: Patch = { id: 1, kind: "spit", x: -6, z: -5, radius: SPITTER.globRadius, seconds: 99, dries: -99 };
    const wet = { patches: [puddle] };
    const plain = play(walkRight, 2500, { delay: jittery, offset: 13, from });
    const slowed = play(walkRight, 2500, { delay: jittery, offset: 13, from, farm: wet });
    const muddy = play(walkRight, 2500, { delay: jittery, offset: 13, from, farm: { ...wet, ...wearing("muddy") } });

    expect(error(muddy.path)).toBeLessThan(1e-6);
    expect(slowed.server.x).toBeLessThan(plain.server.x - 0.3);
    expect(muddy.server.x).toBeCloseTo(plain.server.x, 6);
  });
});

describe("the ranks of agility, predicted at 80 ms ping with jitter", () => {
  const outfit = (boots: GearId | null) => ({ ...NO_OUTFIT, worn: { boots, belt: null } });
  const skills = (ranks: Partial<Record<RankId, number>>): Farm["skills"] => [{ ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, ...ranks } }, EMPTY_TREE];
  const DODGES = [0, 1, 2, 3, 4].flatMap((spring) => ([null, "light", "grippy", "muddy"] as const).map((boots) => [spring, boots] as const));

  test.each(DODGES)("Spring at step %i with %s boots: both sides end every dodge on the same spot, with no correction", (spring, boots) => {
    const farm = { outfit: outfit(boots), skills: skills({ spring }) };
    const meters = ROLL_METERS + 0.15 * spring + (boots === "grippy" ? GEAR_EFFECTS.grippyDodge : 0);

    for (const offset of [0, 13, 31]) {
      const { path, server } = play([[100, "roll"]], 1500, { delay: jittery, offset, farm });
      expect(error(path)).toBeLessThan(1e-6);
      expect(server.z).toBeCloseTo(OPEN.z + meters);
      expect(path.at(-1)?.drawn.z).toBeCloseTo(server.z, 9);
    }
    // Two in a row, and out of the keys held.
    const twice = play([[0, "roll"], [ROLL.recovery * TICK_MS + 5, "roll"], [600, RIGHT], [1400, STOP]], 2200, { delay: jittery, offset: 13, farm, from: { x: -3, z: -5.5 } });
    expect(error(twice.path)).toBeLessThan(1e-6);
    expect(twice.path.at(-1)?.drawn).toEqual({ x: twice.server.x, z: twice.server.z });
  });

  test("Stride and Wind at night: a longer sprint, with no more correction than without them", () => {
    const run = (farm: Partial<Farm>) => play([[0, "shift"], [10, RIGHT], [3000, STOP]], 3500, { delay: jittery, offset: 7, from: { x: -11, z: -5 }, start: { stamina: 30 }, farm: { ...QUIET_NIGHT, ...farm } });
    const plain = run({});
    const strong = run({ skills: skills({ stride: 4, wind: 4 }) });

    expect(error(strong.path)).toBeLessThan(1e-6);
    expect(strong.path.at(-1)?.drawn.x).toBeCloseTo(strong.server.x, 3);
    // Plain, 30 stamina lasts 1.9 s of the three; with Stride all of them.
    expect(strong.server.x).toBeGreaterThan(plain.server.x + 1);
  });

  test("Wind: standing still, both sides fill the bar to 120 and no further", () => {
    const { server, path } = play([], 1500, { delay: jittery, offset: 13, start: { stamina: 95 }, farm: { skills: skills({ wind: 4 }) } });

    expect(server.stamina).toBe(120);
    expect(error(path)).toBe(0);
  });
});

describe("a spring stock's throw, predicted at 80 ms ping with jitter", () => {
  const springy: Partial<Farm> = {
    weapons: { crossbow: 0, mortar: 0, blunderbuss: 1 },
    byproducts: { carrot: 0, tomato: 0, pumpkin: 5, mushroom: 0 },
    outfit: { ...NO_OUTFIT, blueprints: ["springStock"], fitted: { ...NO_OUTFIT.fitted, blunderbuss: "springStock" } },
  };

  test("throws the shooter 2.5 m back from the aim and needs no correction", () => {
    for (const offset of [0, 13, 31]) {
      const { path, server } = play([[100, "spring"]], 1500, { delay: jittery, offset, farm: springy, start: { tool: "blunderbuss" } });

      expect(error(path)).toBeLessThan(1e-6);
      expect(server.z).toBeCloseTo(OPEN.z + BLUEPRINT_EFFECTS.springStockMeters);
    }
  });

  test("walks on after the throw with the keys held, and still needs no correction", () => {
    const { path, server } = play([[0, RIGHT], [300, "spring"], [900, STOP]], 2000, { delay: jittery, offset: 13, farm: springy, start: { tool: "blunderbuss" } });

    expect(error(path)).toBeLessThan(1e-6);
    expect(server.x).toBeGreaterThan(OPEN.x + 1);
  });
});
