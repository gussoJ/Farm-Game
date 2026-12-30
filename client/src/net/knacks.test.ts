// The knacks that change a player's own movement, on the client and on the server: docs/PHASE16.md, sections 3 and 6.
import { describe, expect, test } from "vitest";
import { EMPTY_TREE, type KnackId } from "../../../shared/skills";
import type { Farm } from "../../../shared/state";
import { QUIET_NIGHT } from "../../../shared/testWorld";
import { SPRINT_SPEED } from "../../../shared/tuning";
import { error, jittery, type Key, play, RIGHT, STOP } from "./testPlay";

const skills = (...knacks: KnackId[]): Pick<Farm, "skills"> => ({ skills: [{ ...EMPTY_TREE, knacks }, EMPTY_TREE] });
const OFFSETS = [0, 13, 31];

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
