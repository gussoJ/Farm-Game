import { type ExtraId, extraOf, lookOf } from "../../../shared/looks";
import type { GameEvent, Player, Slot } from "../../../shared/state";

/** A whoopee cushion takes this long to fill again, in milliseconds. A joke told at every dodge is none. */
const FILL_MS = 5000;
/** The peg leg squeaks at every so many footfalls. */
const SQUEAK_STEPS = 6;

/** What the rare things one wears are heard doing. */
export function createWornSounds() {
  const emptied = new Map<Slot, number>();
  let steps = 0;
  return {
    /** Whether this event sets somebody's whoopee cushion off, at `now` in milliseconds. */
    goesOff(event: GameEvent, players: readonly Player[], now: number): boolean {
      if (event.type !== "rolled") return false;
      const wearer = players.find(({ slot }) => slot === event.slot);
      if (!wearer || extraOf(lookOf(wearer)) !== "whoopee" || now - (emptied.get(event.slot) ?? -Infinity) < FILL_MS) return false;
      emptied.set(event.slot, now);
      return true;
    },
    /** Call at every footfall of whoever wears `extra`. */
    squeaksAt(extra: ExtraId | null): boolean {
      steps += 1;
      return extra === "pegLeg" && steps % SQUEAK_STEPS === 0;
    },
  };
}
