// The last player falls and the night is decided, but the morning waits a moment, so they can read what got them.
import { stepCrows } from "./crows";
import { stepLobs } from "./lobs";
import { endNight, loseLoot } from "./phases";
import type { Farm, World } from "./state";
import { BOTH_DOWN_CROPS_LOST, LAST_FALL_SECONDS } from "./tuning";

/** Pests on the ground stop where they are and crows make for the trees, so nothing more can be lost. What is stunned or on its back stays so. */
function standDown(farm: Farm): Farm {
  return {
    ...farm,
    slugs: farm.slugs.map((slug) => ({ ...slug, act: "crawl", since: 0 })),
    beetles: farm.beetles.map((beetle) => (beetle.act === "flipped" ? beetle : { ...beetle, act: "march", since: 0 })),
    spitters: farm.spitters.map((spitter) => ({ ...spitter, act: "creep", since: 0 })),
    moles: farm.moles.map((mole) => ({ ...mole, act: "tunnel", since: 0 })),
    harvesters: farm.harvesters.map((harvester) => ({ ...harvester, act: "run", since: 0 })),
    // Marked as having called, or a hurt queen would call for help on her way out.
    crows: farm.crows.map((crow) => ({ ...crow, act: "leave", since: 0, target: null, marks: [], called: true, full: true })),
  };
}

/** The tick on which nobody is left standing. */
export function lastFall(world: World): World {
  return { ...world, farm: standDown(loseLoot(world.farm)), shots: [], lastFall: LAST_FALL_SECONDS };
}

/** The morning a decided night ends in, or null while it is not decided. */
export function dawnAfterFall({ lastFall: left, ...world }: World): World | null {
  return left === undefined ? null : endNight(world, BOTH_DOWN_CROPS_LOST);
}

/** One tick of the wait: crows fly off and globs land, and that is all. */
export function stepLastFall(world: World, seconds: number): World {
  const left = (world.lastFall ?? 0) - seconds;
  if (left <= 1e-9) return dawnAfterFall(world) ?? world;
  const { farm, events } = stepCrows(stepLobs({ farm: world.farm, events: [], hazards: [] }, seconds), seconds);
  // The clock keeps going, because the clients' clocks do.
  return { ...world, farm: { ...farm, secondsLeft: Math.max(0, farm.secondsLeft - seconds) }, events: [...world.events, ...events], lastFall: left };
}
