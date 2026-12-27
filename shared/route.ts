import { type Box, isInside } from "./movement";
import { distance, type Point } from "./state";
import { SLUG } from "./tuning";
import { fenceFor, HOME_ONLY, landKey, type Owned, WORLD_BOUNDS, WORLD_OBSTACLES } from "./world";

/** How far outside an obstacle its corners are passed, in meters. Keeps rounding from putting a slug inside. */
const CORNER_MARGIN = 0.01;
/** Closer than this to a corner counts as being there, in meters. */
const ARRIVED = 0.001;
/** Goals whose onward distances are remembered, for each combination of land. Tiles and exits stay the same all night; players move, so old ones are dropped. */
const REMEMBERED_GOALS = 256;

export interface Route {
  /** Where to go first. */
  readonly next: Point;
  /** Meters to the end. Infinity if there is no way at all. */
  readonly length: number;
}

/** The fixed things of the world for one combination of land: obstacles, the fence, and the shortest ways between their corners. */
interface Graph {
  readonly solids: readonly Box[];
  readonly corners: readonly Point[];
  /** Shortest way between every two corners, row by row. */
  readonly between: Float64Array;
  /** For each goal asked for, meters from each corner to it. */
  readonly onward: Map<string, Float64Array>;
}

/** True if a straight line comes closer to a box than `clearance`. Clips the line to the box on each axis. */
function crosses(from: Point, to: Point, box: Box, clearance: number): boolean {
  let enter = 0;
  let leave = 1;
  for (const [start, move, half] of [
    [from.x - box.x, to.x - from.x, box.halfWidth + clearance],
    [from.z - box.z, to.z - from.z, box.halfDepth + clearance],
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

/**
 * Whether a slug can walk straight from one spot to the other. Against a box, or going to someone who is, only the box itself is
 * in the way, so a slug never takes a fence it is pressed against for open ground. A box one of them is inside of does not count,
 * so a slug can always crawl out.
 */
function isClear(solids: readonly Box[], from: Point, to: Point): boolean {
  for (const box of solids) {
    // First what rules out nearly every box: this runs many times a tick.
    if (!crosses(from, to, box, SLUG.clearance)) continue;
    const isAt = (margin: number) => isInside(from, box, margin) || isInside(to, box, margin);
    if (!isAt(SLUG.clearance) || (crosses(from, to, box, 0) && !isAt(0))) return false;
  }
  return true;
}

const isInWorld = ({ x, z }: Point) => x > WORLD_BOUNDS.minX && x < WORLD_BOUNDS.maxX && z > WORLD_BOUNDS.minZ && z < WORLD_BOUNDS.maxZ;

/** Corners a slug can stand on. Those inside something else, where two boxes meet, are left out. */
function cornersOf(solids: readonly Box[]): readonly Point[] {
  return solids
    .flatMap(({ x, z, halfWidth, halfDepth }) => {
      const width = halfWidth + SLUG.clearance + CORNER_MARGIN;
      const depth = halfDepth + SLUG.clearance + CORNER_MARGIN;
      return [-width, width].flatMap((dx) => [-depth, depth].map((dz) => ({ x: x + dx, z: z + dz })));
    })
    .filter((corner) => isInWorld(corner) && !solids.some((box) => isInside(corner, box, SLUG.clearance)));
}

/** Shortest way between every two corners. Floyd and Warshall, in plain loops, because this runs while a server starts. */
function shortestBetween(solids: readonly Box[], corners: readonly Point[]): Float64Array {
  const count = corners.length;
  const known = new Float64Array(count * count);
  corners.forEach((from, row) => {
    corners.forEach((to, column) => {
      known[row * count + column] = row === column ? 0 : isClear(solids, from, to) ? distance(from, to) : Infinity;
    });
  });
  for (let through = 0; through < count; through += 1) {
    for (let row = 0; row < count; row += 1) {
      const first = known[row * count + through] ?? Infinity;
      if (first === Infinity) continue;
      for (let column = 0; column < count; column += 1) {
        const length = first + (known[through * count + column] ?? Infinity);
        if (length < (known[row * count + column] ?? Infinity)) known[row * count + column] = length;
      }
    }
  }
  return known;
}

const graphs = new Map<string, Graph>();

/** The graph for the land owned. Worked out once for each combination, on first need: there are at most sixteen. */
function graphFor(land: Owned): Graph {
  const key = landKey(land);
  const known = graphs.get(key);
  if (known) return known;
  const solids = [...WORLD_OBSTACLES, ...fenceFor(land)];
  const corners = cornersOf(solids);
  const graph = { solids, corners, between: shortestBetween(solids, corners), onward: new Map<string, Float64Array>() };
  graphs.set(key, graph);
  return graph;
}

/** For each corner, meters from it to the goal by the shortest way. Remembered, because most goals are asked for every tick. */
function onwardTo({ solids, corners, between, onward }: Graph, goal: Point): Float64Array {
  const key = `${goal.x},${goal.z}`;
  const known = onward.get(key);
  if (known) return known;
  const count = corners.length;
  const lastLegs = corners.map((corner) => (isClear(solids, corner, goal) ? distance(corner, goal) : Infinity));
  const lengths = new Float64Array(count).fill(Infinity);
  for (let row = 0; row < count; row += 1) {
    for (let last = 0; last < count; last += 1) {
      const length = (between[row * count + last] ?? Infinity) + (lastLegs[last] ?? Infinity);
      if (length < (lengths[row] ?? Infinity)) lengths[row] = length;
    }
  }
  if (onward.size >= REMEMBERED_GOALS) onward.clear();
  onward.set(key, lengths);
  return lengths;
}

/** Ways from one spot to any number of goals. The corners in sight are worked out once, on first need. */
function routesFrom(from: Point, land: Owned): (to: Point) => Route {
  const graph = graphFor(land);
  const { solids, corners } = graph;
  let inSight: readonly { readonly corner: number; readonly length: number }[] | null = null;
  return (to) => {
    if (isClear(solids, from, to)) return { next: to, length: distance(from, to) };
    // Standing on a corner, the next one is the same distance away, so this one can be skipped.
    inSight ??= corners.flatMap((corner, index) => {
      const length = distance(from, corner);
      return length > ARRIVED && isClear(solids, from, corner) ? [{ corner: index, length }] : [];
    });
    const lengths = onwardTo(graph, to);
    return inSight.reduce<Route>(
      (best, { corner, length }) => {
        const total = length + (lengths[corner] ?? Infinity);
        return total < best.length ? { next: corners[corner] ?? to, length: total } : best;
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
export function routeTo(from: Point, to: Point, land: Owned = HOME_ONLY): Route {
  return routesFrom(from, land)(to);
}

/** The option with the shortest way to it. Going there brings a slug closer every step, so it never wavers between two. */
export function nearestByRoute<T extends Point>(
  from: Point,
  options: readonly T[],
  land: Owned = HOME_ONLY,
): { readonly goal: T; readonly route: Route } | null {
  const routeOf = routesFrom(from, land);
  return options.reduce<{ readonly goal: T; readonly route: Route } | null>((best, goal) => {
    // No way around is shorter than the straight line.
    if (best && distance(from, goal) >= best.route.length) return best;
    const route = routeOf(goal);
    return !best || route.length < best.route.length ? { goal, route } : best;
  }, null);
}
