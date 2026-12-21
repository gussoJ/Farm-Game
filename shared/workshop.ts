// Materials, blueprints, gear and the gadgets built from materials: what enemies leave, and what it buys.
import { isShopOpen } from "./economy";
import { isAtWorkbench } from "./crafting";
import {
  type BlueprintId,
  distance,
  type EnemyKind,
  type Farm,
  type GameEvent,
  type GearId,
  type GearSlot,
  type Holder,
  type Gadget,
  type Material,
  type Player,
  type Point,
  type Slot,
  type World,
} from "./state";
import { BLUEPRINTS, GEAR, GLUE_TRAP, PLOT_COLUMNS, SHELL_WALL, TILE_SIZE, WELL, WELL_REACH } from "./tuning";
import { PLOTS } from "./world";

/** What each enemy leaves: slugs and spitters slime, crows feathers, beetles shell. */
export const MATERIAL_OF: Readonly<Record<EnemyKind, Material>> = { slug: "slime", spitter: "slime", crow: "feathers", beetle: "shell" };

/** One piece of an enemy's material, for a finishing blow or a kill by a weak-point hit. */
export function gainMaterial(farm: Farm, enemy: EnemyKind, at: Point): { readonly farm: Farm; readonly event: GameEvent } {
  const material = MATERIAL_OF[enemy];
  return {
    farm: { ...farm, materials: { ...farm.materials, [material]: farm.materials[material] + 1 } },
    event: { type: "gained", material, x: at.x, z: at.z },
  };
}

/** Whether the farm has the money and the material for something priced like a blueprint or gear. */
function canPay(farm: Pick<Farm, "money" | "materials">, cost: { readonly price: number; readonly material: Material; readonly count: number }): boolean {
  return farm.money >= cost.price && farm.materials[cost.material] >= cost.count;
}

function pay(farm: Farm, cost: { readonly price: number; readonly material: Material; readonly count: number }): Farm {
  return { ...farm, money: farm.money - cost.price, materials: { ...farm.materials, [cost.material]: farm.materials[cost.material] - cost.count } };
}

export function canBuyBlueprint(farm: Farm, id: BlueprintId): boolean {
  return isShopOpen(farm.phase) && !farm.blueprints.includes(id) && canPay(farm, BLUEPRINTS[id]);
}

/** Bought once, kept forever. A thing's first blueprint is fitted at once. */
export function buyBlueprint(world: World, slot: Slot, id: BlueprintId): World {
  const { farm } = world;
  if (!canBuyBlueprint(farm, id)) return world;
  const holder = BLUEPRINTS[id].holder;
  const fitted = farm.fitted[holder] === null ? { ...farm.fitted, [holder]: id } : farm.fitted;
  return {
    ...world,
    farm: { ...pay(farm, BLUEPRINTS[id]), blueprints: [...farm.blueprints, id], fitted },
    events: [...world.events, { type: "boughtBlueprint", slot, blueprint: id }],
  };
}

/** Changes the blueprint a thing holds, for free, in the morning only; null takes it out. */
export function fit(world: World, slot: Slot, holder: Holder, id: BlueprintId | null): World {
  const { farm } = world;
  const fits = id === null || (farm.blueprints.includes(id) && BLUEPRINTS[id].holder === holder);
  if (farm.phase !== "morning" || !fits || farm.fitted[holder] === id) return world;
  return {
    ...world,
    farm: { ...farm, fitted: { ...farm.fitted, [holder]: id } },
    events: [...world.events, { type: "fitted", slot, holder, blueprint: id }],
  };
}

/** The blueprint a thing holds, if any. */
export function fittedTo(farm: Pick<Farm, "fitted">, holder: Holder): BlueprintId | null {
  return farm.fitted[holder];
}

export function canBuyGear(farm: Farm, id: GearId): boolean {
  return isShopOpen(farm.phase) && !farm.gear.includes(id) && canPay(farm, GEAR[id]);
}

/** Bought once for the farm; each player then chooses what to wear. The buyer puts it on if that slot is bare. */
export function buyGear(world: World, slot: Slot, id: GearId): World {
  const { farm } = world;
  if (!canBuyGear(farm, id)) return world;
  const gearSlot = GEAR[id].slot;
  const mine = farm.worn[slot];
  const worn = mine[gearSlot] === null ? { ...farm.worn, [slot]: { ...mine, [gearSlot]: id } } : farm.worn;
  return {
    ...world,
    farm: { ...pay(farm, GEAR[id]), gear: [...farm.gear, id], worn },
    events: [...world.events, { type: "boughtGear", slot, gear: id }],
  };
}

/** Puts on owned gear, or takes it off with null, at any time but at night. Both players may wear the same. */
export function wear(world: World, slot: Slot, gearSlot: GearSlot, id: GearId | null): World {
  const { farm } = world;
  const fits = id === null || (farm.gear.includes(id) && GEAR[id].slot === gearSlot);
  if (farm.phase === "night" || !fits || farm.worn[slot][gearSlot] === id) return world;
  return {
    ...world,
    farm: { ...farm, worn: { ...farm.worn, [slot]: { ...farm.worn[slot], [gearSlot]: id } } },
    events: [...world.events, { type: "wore", slot, gearSlot, gear: id }],
  };
}

/** True if this player wears this gear. */
export function wears(farm: Pick<Farm, "worn">, slot: Slot, id: GearId): boolean {
  const worn = farm.worn[slot];
  return worn.boots === id || worn.belt === id;
}

const GADGET_COST: Readonly<Record<Gadget, Partial<Record<Material, number>>>> = { glueTrap: GLUE_TRAP.cost, shellWall: SHELL_WALL.cost };

export function canMakeGadget(farm: Pick<Farm, "materials">, gadget: Gadget): boolean {
  return (Object.entries(GADGET_COST[gadget]) as [Material, number][]).every(([material, count]) => farm.materials[material] >= count);
}

/** A glue trap or a shell wall, made from materials at the workbench and kept in stock until placed. */
export function makeGadget(world: World, player: Player, gadget: Gadget): World {
  const { farm } = world;
  if (!isAtWorkbench(player) || !canMakeGadget(farm, gadget)) return world;
  const spent = (Object.entries(GADGET_COST[gadget]) as [Material, number][]).reduce((left, [material, count]) => ({ ...left, [material]: left[material] - count }), farm.materials);
  return {
    ...world,
    farm: { ...farm, materials: spent, gadgets: { ...farm.gadgets, [gadget]: farm.gadgets[gadget] + 1 } },
    events: [...world.events, { type: "madeGadget", slot: player.slot, gadget }],
  };
}

/** Half a plot's size around its middle, in meters, plus a little: near enough to fill a can from the rain barrel. */
const BARREL_REACH = (PLOT_COLUMNS / 2) * TILE_SIZE + 1;

/**
 * The well fills cans; with the rain barrel fitted, so does any plot of land owned, once the can is empty.
 * Only an empty one, so E at a plot still picks crops while there is water left.
 */
export function canRefillHere(farm: Pick<Farm, "fitted" | "land">, player: Player): boolean {
  if (distance(player, WELL) <= WELL_REACH) return true;
  if (farm.fitted.field !== "rainBarrel" || player.water > 0) return false;
  return PLOTS.some((plot) => (plot.zone === "home" || farm.land[plot.zone]) && distance(player, plot) <= BARREL_REACH);
}
