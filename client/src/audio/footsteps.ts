import { tileAt } from "../../../shared/field";
import { distance, type Point } from "../../../shared/state";
import { distanceToPath } from "../scene/ground";

/** Meters between footfalls in the farmer's run. Its 0.8 second cycle has two, at 3.15 m/s and 1.18 times life size. */
export const STEP_METERS = 1.49;
/** Farther than this in one frame is being put somewhere, not walking. */
const JUMP_METERS = 1;
/** Less than this in one frame is settling, not walking. */
const STILL_METERS = 0.002;
/** Meters from the middle of a worn path that still sound like dirt. */
const PATH_REACH = 0.65;

export function surfaceAt(point: Point): "stepSoil" | "stepPath" | "stepGrass" {
  if (tileAt(point) !== null) return "stepSoil";
  return distanceToPath(point) < PATH_REACH ? "stepPath" : "stepGrass";
}

/** Returns a function to call every frame. It names the sound to play whenever a foot lands. */
export function createFootsteps() {
  let last: Point | null = null;
  let walked = 0;
  return (point: Point): ReturnType<typeof surfaceAt> | null => {
    const moved = last ? distance(last, point) : 0;
    last = point;
    if (moved < STILL_METERS || moved > JUMP_METERS) {
      walked = 0;
      return null;
    }
    walked += moved;
    if (walked < STEP_METERS) return null;
    walked -= STEP_METERS;
    return surfaceAt(point);
  };
}
