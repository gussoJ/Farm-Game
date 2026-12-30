import { squareCenter } from "../../shared/field";
import { type Buildable, distance, nearest, type Point, type Structure } from "../../shared/state";
import { CROW, CROW_AIM_REACH, TILE_SIZE } from "../../shared/tuning";

/** Where the pointer is at this many meters above the ground. Null when it points past the horizon. */
export type PointedAt = (height: number) => Point | null;

/** The top of a crow's head, above the height it flies at, in meters. */
const CROW_TOP = 1.6;
/** Steps in height at which something is looked for, in meters. */
const STEP = 0.2;
const levelsUpTo = (height: number): readonly number[] => Array.from({ length: Math.floor(height / STEP) + 1 }, (_, index) => index * STEP);
/** How tall each thing is, how wide around its middle, and how far that middle is from the square's, in meters. */
/** Every make of turret stands on the same post. */
const POST = { height: 1.8, radius: 0.5, offset: 0 } as const;
const BODIES: Readonly<Record<Buildable, { readonly height: number; readonly radius: number; readonly offset: number }>> = {
  wall: { height: 0.8, radius: 0.65, offset: 0 },
  ...{ turret: POST, mortarTurret: POST, boltThrower: POST, crowRattle: POST },
  sprinkler: { height: 1.1, radius: 0.35, offset: -TILE_SIZE * 0.41 },
  glueTrap: { height: 0.2, radius: 0.6, offset: 0 },
  shellWall: { height: 0.8, radius: 0.65, offset: 0 },
};

/**
 * The spot on the ground the player means. A crow is drawn up in the air, so on the screen it covers ground that is
 * further away than the crow itself. Pointing anywhere between its shadow and its head has to mean the place below it.
 * A crow circling higher than any shot is not aimed at, as shots pass below it.
 */
export function aimAt(pointed: PointedAt, crows: readonly (Point & { readonly height: number })[]): Point | null {
  const passed = crows.filter(({ height }) => height < CROW.reachHeight).flatMap((crow) => levelsUpTo(crow.height + CROW_TOP).flatMap((level) => {
    const spot = pointed(level);
    return spot ? [{ ...spot, away: distance(spot, crow) }] : [];
  }));
  const closest = passed.reduce<(typeof passed)[number] | null>((best, each) => (!best || each.away < best.away ? each : best), null);
  return closest && closest.away <= CROW_AIM_REACH ? { x: closest.x, z: closest.z } : pointed(0);
}

/** The square of whatever the pointer is drawn over, from its foot to its top. */
export function standingAt(pointed: PointedAt, structures: readonly Structure[]): number | null {
  const covered = structures.flatMap(({ kind, square }) => {
    const { height, radius, offset } = BODIES[kind];
    const { x, z } = squareCenter(square);
    const foot = { x: x + offset, z: z + offset };
    const spots = levelsUpTo(height).flatMap((level) => pointed(level) ?? []);
    return spots.some((spot) => distance(spot, foot) <= radius) ? [{ ...foot, square }] : [];
  });
  const ground = pointed(0);
  return (ground && nearest(ground, covered)?.square) ?? null;
}
