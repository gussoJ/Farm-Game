import { type Box, isInside } from "./movement";
import { distance, type Point } from "./state";
import { OBSTACLES, SLUG } from "./tuning";
import { FENCE, WORLD_BOUNDS } from "./world";

/** How far outside an obstacle its corners are passed, in meters. Keeps rounding from putting a slug inside. */
const CORNER_MARGIN = 0.01;
/** Closer than this to a corner counts as being there, in meters. */
const ARRIVED = 0.001;
/** Goals whose onward distances are remembered. Tiles and exits stay the same all night; players move, so old ones are dropped. */
const REMEMBERED_GOALS = 256;

export interface Route {
  /** Where to go first. */
  readonly next: Point;
  /** Meters to the end. Infinity if there is no way at all. */
  readonly length: number;
}

/** Everything on the ground that never moves: obstacles and the fence. Walls and turrets are dealt with on the way. */
const SOLIDS: readonly Box[] = [...OBSTACLES, ...FENCE];

/** True if a straight line runs through a box, or closer to it than a slug fits. Clips the line to the box on each axis. */
function crosses(from: Point, to: Point, box: Box): boolean {
  let enter = 0;
  let leave = 1;
  for (const [start, move, half] of [
    [from.x - box.x, to.x - from.x, box.halfWidth + SLUG.clearance],
    [from.z - box.z, to.z - from.z, box.halfDepth + SLUG.clearance],
  ] as const) {
    if (move === 0) {
      if (Math.abs(start) >= half) return false;
      continue;
    }
    const first = (-half - start) / move;
    const second = (half - start) / move;
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
    if (enter >= leave) return false;
  }
  return enter < leave;
}

/** A box someone is already inside of does not count, so a slug can always crawl out. */
function isClear(from: Point, to: Point): boolean {
  for (const box of SOLIDS) {
    if (crosses(from, to, box) && !isInside(from, box, SLUG.clearance) && !isInside(to, box, SLUG.clearance)) return false;
  }
  return true;
}

const isInWorld = ({ x, z }: Point) => x > WORLD_BOUNDS.minX && x < WORLD_BOUNDS.maxX && z > WORLD_BOUNDS.minZ && z < WORLD_BOUNDS.maxZ;

/** Corners a slug can stand on. Those inside something else, where two boxes meet, are left out. */
const CORNERS: readonly Point[] = SOLIDS.flatMap(({ x, z, halfWidth, halfDepth }) => {
  const width = halfWidth + SLUG.clearance + CORNER_MARGIN;
  const depth = halfDepth + SLUG.clearance + CORNER_MARGIN;
  return [-width, width].flatMap((dx) => [-depth, depth].map((dz) => ({ x: x + dx, z: z + dz })));
}).filter((corner) => isInWorld(corner) && !SOLIDS.some((box) => isInside(corner, box, SLUG.clearance)));

const COUNT = CORNERS.length;

/** Shortest way between every two corners, row by row. Obstacles never move, so this is worked out once. */
const BETWEEN: Float64Array = (() => {
  const known = new Float64Array(COUNT * COUNT);
  CORNERS.forEach((from, row) => {
    CORNERS.forEach((to, column) => {
      known[row * COUNT + column] = row === column ? 0 : isClear(from, to) ? distance(from, to) : Infinity;
    });
  });
  // Floyd and Warshall: plain loops, because this runs while a server starts.
  for (let through = 0; through < COUNT; through += 1) {
    for (let row = 0; row < COUNT; row += 1) {
      const first = known[row * COUNT + through] ?? Infinity;
      if (first === Infinity) continue;
      for (let column = 0; column < COUNT; column += 1) {
        const length = first + (known[through * COUNT + column] ?? Infinity);
        if (length < (known[row * COUNT + column] ?? Infinity)) known[row * COUNT + column] = length;
      }
    }
  }
  return known;
})();

const onward = new Map<string, Float64Array>();

/** For each corner, meters from it to the goal by the shortest way. Remembered, because most goals are asked for every tick. */
function onwardTo(goal: Point): Float64Array {
  const key = `${goal.x},${goal.z}`;
  const known = onward.get(key);
  if (known) return known;
  const lastLegs = CORNERS.map((corner) => (isClear(corner, goal) ? distance(corner, goal) : Infinity));
  const lengths = new Float64Array(COUNT).fill(Infinity);
  for (let row = 0; row < COUNT; row += 1) {
    for (let last = 0; last < COUNT; last += 1) {
      const length = (BETWEEN[row * COUNT + last] ?? Infinity) + (lastLegs[last] ?? Infinity);
      if (length < (lengths[row] ?? Infinity)) lengths[row] = length;
    }
  }
  if (onward.size >= REMEMBERED_GOALS) onward.clear();
  onward.set(key, lengths);
  return lengths;
}

/** Ways from one spot to any number of goals. The corners in sight are worked out once, on first need. */
function routesFrom(from: Point): (to: Point) => Route {
  let inSight: readonly { readonly corner: number; readonly length: number }[] | null = null;
  return (to) => {
    if (isClear(from, to)) return { next: to, length: distance(from, to) };
    // Standing on a corner, the next one is the same distance away, so this one can be skipped.
    inSight ??= CORNERS.flatMap((corner, index) => {
      const length = distance(from, corner);
      return length > ARRIVED && isClear(from, corner) ? [{ corner: index, length }] : [];
    });
    const lengths = onwardTo(to);
    return inSight.reduce<Route>(
      (best, { corner, length }) => {
        const total = length + (lengths[corner] ?? Infinity);
        return total < best.length ? { next: CORNERS[corner] ?? to, length: total } : best;
      },
      { next: to, length: Infinity },
    );
  };
}

/**
 * The shortest way from a point to a goal, around obstacles and through the fence's ways in.
 * `next` is where to walk now, `length` the meters to the goal. Walls and turrets are not in it: slugs chew walls in their way
 * (`wallInTheWay`) and step around turrets (`aroundTurret`), both in structures.ts.
 */
export function routeTo(from: Point, to: Point): Route {
  return routesFrom(from)(to);
}

/** The option with the shortest way to it. Going there brings a slug closer every step, so it never wavers between two. */
export function nearestByRoute<T extends Point>(from: Point, options: readonly T[]): { readonly goal: T; readonly route: Route } | null {
  const routeOf = routesFrom(from);
  return options.reduce<{ readonly goal: T; readonly route: Route } | null>((best, goal) => {
    // No way around is shorter than the straight line.
    if (best && distance(from, goal) >= best.route.length) return best;
    const route = routeOf(goal);
    return !best || route.length < best.route.length ? { goal, route } : best;
  }, null);
}
