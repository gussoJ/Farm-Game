import type { Slot } from "../../shared/state";
import { PLAYER_SLOTS } from "../../shared/tuning";

/** The last player token to sit in each seat, so people keep their outfit color between visits. */
export type Seats = Readonly<Partial<Record<Slot, string>>>;

/** Picks a seat for `token`, or null if the farm is full. A player already sitting down gets their own seat back. */
export function pickSeat(token: string, remembered: Seats, taken: ReadonlyMap<Slot, string>): Slot | null {
  const current = PLAYER_SLOTS.find((slot) => taken.get(slot) === token);
  if (current !== undefined) return current;
  const free = PLAYER_SLOTS.filter((slot) => !taken.has(slot));
  return free.find((slot) => remembered[slot] === token) ?? free.find((slot) => !remembered[slot]) ?? free[0] ?? null;
}
