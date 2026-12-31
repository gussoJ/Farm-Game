// The harvester pest: runs for the crop worth most and off with it, or across the farm with a gold sack (docs/PHASE8.md, section 3).
import { angleTo, type StepPests } from "./enemies";
import type { Farm, Harvester, Point } from "./state";
import { HARVESTER } from "./tuning";

export function spawnHarvester(farm: Farm, at: Point, isLoaded = false): Farm {
  const harvester: Harvester = { ...at, id: farm.nextId, hp: HARVESTER.hp, maxHp: HARVESTER.hp, act: "run", since: 0, angle: angleTo(at, { x: 0, z: 0 }), slowed: 0, loot: null, ...(isLoaded && { loaded: true }) };
  return { ...farm, nextId: farm.nextId + 1, harvesters: [...farm.harvesters, harvester] };
}

/** Does nothing yet. */
export const stepHarvesters: StepPests = (moved) => moved;
