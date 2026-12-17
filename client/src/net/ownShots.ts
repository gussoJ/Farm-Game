import type { GameEvent, Point } from "../../../shared/state";
import { SHOOTER } from "../../../shared/tuning";

type ShotEvent = Extract<GameEvent, { type: "shot" }>;

/** An enemy as it is drawn on this screen right now. */
export interface Drawn extends Point {
  readonly id: number;
  readonly radius: number;
}

/** Where one of the player's own seeds met an enemy on screen. */
export interface Impact extends Point {
  /** The enemy it met. */
  readonly id: number;
  /** Which way the seed flew. */
  readonly angle: number;
}

interface Flying {
  readonly event: ShotEvent;
  readonly at: number;
  /** Meters flown by the last frame. */
  readonly flown: number;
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
    return { next: to >= shot.event.distance ? null : { ...shot, flown: to }, impact: null };
  }

  return {
    /** A shot this player just fired. */
    add(event: ShotEvent, now: number): void {
      if (event.weapon === "shooter") flying = [...flying, { event, at: now, flown: 0 }];
    },
    /** Moves the seeds to `now`. Returns those that met an enemy since the last frame. */
    frame(now: number, enemies: readonly Drawn[]): readonly Impact[] {
      const moved = flying.map((shot) => fly(shot, now, enemies));
      flying = moved.flatMap(({ next }) => (next ? [next] : []));
      return moved.flatMap(({ impact }) => (impact ? [impact] : []));
    },
  };
}
