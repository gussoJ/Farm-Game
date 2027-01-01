// The knacks that change a player's own movement, on the client and on the server: docs/PHASE16.md, sections 3 and 6.
import { describe, expect, test } from "vitest";
import { squareAt, squareCenter } from "../../../shared/field";
import { EMPTY_TREE, type KnackId } from "../../../shared/skills";
import { type Farm, type GearId, NO_OUTFIT } from "../../../shared/state";
import { aStructure, QUIET_NIGHT } from "../../../shared/testWorld";
import { PLAYER_RADIUS, ROLL, SPRINT_SPEED, STAMINA, TICK_HZ, TILE_SIZE } from "../../../shared/tuning";
import { error, even, jittery, type Key, OPEN, play, RIGHT, STOP, TICK_MS } from "./testPlay";

const DOWN = { x: 0, z: 1 } as const;
const UP = { x: 0, z: -1 } as const;
const LEFT = { x: -1, z: 0 } as const;

const skills = (...knacks: KnackId[]): Pick<Farm, "skills"> => ({ skills: [{ ...EMPTY_TREE, knacks }, EMPTY_TREE] });
/** Every weapon, with ammunition, or an empty one would be changed for the Seed Shooter. */
const ARMED: Partial<Farm> = { weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: { carrot: 9, tomato: 9, pumpkin: 9, mushroom: 0 } };
const OFFSETS = [13, 31, 47];
const BOOTS: readonly (GearId | null)[] = [null, "light", "grippy", "muddy"];
const wearing = (boots: GearId | null): Pick<Farm, "outfit"> => ({ outfit: { ...NO_OUTFIT, worn: { boots, belt: null } } });

describe("every knack of agility and strength on and off, with every pair of boots, at 80 ms ping with jitter", () => {
  const MOVES: readonly KnackId[] = ["runAndGun", "vault", "flow", "sweep", "lendAHand", "strongBack", "lastStand", "shoulder"];
  const trees: readonly (readonly [string, readonly KnackId[]])[] = [["no knack", []], ...MOVES.map((id) => [id, [id]] as const), ["all eight", MOVES]];
  /** Runs, dodges at a wall and back, dodges twice in a row and stops, with a mortar in hand and a doubled shot ready. */
  const keys: readonly Key[] = [[0, "shift"], [20, RIGHT], [700, "roll"], [1300, LEFT], [1350, "roll"], [1350 + ROLL.recovery * TICK_MS + 10, "roll"], [2500, DOWN], [2600, "unshift"], [2900, STOP]];
  const square = squareAt({ x: 0, z: -4 }) ?? -1;
  const { x, z } = squareCenter(square);

  test.each(trees.flatMap(([name, knacks]) => BOOTS.map((boots) => [name, boots, knacks] as const)))("%s, %s boots: both sides end every move on the same spot, with no correction", (_name, boots, knacks) => {
    for (const offset of OFFSETS) {
      // Far enough off that the first dodge starts beside the wall in light boots as in none.
      const from = { x: x - 6.2, z };
      const { path, server, rolled } = play(keys, 3600, { delay: jittery, offset, from, structures: [aStructure({ square })], start: { tool: "mortar", empowered: 2 }, farm: { ...QUIET_NIGHT, ...ARMED, ...skills(...knacks), ...wearing(boots) } });

      expect(rolled).toBeGreaterThan(1);
      // Parts of a tick are kept in millionths, and a grippy dodge covers more than a millionth of a meter in one.
      expect(error(path)).toBeLessThan(1e-5);
      expect(path.at(-1)?.drawn).toEqual({ x: server.x, z: server.z });
      // The client is up to two ticks further on, and the bar is filling.
      expect(Math.abs((path.at(-1)?.stamina ?? 0) - server.stamina)).toBeLessThan((2 * STAMINA.regain) / TICK_HZ + 1e-9);
    }
  });
});

describe("Run and gun, predicted at 80 ms ping with jitter", () => {
  const keys: readonly Key[] = [[0, "shift"], [10, RIGHT], [600, "fire"], [1500, "cease"], [2400, STOP]];
  const sprint = (trees: Pick<Farm, "skills">, offset: number) => play(keys, 3000, { delay: jittery, offset, from: { x: -11, z: -5 }, start: { tool: "shooter" }, farm: { ...QUIET_NIGHT, ...trees } });

  test("holding the trigger in a sprint needs no correction, where without it the sprint ends on the server first", () => {
    for (const offset of OFFSETS) {
      const { path, server, events } = sprint(skills("runAndGun"), offset);

      expect(error(path)).toBeLessThan(1e-6);
      expect(path.at(-1)?.drawn.x).toBeCloseTo(server.x, 9);
      expect(server.x + 11).toBeGreaterThan(SPRINT_SPEED * 2.3);
      expect(events.filter(({ type }) => type === "shot").length).toBeGreaterThan(2);
      expect(error(sprint(skills(), offset).path)).toBeGreaterThan(0.05);
    }
  });
});

test.each(BOOTS)("Strong back in %s boots: walking and running with a mortar in hand needs no correction at 80 ms ping with jitter", (boots) => {
  const keys: readonly Key[] = [[0, RIGHT], [700, "shift"], [1600, "unshift"], [2000, STOP]];
  for (const offset of OFFSETS) {
    const { path, server } = play(keys, 2600, { delay: jittery, offset, from: { x: -11, z: -5 }, start: { tool: "mortar" }, farm: { ...QUIET_NIGHT, ...ARMED, ...skills("strongBack"), ...wearing(boots) } });

    expect(server.tool).toBe("mortar");
    expect(error(path)).toBeLessThan(1e-6);
    expect(path.at(-1)?.drawn.x).toBeCloseTo(server.x, 9);
  }
});

describe("Flow, predicted", () => {
  const RECOVERING = ROLL.recovery * TICK_MS + 15;

  test("a dodge pressed once the client knows of the doubled shot is free on both sides at once, and needs no correction", () => {
    for (const offset of OFFSETS) {
      const { path, server, rolled, answers } = play([[100, "roll"]], 1500, { delay: jittery, offset, start: { empowered: 2, stamina: 5, rest: 10 }, farm: { ...QUIET_NIGHT, ...skills("flow") } });

      expect(answers).toEqual(["rolled", "rolled"]);
      expect(rolled).toBe(1);
      expect(Math.min(...path.map(({ stamina }) => stamina))).toBe(5);
      expect(error(path)).toBeLessThan(1e-6);
      expect(server.empowered).toBe(0);
    }
  });

  test("one pressed before the client has heard of the doubled shot is predicted as paid, and only its stamina is corrected", () => {
    for (const offset of OFFSETS) {
      // Half a second there and back: the first dodge is perfect at 430 ms on the server, and the second is pressed long before that is heard.
      const keys: readonly Key[] = [[100, "roll"], [100 + RECOVERING, "roll"]];
      const played = (trees: Pick<Farm, "skills">) => play(keys, 2500, { delay: even(260), offset, hitAt: 430, farm: { ...QUIET_NIGHT, ...trees } });
      const flowing = played(skills("flow"));
      const paying = played(skills());

      expect(flowing.events.filter(({ type }) => type === "perfectDodge")).toHaveLength(1);
      expect(flowing.rolled).toBe(2);
      // Both dodges go where they were drawn from the start.
      expect(error(flowing.path)).toBeLessThan(1e-6);
      expect(flowing.path.at(-1)?.drawn.z).toBeCloseTo(flowing.server.z, 9);
      // The bar falls as if it had been paid, by as much as without the knack, and then comes right.
      const lowest = (path: typeof flowing.path) => Math.min(...path.map(({ stamina }) => stamina));
      expect(lowest(flowing.path)).toBe(lowest(paying.path));
      expect(flowing.path.at(-1)?.stamina).toBe(flowing.server.stamina);
    }
  });
});

describe("Vault, predicted at 80 ms ping with jitter", () => {
  /** A row of three walls across the way down the screen. */
  const square = squareAt({ x: OPEN.x, z: OPEN.z + 1.6 }) ?? -1;
  const row = [-1, 0, 1].map((step) => aStructure({ id: 10 + step, square: square + step }));
  const behind = squareCenter(square).z + TILE_SIZE / 2 + PLAYER_RADIUS;

  test.each(BOOTS)("a dodge over a wall in %s boots ends on the same spot on both sides, with no correction, also out of a run and with a second one behind it", (boots) => {
    for (const offset of OFFSETS) {
      const farm = { ...skills("vault"), ...wearing(boots) };
      const once = play([[100, "roll"]], 1500, { delay: jittery, offset, structures: row, farm });
      expect(once.server.z).toBeGreaterThan(behind);
      expect(error(once.path)).toBeLessThan(1e-6);
      expect(once.path.at(-1)?.drawn).toEqual({ x: once.server.x, z: once.server.z });

      const keys: readonly Key[] = [[0, DOWN], [40, "roll"], [40 + ROLL.recovery * TICK_MS + 5, UP], [60 + ROLL.recovery * TICK_MS, "roll"], [1300, STOP]];
      const back = play(keys, 2200, { delay: jittery, offset, structures: row, farm });
      expect(error(back.path)).toBeLessThan(1e-6);
      expect(back.path.at(-1)?.drawn.z).toBeCloseTo(back.server.z, 9);
    }
  });
});
