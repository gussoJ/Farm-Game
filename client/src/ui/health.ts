import { bodyIn, type Turned } from "../../../shared/skills";
import type { Phase, Slot } from "../../../shared/state";

/** Below this share of health, the screen and the sound warn. */
const LOW_HEALTH = 0.3;

/** Hurt enough to need a warning, and still standing. `most` is what this player's body can have. */
export const isLow = (hp: number, most: number): boolean => hp > 0 && hp / most < LOW_HEALTH;

/** How a bar of health or stamina is drawn: its length, as a share of the bar of a body with `usual`, and how much of it is full. */
export function meterOf(now: number, most: number, usual: number): { readonly long: number; readonly full: number } {
  return { long: most / usual, full: Math.min(1, Math.max(0, now / most)) };
}

/** Last stand still waits tonight for this seat: it has the knack, and no hit has used it up. A server from before it tells nothing, and nothing is shown. */
export function standsReady(view: Turned & { readonly phase: Phase; readonly stood?: readonly Slot[] }, slot: Slot): boolean {
  return view.phase === "night" && view.stood !== undefined && bodyIn(view).knacks.lastStand && !view.stood.includes(slot);
}
