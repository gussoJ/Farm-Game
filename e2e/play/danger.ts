// Where to step to get out of what is about to hurt: the bot's lunges and dives, plus charges, slams and globs.
import { wayOut } from "../../client/src/bot/danger";
import type { View } from "../../shared/snapshot";
import { type Axis, distance, type MoveInput, type Point } from "../../shared/state";
import { BEETLE, SPITTER } from "../../shared/tuning";

/** Extra room kept from what is coming, in meters: about a player's width. */
const MARGIN = 0.6;

const axis = (value: number): Axis => (Math.abs(value) < 0.38 ? 0 : value > 0 ? 1 : -1);

/** One step straight away from `from`. */
function awayFrom(from: Point, self: Point): MoveInput {
  const dx = self.x - from.x;
  const dz = self.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.05) return { x: 1, z: 0 };
  const way = { x: axis(dx / length), z: axis(dz / length) };
  return way.x === 0 && way.z === 0 ? { x: 1, z: 0 } : way;
}

/** Sideways out of a straight lane from `from` along `angle`, or null when not in it. */
function outOfLane(from: Point, angle: number, length: number, halfWidth: number, self: Point): MoveInput | null {
  const along = (self.x - from.x) * Math.cos(angle) + (self.z - from.z) * Math.sin(angle);
  const across = -(self.x - from.x) * Math.sin(angle) + (self.z - from.z) * Math.cos(angle);
  if (along < -halfWidth || along > length || Math.abs(across) > halfWidth) return null;
  const side = across >= 0 ? 1 : -1;
  const way = { x: axis(-Math.sin(angle) * side), z: axis(Math.cos(angle) * side) };
  return way.x === 0 && way.z === 0 ? { x: 1, z: 0 } : way;
}

/** The way out of the nearest danger, or null when nothing threatens `self`. */
export function escape(view: View, self: Point): MoveInput | null {
  const lob = view.lobs.find(({ to }) => distance(to, self) < SPITTER.globRadius + MARGIN);
  if (lob) return awayFrom(lob.to, self);
  for (const beetle of view.beetles) {
    if (beetle.act === "raise" && distance(beetle, self) < BEETLE.slamRadius + MARGIN) return awayFrom(beetle, self);
    if (beetle.act !== "scrape" && beetle.act !== "charge") continue;
    const way = outOfLane(beetle, beetle.angle, BEETLE.chargeMeters, BEETLE.chargeRadius + MARGIN, self);
    if (way) return way;
  }
  return wayOut(view, self);
}
