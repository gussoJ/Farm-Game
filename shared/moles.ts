// The mole: comes up inside the fence, blinks, bites and goes under again (docs/PHASE8.md, section 2).
import { angleTo, type StepPests } from "./enemies";
import type { Farm, Mole, Point } from "./state";
import { MOLE, MOST_MOLES } from "./tuning";

/** Under ground it is a mound: no shot, trap, turret or boot reaches it. */
export const isUp = ({ act }: Pick<Mole, "act">): boolean => act !== "tunnel" && act !== "dive";

/** One more mole, unless the farm has its most already. The one kept away does not come at all; the wave counts it as come. */
export function spawnMole(farm: Farm, at: Point): Farm {
  if (farm.moles.length >= MOST_MOLES) return farm;
  const mole: Mole = { ...at, id: farm.nextId, hp: MOLE.hp, maxHp: MOLE.hp, act: "tunnel", since: 0, angle: angleTo(at, { x: 0, z: 0 }), slowed: 0, bites: 0 };
  return { ...farm, nextId: farm.nextId + 1, moles: [...farm.moles, mole] };
}

/** Does nothing yet. */
export const stepMoles: StepPests = (moved) => moved;
