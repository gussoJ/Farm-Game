import type { Gun, Weapon } from "./state";
import { testWorld } from "./testWorld";
import { gunOf } from "./weapons";

const { farm } = testWorld({ farm: { weapons: { crossbow: 1, mortar: 1, blunderbuss: 1, wobbler: 1 } } });

function made(weapon: Weapon): Gun {
  const gun = gunOf(weapon, farm);
  if (!gun) throw new Error(`no ${weapon}`);
  return gun;
}

/** Every weapon at level 1 in the hands of someone without skills. */
export const knownGuns: Readonly<Record<Weapon, Gun>> = {
  shooter: made("shooter"),
  crossbow: made("crossbow"),
  mortar: made("mortar"),
  blunderbuss: made("blunderbuss"),
  wobbler: made("wobbler"),
};
