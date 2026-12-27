// When something new stands in the world for good, a farm saved before may have built where it stands now.
import type { Farm } from "./state";
import { gapBetween, squareBox, WORLD_OBSTACLES } from "./world";

/** Whether something of the world stands on any part of this square. Nothing can be built on such a square. */
const isCovered = (square: number): boolean => WORLD_OBSTACLES.some((each) => gapBetween(squareBox(square), each) < 0);

/**
 * Puts back into stock whatever a farm built on a square the world now covers, and gives back the seed of a thornbush there.
 * A damaged wall comes back whole: the farm did nothing to lose it. A turret or a sprinkler is in stock once it no longer stands.
 */
export function clearCovered(farm: Farm): Farm {
  const structures = farm.structures.filter(({ square }) => !isCovered(square));
  const thorns = farm.thorns.filter(({ square }) => !isCovered(square));
  if (structures.length === farm.structures.length && thorns.length === farm.thorns.length) return farm;
  const back = (fits: (built: Farm["structures"][number]) => boolean): number => farm.structures.filter((each) => !structures.includes(each) && fits(each)).length;
  return {
    ...farm,
    structures,
    thorns,
    walls: farm.walls + back(({ kind, shell }) => kind === "wall" && !shell),
    gadgets: { glueTrap: farm.gadgets.glueTrap + back(({ kind }) => kind === "glueTrap"), shellWall: farm.gadgets.shellWall + back(({ shell }) => shell === true) },
    seeds: { ...farm.seeds, thornbush: farm.seeds.thornbush + farm.thorns.length - thorns.length },
  };
}
