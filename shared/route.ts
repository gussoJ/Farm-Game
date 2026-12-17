import { type Box, isInside } from "./movement";
import { distance, type Point } from "./state";
import { OBSTACLES, SLUG } from "./tuning";

/** How far outside an obstacle its corners are passed, in meters. Keeps rounding from putting a slug inside. */
const CORNER_MARGIN = 0.01;
/** Closer than this to a corner counts as being there, in meters. */
const ARRIVED = 0.001;

export interface Route {
  /** Where to go first. */
  readonly next: Point;
  /** Meters to the end. */
  readonly length: number;
}

/** True if a straight line runs through a box, or closer to it than a slug fits. Clips the line to the box on each axis. */
function crosses(from: Point, to: Point, box: Box): boolean {
  const axes = [
    { start: from.x - box.x, move: to.x - from.x, half: box.halfWidth + SLUG.clearance },
    { start: from.z - box.z, move: to.z - from.z, half: box.halfDepth + SLUG.clearance },
  ];
  let enter = 0;
  let leave = 1;
  for (const { start, move, half } of axes) {
    if (move === 0) {
      if (Math.abs(start) >= half) return false;
      continue;
    }
    const [first, second] = [(-half - start) / move, (half - start) / move];
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
  }
  return enter < leave;
}

/** A box someone is already inside of does not count, so a slug can always crawl out. */
function isClear(from: Point, to: Point): boolean {
  return !OBSTACLES.some(
    (box) => !isInside(from, box, SLUG.clearance) && !isInside(to, box, SLUG.clearance) && crosses(from, to, box),
  );
}

const CORNERS: readonly Point[] = OBSTACLES.flatMap(({ x, z, halfWidth, halfDepth }) => {
  const width = halfWidth + SLUG.clearance + CORNER_MARGIN;
  const depth = halfDepth + SLUG.clearance + CORNER_MARGIN;
  return [-width, width].flatMap((dx) => [-depth, depth].map((dz) => ({ x: x + dx, z: z + dz })));
});

/** Shortest way between every two corners. Obstacles never move, so this is worked out once. */
const BETWEEN: readonly (readonly number[])[] = CORNERS.reduce<readonly (readonly number[])[]>(
  (known, _, through) =>
    known.map((row) => row.map((length, to) => Math.min(length, (row[through] ?? Infinity) + (known[through]?.[to] ?? Infinity)))),
  CORNERS.map((from) => CORNERS.map((to) => (isClear(from, to) ? distance(from, to) : Infinity))),
);

/** The shortest way around everything that never moves: the well, the kitchen and the workbench. */
export function routeTo(from: Point, to: Point): Route {
  const direct = distance(from, to);
  if (isClear(from, to)) return { next: to, length: direct };
  const lastLegs = CORNERS.map((corner) => (isClear(corner, to) ? distance(corner, to) : Infinity));
  return CORNERS.reduce<Route>(
    (best, corner, index) => {
      const toCorner = distance(from, corner);
      const onward = Math.min(...lastLegs.map((leg, last) => (BETWEEN[index]?.[last] ?? Infinity) + leg));
      const length = toCorner + onward;
      // Standing on a corner, the next one is the same distance away, so this one can be skipped.
      return length < best.length && toCorner > ARRIVED && isClear(from, corner) ? { next: corner, length } : best;
    },
    { next: to, length: Infinity },
  );
}

/** The option with the shortest way to it. Going there brings a slug closer every step, so it never wavers between two. */
export function nearestByRoute<T extends Point>(from: Point, options: readonly T[]): { readonly goal: T; readonly route: Route } | null {
  return options.reduce<{ readonly goal: T; readonly route: Route } | null>((best, goal) => {
    // No way around is shorter than the straight line.
    if (best && distance(from, goal) >= best.route.length) return best;
    const route = routeTo(from, goal);
    return !best || route.length < best.route.length ? { goal, route } : best;
  }, null);
}
