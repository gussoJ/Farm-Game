import type { GameEvent, Point } from "../../../shared/state";
import { SHOOTER } from "../../../shared/tuning";

type ShotEvent = Extract<GameEvent, { type: "shot" }>;
/** Meters short of its whole way at which a seed counts as stopped by something, past rounding. */
const STOPPED_SHORT = 0.01;

/** An enemy as it is drawn on this screen right now. */
export interface Drawn extends Point {
  readonly id: number;
  readonly radius: number;
}

/** Where one of the player's own seeds met an enemy on screen, or what stopped it short. */
export interface Impact extends Point {
  /** The enemy it met; null for a tree, rock or anything else in its way. */
  readonly id: number | null;
  /** Which way the seed flew. */
  readonly angle: number;
}

interface Flying {
  readonly event: ShotEvent;
  readonly at: number;
  /** Meters flown by the last frame. */
  readonly flown: number;
  /** Meters it would fly with nothing in the way. */
  readonly full: number;
}

/** How far along the way from `along` to `to` meters a seed first touches an enemy, or null. */
function touch({ event }: Flying, from: number, to: number, enemy: Drawn): number | null {
  const dx = enemy.x - event.x;
  const dz = enemy.z - event.z;
  const ahead = dx * Math.cos(event.angle) + dz * Math.sin(event.angle);
  const aside = -dx * Math.sin(event.angle) + dz * Math.cos(event.angle);
  if (Math.abs(aside) > enemy.radius) return null;
  const edge = ahead - Math.sqrt(enemy.radius ** 2 - aside ** 2);
  const meets = Math.max(from, edge);
  return meets <= Math.min(to, ahead + enemy.radius) ? meets : null;
}

/**
 * The player's own seeds, flown here as they are drawn, so one that reaches an enemy on this screen stops there at once.
 * Whether it hurt is still the server's to say. Bolts go through everything and tomatoes come down where aimed, so only seeds.
 */
export function createOwnShots() {
  let flying: readonly Flying[] = [];

  function fly(shot: Flying, now: number, enemies: readonly Drawn[]): { readonly next: Flying | null; readonly impact: Impact | null } {
    const to = Math.min(shot.event.distance, ((now - shot.at) / 1000) * SHOOTER.speed);
    const met = enemies
      .map((enemy) => ({ enemy, along: touch(shot, shot.flown, to, enemy) }))
      .filter((each): each is { enemy: Drawn; along: number } => each.along !== null)
      .sort((a, b) => a.along - b.along)[0];
    if (met) {
      const { x, z, angle } = shot.event;
      const impact = { id: met.enemy.id, angle, x: x + Math.cos(angle) * met.along, z: z + Math.sin(angle) * met.along };
      return { next: null, impact };
    }
    if (to < shot.event.distance) return { next: { ...shot, flown: to }, impact: null };
    // Cut short, it met something in its way: shown, so a shot behind cover is not lost without a sign.
    const { x, z, angle, distance } = shot.event;
    const stopped = distance < shot.full - STOPPED_SHORT ? { id: null, angle, x: x + Math.cos(angle) * distance, z: z + Math.sin(angle) * distance } : null;
    return { next: null, impact: stopped };
  }

  return {
    /** A shot this player just fired, which would fly `full` meters with nothing in the way. */
    add(event: ShotEvent, now: number, full: number): void {
      if (event.weapon === "shooter") flying = [...flying, { event, at: now, flown: 0, full }];
    },
    /** Moves the seeds to `now`. Returns those that met an enemy since the last frame. */
    frame(now: number, enemies: readonly Drawn[]): readonly Impact[] {
      const moved = flying.map((shot) => fly(shot, now, enemies));
      flying = moved.flatMap(({ next }) => (next ? [next] : []));
      return moved.flatMap(({ impact }) => (impact ? [impact] : []));
    },
  };
}
