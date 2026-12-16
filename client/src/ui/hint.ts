import { distance, type Player, type Point } from "../../../shared/state";
import { TILE_REACH } from "../../../shared/tuning";

export interface Hint {
  readonly title: string;
  /** Keys stand in square brackets. */
  readonly detail: string;
  /** Where to go, while it is out of reach. */
  readonly goal: Point | null;
}

/** An arrow to something a player can already touch would only be in the way. */
export function hint(self: Player, title: string, detail: string, goal?: Point): Hint {
  return { title, detail, goal: goal && distance(self, goal) > TILE_REACH ? goal : null };
}
