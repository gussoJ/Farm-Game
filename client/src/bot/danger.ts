import { tileCenter } from "../../../shared/field";
import type { View } from "../../../shared/snapshot";
import { BLOATED } from "../../../shared/tuning";
import { type Axis, type MoveInput, type Point } from "../../../shared/state";

/** How far a slug lunges, and how wide, in meters. No lane is drawn for it: the bot reads the slug rearing up, as a player would. */
const LUNGE_LENGTH = 3;
const LUNGE_HALF_WIDTH = 0.6;
/** How wide a crow's dive is, in meters. */
const DIVE_HALF_WIDTH = 0.7;
/** Extra room the bot keeps from a lane, in meters. */
const MARGIN = 0.4;

/** A stretch of ground an attack is about to cross. */
interface Lane {
  readonly from: Point;
  readonly to: Point;
  readonly halfWidth: number;
}

/** Every attack that is telegraphed right now: slugs rearing up, bloated ones swelling, crows about to dive or diving. */
export function lanesOf(view: View): readonly Lane[] {
  const lunges = view.slugs
    .filter(({ act, bloated }) => !bloated && (act === "windup" || act === "lunge"))
    .map((slug) => ({
      from: slug,
      to: { x: slug.x + Math.cos(slug.angle) * LUNGE_LENGTH, z: slug.z + Math.sin(slug.angle) * LUNGE_LENGTH },
      halfWidth: LUNGE_HALF_WIDTH,
    }));
  const dives = view.crows.flatMap((crow) =>
    (crow.act === "mark" || crow.act === "dive") && crow.target !== null
      ? [{ from: crow, to: tileCenter(crow.target), halfWidth: DIVE_HALF_WIDTH }]
      : [],
  );
  // A ring is a lane that goes nowhere.
  const rings = view.slugs.filter(({ act, bloated }) => bloated && act === "windup").map((slug) => ({ from: slug, to: slug, halfWidth: BLOATED.radius }));
  return [...lunges, ...dives, ...rings];
}

/** Where on the lane's middle line a point is closest, and how far that is. */
function closest({ from, to }: Lane, point: Point): { readonly spot: Point; readonly gap: number } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = dx * dx + dz * dz;
  const share = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.z - from.z) * dz) / length));
  const spot = { x: from.x + dx * share, z: from.z + dz * share };
  return { spot, gap: Math.hypot(point.x - spot.x, point.z - spot.z) };
}

const axis = (value: number): Axis => (Math.abs(value) < 0.38 ? 0 : value > 0 ? 1 : -1);

/** The way out of the lane the bot stands in, sideways from it. Null when it stands in none. */
export function wayOut(view: View, self: Point): MoveInput | null {
  for (const lane of lanesOf(view)) {
    const { spot, gap } = closest(lane, self);
    if (gap > lane.halfWidth + MARGIN) continue;
    const isRing = lane.from === lane.to;
    const across = isRing ? { x: self.x - spot.x, z: self.z - spot.z } : { x: -(lane.to.z - lane.from.z), z: lane.to.x - lane.from.x };
    const side = (self.x - spot.x) * across.x + (self.z - spot.z) * across.z >= 0 ? 1 : -1;
    const length = Math.hypot(across.x, across.z) || 1;
    const way = { x: axis((across.x * side) / length), z: axis((across.z * side) / length) };
    return way.x === 0 && way.z === 0 ? { x: 1, z: 0 } : way;
  }
  return null;
}
