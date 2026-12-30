/** Below this share of health, the screen and the sound warn. */
const LOW_HEALTH = 0.3;

/** Hurt enough to need a warning, and still standing. `most` is what this player's body can have. */
export const isLow = (hp: number, most: number): boolean => hp > 0 && hp / most < LOW_HEALTH;

/** How a bar of health or stamina is drawn: its length, as a share of the bar of a body with `usual`, and how much of it is full. */
export function meterOf(now: number, most: number, usual: number): { readonly long: number; readonly full: number } {
  return { long: most / usual, full: Math.min(1, Math.max(0, now / most)) };
}
