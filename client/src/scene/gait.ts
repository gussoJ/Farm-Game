import type { Point } from "../../../shared/state";
import { BARN, KITCHEN } from "../../../shared/tuning";

/** The two ways to run. Every other direction is one of them with the legs turned. */
export type Gait = "Run" | "Run_Back";

/** Turned away from the aim by more than this, in radians, a farmer runs backward, and by less than this forward again. In between they go on as they were. */
const BACKWARD_FROM = (100 / 180) * Math.PI;
const FORWARD_FROM = (80 / 180) * Math.PI;

export const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** `across` is the angle from where the farmer faces to where they go. */
export function gaitFor(across: number, before: Gait): Gait {
  return Math.abs(across) > (before === "Run" ? BACKWARD_FROM : FORWARD_FROM) ? "Run_Back" : "Run";
}

/** How far the legs must turn under the body so that the feet go exactly where the farmer goes. */
export const legTurn = (across: number, gait: Gait): number => (gait === "Run" ? across : wrap(across + Math.PI));

/** Beside the board and up against the counter, so the food on it can be seen past the hat. Behind the counter further aside, clear of the dial above the board. In meters. */
const AT_BOARD = { aside: 0.62, behind: 0.95, ahead: 0.74, level: 0.3 } as const;
/** Close enough to lay both hands on someone. */
const AT_PARTNER = 0.72;
/** Nobody jumps there. They take a step, at this speed in meters per second. */
const STEP_SPEED = 3.2;

/** Where to draw someone who is chopping. */
export function spotAtBoard(at: Point): Point {
  const board = Math.hypot(at.x - BARN.board.x, at.z - BARN.board.z) < Math.hypot(at.x - KITCHEN.board.x, at.z - KITCHEN.board.z) ? BARN.board : KITCHEN.board;
  if (Math.abs(at.z - board.z) < AT_BOARD.level) return at;
  const side = at.x < board.x ? -1 : 1;
  if (at.z < board.z) return { x: board.x + side * AT_BOARD.behind, z: board.z - AT_BOARD.ahead };
  return { x: board.x + side * AT_BOARD.aside, z: board.z + AT_BOARD.ahead };
}

/** Where to draw someone who helps their partner up: on the side they came from, within arm's reach. */
export function spotBeside(at: Point, partner: Point): Point {
  const away = Math.hypot(at.x - partner.x, at.z - partner.z);
  if (away < 0.01) return { x: partner.x + AT_PARTNER, z: partner.z };
  const share = AT_PARTNER / away;
  return { x: partner.x + (at.x - partner.x) * share, z: partner.z + (at.z - partner.z) * share };
}

/** Walks the picture of a farmer to the best spot for their work, and back. The rules keep them where they were. */
export function createStep() {
  let [x, z] = [0, 0];
  return {
    update(at: Point, wanted: Point | null, seconds: number): Point {
      const [gapX, gapZ] = [(wanted ? wanted.x - at.x : 0) - x, (wanted ? wanted.z - at.z : 0) - z];
      const gap = Math.hypot(gapX, gapZ);
      if (gap === 0) return x === 0 && z === 0 ? at : { x: at.x + x, z: at.z + z };
      const share = Math.min(1, (STEP_SPEED * seconds) / gap);
      x += gapX * share;
      z += gapZ * share;
      return { x: at.x + x, z: at.z + z };
    },
    reset(): void {
      [x, z] = [0, 0];
    },
  };
}
