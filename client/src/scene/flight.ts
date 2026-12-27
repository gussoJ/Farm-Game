import type { Point, Slot } from "../../../shared/state";
import { BLUNDERBUSS, CROSSBOW, CROW, MORTAR, SHOOTER, TICK_HZ, TURRET } from "../../../shared/tuning";

/** What flies: the Seed Shooter's seeds, the crossbow's bolts, the mortar's tomatoes, the turret's pellets, the blunderbuss's pumpkin seeds and a slug shot's ball. */
export type ShotLook = "seed" | "bolt" | "tomato" | "pellet" | "pumpkin" | "slug";

const SPEED = { seed: SHOOTER.speed, bolt: CROSSBOW.speed, pellet: TURRET.speed, pumpkin: BLUNDERBUSS.speed, slug: BLUNDERBUSS.speed } as const;
/** The server has already moved a shot by one step when it tells about it. */
const HEAD_START = 1 / TICK_HZ;
/** Shots at something on the ground settle to this height, in the middle of a slug, in meters. */
const LOW = 0.6;
/** The middle of a crow above its own height, in meters. */
const CROW_MIDDLE = 0.3;
/** How far ahead a shot notices a crow in its way, in meters. */
const NOTICE = 6;
/** A bolt that hits nothing sinks into the ground over its last meters. */
const SINK = 2.6;
const IN_GROUND = 0.12;
/** How high a tomato rises, in meters: a little for a short throw, more for a long one. */
const ARC = { least: 1.3, perMeter: 0.2 } as const;
/** How long a tomato waits on the ground for the server to say that it burst, in seconds. */
export const BURST_PATIENCE = 0.3;

export interface Path {
  /** Meters along the way, from where the shooter stood. */
  readonly along: number;
  /** Seconds until it is over. 0 or less once it is. */
  readonly left: number;
}

export const speedOf = (look: ShotLook, distance: number): number => (look === "tomato" ? distance / MORTAR.flightSeconds : SPEED[look]);

/** Where a shot is this long after it was announced, so that the picture arrives when the server says it hit. */
export function pathAt(look: ShotLook, distance: number, age: number): Path {
  const speed = speedOf(look, distance);
  const seconds = look === "tomato" ? MORTAR.flightSeconds : distance / speed;
  const flown = Math.min(seconds, age + HEAD_START);
  return { along: look === "tomato" && distance === 0 ? 0 : speed * flown, left: seconds - age - HEAD_START };
}

/** Meters above the ground for a lobbed shot, `share` of the way along. Starts at `from` and ends on the ground. */
export function arcHeight(share: number, from: number, distance: number): number {
  const t = Math.min(1, Math.max(0, share));
  return from * (1 - t) + (ARC.least + distance * ARC.perMeter) * 4 * t * (1 - t);
}

interface Flying extends Point {
  readonly height: number;
}

/** The rules hit crows at any height, so a shot rises to meet the one in its way. Returns the height to head for. */
export function wantedHeight(look: ShotLook, { x, z }: Point, angle: number, metersLeft: number, crows: readonly Flying[]): number {
  let height = look === "bolt" && metersLeft < SINK ? IN_GROUND + (LOW - IN_GROUND) * (metersLeft / SINK) : LOW;
  // Turrets ignore crows.
  if (look === "pellet") return height;
  let closest = NOTICE;
  for (const crow of crows) {
    const ahead = (crow.x - x) * Math.cos(angle) + (crow.z - z) * Math.sin(angle);
    const aside = Math.abs((crow.z - z) * Math.cos(angle) - (crow.x - x) * Math.sin(angle));
    if (aside > CROW.radius || ahead < -CROW.radius || ahead > closest) continue;
    closest = ahead;
    height = crow.height + CROW_MIDDLE;
  }
  return height;
}

/** Whether a hit by this player, or by a turret for null, can have been this shot. */
export const isFrom = (shooter: Slot | null, look: ShotLook, slot: Slot | null): boolean => shooter === slot && look !== "tomato";
