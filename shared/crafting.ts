import { type CropCounts, type CropId, distance, type Farm, NO_CROPS, type Player, type Recipe, type World } from "./state";
import { spend, type Store } from "./quality";
import { pumpkinWalls, wallsFor } from "./tech";
import { BLUNDERBUSS, CROSSBOW, MORTAR, WORKBENCH, WORKBENCH_REACH } from "./tuning";

type Priced = Pick<Farm, "weapons" | "walls" | "structures">;
type Crafter = Priced & Pick<Farm, "crops">;

/** Whole crops for a go at walls, or for the weapon's next level. Null once a weapon cannot get any better. */
export function craftCost(farm: Priced, recipe: Recipe): CropCounts | null {
  const { weapons } = farm;
  if (recipe === "wall") return { ...NO_CROPS, pumpkin: wallsFor(pumpkinWalls(farm)).pumpkins };
  const next = { crossbow: CROSSBOW, mortar: MORTAR, blunderbuss: BLUNDERBUSS }[recipe].levels[weapons[recipe]];
  return next ? { ...NO_CROPS, ...next.cost } : null;
}

export function canAfford(farm: Crafter, recipe: Recipe): boolean {
  const cost = craftCost(farm, recipe);
  return cost !== null && (Object.keys(cost) as CropId[]).every((crop) => farm.crops[crop] >= cost[crop]);
}

export function isAtWorkbench(player: Player): boolean {
  return distance(player, WORKBENCH) <= WORKBENCH_REACH;
}

export function craft(world: World, player: Player, recipe: Recipe): World {
  const { farm } = world;
  const cost = craftCost(farm, recipe);
  if (!cost || !isAtWorkbench(player) || !canAfford(farm, recipe)) return world;
  // Weapons and walls take the plainest crops, leaving the fine ones for the kitchen.
  const { crops, fine } = (Object.keys(cost) as CropId[]).reduce<Store>((left, crop) => spend(left, crop, cost[crop], false), farm);
  const level = recipe === "wall" ? 1 : farm.weapons[recipe] + 1;
  const made = recipe === "wall" ? { walls: farm.walls + wallsFor(pumpkinWalls(farm)).walls } : { weapons: { ...farm.weapons, [recipe]: level } };
  return {
    ...world,
    farm: { ...farm, ...made, crops, fine },
    events: [...world.events, { type: "crafted", slot: player.slot, recipe, level }],
  };
}
