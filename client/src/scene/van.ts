import { vanArrives } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import { Group, Mesh } from "three";
import type { Phase } from "../../../shared/state";
import { DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, VAN_ARRIVES } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { toonMaterial } from "../art/toon";
import { PARKED_AT, roadAt } from "./road";

/** Seconds from the woods to the crate, and again from the crate to the woods. */
export const DRIVE_SECONDS = 7;
/** Seconds the van waits after the day ends, while the crate is emptied into it. */
export const LOAD_SECONDS = 1.6;
/** Room the van takes up, in meters. */
export const VAN_SIZE = { width: 2, length: 4.4 } as const;
/** How quickly the picture follows the farm's clock, per second. Hides the small corrections the server sends. */
const CLOCK_RATE = 5;
/** Further off than this is a new place in time, such as joining or the next morning, and is not driven to. */
const CLOCK_JUMP = 20;
/** How much the body rises and dips on its wheels, as a share of its height. */
const BOUNCE_SIZE = 0.07;
/** Nose down while braking, in radians. */
const BRAKE_LEAN = 0.035;
/** A parked engine keeps trembling a little. */
const TREMBLE = { size: 0.004, speed: 34 } as const;

/** Seconds since the day began, counting on through dusk and night. Morning stands still before all of it. */
export function timeOfDay(phase: Phase, secondsLeft: number): number {
  switch (phase) {
    case "morning":
      return -1;
    case "day":
      return DAY_SECONDS - secondsLeft;
    case "dusk":
      return DAY_SECONDS + DUSK_SECONDS - secondsLeft;
    case "night":
      return DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS - secondsLeft;
  }
}

export interface VanSpot {
  /** How far along the road, from 0 to 1. */
  readonly share: number;
  /** Up and down on its wheels, about -1 to 1. */
  readonly bounce: number;
  /** How hard it brakes or speeds up, from -1 to 1. */
  readonly push: number;
}

/** Two glad hops on arriving, then still. */
function hops(seconds: number): number {
  return seconds < 0 ? 0 : Math.sin(seconds * 11) * Math.exp(-seconds * 1.9) * Math.min(1, seconds * 8);
}

/**
 * Where the van is at a time of day, or null when it is away. Depends on nothing but the clock,
 * so someone who joins in the middle of the day sees it exactly where everyone else does.
 */
export function vanAt(time: number, arrives = VAN_ARRIVES, leaves = DAY_SECONDS): VanSpot | null {
  const arriving = (time - (arrives - DRIVE_SECONDS)) / DRIVE_SECONDS;
  if (arriving < 0) return null;
  if (arriving < 1) return { share: PARKED_AT * (1 - (1 - arriving) ** 2), bounce: 0, push: -arriving };
  const parked = time - arrives;
  const leaving = (time - leaves - LOAD_SECONDS) / DRIVE_SECONDS;
  // The nose comes back up as the bounce begins, so the stop itself has no jerk.
  if (leaving <= 0) return { share: PARKED_AT, bounce: hops(parked), push: -Math.exp(-parked * 6) };
  return leaving < 1 ? { share: PARKED_AT + (1 - PARKED_AT) * leaving ** 2, bounce: 0, push: Math.min(1, leaving * 5) * (1 - leaving) } : null;
}

export interface VanTimes {
  readonly arrives: number;
  readonly leaves: number;
}
const USUAL_TIMES: VanTimes = { arrives: VAN_ARRIVES, leaves: DAY_SECONDS };

/** When the van comes and goes today, as the farm says. */
export function vanTimes(farm: Pick<View, "report">): VanTimes {
  return { arrives: vanArrives(farm), leaves: farm.report.vanLeaves ?? DAY_SECONDS };
}

export function createVan(models: Models) {
  const group = new Group();
  const body = new Mesh(models.prop("Van"), toonMaterial());
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  let shown: number | null = null;

  return {
    group,
    /** Seconds into the day when the van comes and when it leaves: earlier than usual for a full order. */
    update(time: number, seconds: number, { arrives, leaves }: VanTimes = USUAL_TIMES): void {
      shown = shown === null || Math.abs(time - shown) > CLOCK_JUMP ? time : shown + (time - shown) * (1 - Math.exp(-CLOCK_RATE * seconds));
      const spot = vanAt(shown, arrives, leaves);
      group.visible = spot !== null;
      if (!spot) return;
      const { x, z, heading } = roadAt(spot.share);
      group.position.set(x, 0, z);
      group.rotation.y = heading;
      const tremble = Math.sin(shown * TREMBLE.speed) * TREMBLE.size;
      // Stretching from the ground up keeps the wheels down while the body moves.
      body.scale.y = 1 + spot.bounce * BOUNCE_SIZE + tremble;
      body.rotation.x = -spot.push * BRAKE_LEAN;
    },
  };
}
