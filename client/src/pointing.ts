import { squareCenter } from "../../shared/field";
import { type Buildable, distance, nearest, type Point, type Structure } from "../../shared/state";
import { TILE_SIZE } from "../../shared/tuning";

/** Where the pointer is at this many meters above the ground. Null when it points past the horizon. */
export type PointedAt = (height: number) => Point | null;

/** Pointing this close to a flying crow means the crow, in meters. Wide enough to lead a shot. */
const CROW_REACH = 1.6;
/** Steps in height at which something standing is looked for, in meters. */
const STEP = 0.2;
/** How tall each thing is, how wide around its middle, and how far that middle is from the square's, in meters. */
const BODIES: Readonly<Record<Buildable, { readonly height: number; readonly radius: number; readonly offset: number }>> = {
  wall: { height: 0.8, radius: 0.65, offset: 0 },
  turret: { height: 1.8, radius: 0.5, offset: 0 },
  sprinkler: { height: 1.1, radius: 0.35, offset: -TILE_SIZE * 0.41 },
};

/**
 * The spot on the ground the player means. A crow is drawn up in the air, so on the screen it covers ground that is
 * further away than the crow itself. Pointing at the bird has to mean the place below it.
 */
export function aimAt(pointed: PointedAt, crows: readonly (Point & { readonly height: number })[]): Point | null {
  const inTheAir = crows.flatMap(({ x, z, height }) => {
    const spot = height > 0 ? pointed(height) : null;
    return spot ? [{ ...spot, away: distance(spot, { x, z }) }] : [];
  });
  const closest = inTheAir.reduce<(typeof inTheAir)[number] | null>((best, each) => (!best || each.away < best.away ? each : best), null);
  return closest && closest.away <= CROW_REACH ? { x: closest.x, z: closest.z } : pointed(0);
}

/** The square of whatever the pointer is drawn over, from its foot to its top. */
export function standingAt(pointed: PointedAt, structures: readonly Structure[]): number | null {
  const covered = structures.flatMap(({ kind, square }) => {
    const { height, radius, offset } = BODIES[kind];
    const { x, z } = squareCenter(square);
    const foot = { x: x + offset, z: z + offset };
    const levels = Array.from({ length: Math.floor(height / STEP) + 1 }, (_, index) => index * STEP);
    const spots = levels.flatMap((level) => pointed(level) ?? []);
    return spots.some((spot) => distance(spot, foot) <= radius) ? [{ ...foot, square }] : [];
  });
  const ground = pointed(0);
  return (ground && nearest(ground, covered)?.square) ?? null;
}
