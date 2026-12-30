// The knacks that change a player's own movement, on the client and on the server: docs/PHASE16.md, sections 3 and 6.
import { describe, expect, test } from "vitest";
import { squareAt, squareCenter } from "../../../shared/field";
import { EMPTY_TREE, type KnackId } from "../../../shared/skills";
import { type Farm, type GearId, NO_OUTFIT } from "../../../shared/state";
import { aStructure, QUIET_NIGHT } from "../../../shared/testWorld";
import { PLAYER_RADIUS, ROLL, SPRINT_SPEED, TILE_SIZE } from "../../../shared/tuning";
import { error, jittery, type Key, OPEN, play, RIGHT, STOP, TICK_MS } from "./testPlay";

const DOWN = { x: 0, z: 1 } as const;
const UP = { x: 0, z: -1 } as const;

const skills = (...knacks: KnackId[]): Pick<Farm, "skills"> => ({ skills: [{ ...EMPTY_TREE, knacks }, EMPTY_TREE] });
const OFFSETS = [0, 13, 31];
const BOOTS: readonly (GearId | null)[] = [null, "light", "grippy", "muddy"];
const wearing = (boots: GearId | null): Pick<Farm, "outfit"> => ({ outfit: { ...NO_OUTFIT, worn: { boots, belt: null } } });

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
