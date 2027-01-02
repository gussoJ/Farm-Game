// Materials, blueprints, gear and the gadgets built from materials: what enemies leave, and what it buys.
import { isShopOpen } from "./economy";
import { isAtWorkbench } from "./crafting";
import {
  type BlueprintId,
  type CraftedWeapon,
  distance,
  type EnemyKind,
  type Farm,
  type GameEvent,
  type GearId,
  type GearSlot,
  type Holder,
  type Gadget,
  isWeaponHolder,
  type Material,
  type Player,
  type Point,
  type Slot,
  type World,
} from "./state";
import { BLUEPRINTS, CHOICE_LEVEL, GEAR, GLUE_TRAP, PLOT_COLUMNS, SHELL_WALL, TILE_SIZE, WELL, WELL_REACH } from "./tuning";
import { PLOTS } from "./world";

/** What each enemy leaves: slugs and spitters slime, crows feathers, beetles, moles and harvester pests shell. */
export const MATERIAL_OF: Readonly<Record<EnemyKind, Material>> = { slug: "slime", spitter: "slime", crow: "feathers", beetle: "shell", mole: "shell", harvester: "shell" };

/** One piece of an enemy's material, for a finishing blow or a kill by a weak-point hit. Shared, but it flies to `slot`, who earned it. */
export function gainMaterial(farm: Farm, enemy: EnemyKind, at: Point, slot: Slot | null): { readonly farm: Farm; readonly event: GameEvent } {
  const material = MATERIAL_OF[enemy];
  return {
    farm: { ...farm, materials: { ...farm.materials, [material]: farm.materials[material] + 1 } },
    event: { type: "gained", material, slot, x: at.x, z: at.z },
  };
}

/** Whether the farm has the money and the material for something priced like a blueprint or gear. */
function canPay(farm: Pick<Farm, "money" | "materials">, cost: { readonly price: number; readonly material: Material; readonly count: number }): boolean {
  return farm.money >= cost.price && farm.materials[cost.material] >= cost.count;
}

function pay(farm: Farm, cost: { readonly price: number; readonly material: Material; readonly count: number }): Farm {
  return { ...farm, money: farm.money - cost.price, materials: { ...farm.materials, [cost.material]: farm.materials[cost.material] - cost.count } };
}

/** Whether this seat has the blueprint: a weapon's among its own, any other among the farm's. */
function owns(farm: Pick<Farm, "blueprints" | "outfit">, id: BlueprintId): boolean {
  return (isWeaponHolder(BLUEPRINTS[id].holder) ? farm.outfit.blueprints : farm.blueprints).includes(id);
}

/**
 * The blueprint a thing holds. A weapon's is one seat's own: pass the farm as that seat sees it, `seatFarm(farm, slot)`.
 * Inside an action the farm already is the acting seat's. The turret's, the kitchen's and the field's are the same for both.
 */
export function fittedTo(farm: Pick<Farm, "fitted" | "outfit">, holder: Holder): BlueprintId | null {
  return isWeaponHolder(holder) ? farm.outfit.fitted[holder] : farm.fitted[holder];
}

/** True if the seat this farm is turned to wears this gear: pass `seatFarm(farm, slot)`, as for `fittedTo`. */
export function wears(farm: Pick<Farm, "outfit">, id: GearId): boolean {
  const { worn } = farm.outfit;
  return worn.boots === id || worn.belt === id;
}

function withFitted(farm: Farm, holder: Holder, id: BlueprintId | null): Farm {
  if (!isWeaponHolder(holder)) return { ...farm, fitted: { ...farm.fitted, [holder]: id } };
  return { ...farm, outfit: { ...farm.outfit, fitted: { ...farm.outfit.fitted, [holder]: id } } };
}

export const CRAFTED: readonly CraftedWeapon[] = ["crossbow", "mortar", "blunderbuss"];

/** The two specials of a crafted weapon: the blueprints it can hold. */
export function specialsOf(weapon: CraftedWeapon): readonly BlueprintId[] {
  return (Object.keys(BLUEPRINTS) as BlueprintId[]).filter((id) => BLUEPRINTS[id].holder === weapon);
}

/**
 * The weapons this seat may still pick a free special for: made to the level for it, and owning neither of its two.
 * Read from what the save already holds, so an old farm is owed it too. Pass the farm as that seat sees it.
 */
export function owedChoices({ weapons, outfit }: Pick<Farm, "weapons" | "outfit">): readonly CraftedWeapon[] {
  return CRAFTED.filter((weapon) => weapons[weapon] >= CHOICE_LEVEL && !specialsOf(weapon).some((id) => outfit.blueprints.includes(id)));
}

const isOwed = (farm: Pick<Farm, "weapons" | "outfit">, id: BlueprintId): boolean => owedChoices(farm).some((weapon) => weapon === BLUEPRINTS[id].holder);

/** The free pick at the workbench: one of the two specials of a weapon this seat made to the level for it, owned like a bought one and fitted at once. */
export function choose(world: World, player: Player, id: BlueprintId): World {
  const { farm } = world;
  const { holder } = BLUEPRINTS[id];
  if (!isAtWorkbench(player) || !isOwed(farm, id)) return world;
  const owned = { ...farm, outfit: { ...farm.outfit, blueprints: [...farm.outfit.blueprints, id] } };
  return {
    ...world,
    farm: withFitted(owned, holder, id),
    events: [...world.events, { type: "fitted", slot: player.slot, holder, blueprint: id }],
  };
}

/** While a special can still be picked for free, the shop sells neither of the two, so nobody pays for it by mistake. */
export function canBuyBlueprint(farm: Farm, id: BlueprintId): boolean {
  return isShopOpen(farm.phase) && !owns(farm, id) && !isOwed(farm, id) && canPay(farm, BLUEPRINTS[id]);
}

/** Bought once, kept forever: a weapon's by the buyer's seat only, any other by the farm. A thing's first blueprint is fitted at once. */
export function buyBlueprint(world: World, slot: Slot, id: BlueprintId): World {
  const { farm } = world;
  if (!canBuyBlueprint(farm, id)) return world;
  const { holder } = BLUEPRINTS[id];
  const paid = pay(farm, BLUEPRINTS[id]);
  const owned = isWeaponHolder(holder) ? { ...paid, outfit: { ...farm.outfit, blueprints: [...farm.outfit.blueprints, id] } } : { ...paid, blueprints: [...farm.blueprints, id] };
  return {
    ...world,
    farm: fittedTo(farm, holder) === null ? withFitted(owned, holder, id) : owned,
    events: [...world.events, { type: "boughtBlueprint", slot, blueprint: id }],
  };
}

/** Changes the blueprint a thing holds, for free, in the morning only; null takes it out. A weapon's is the acting seat's own. */
export function fit(world: World, slot: Slot, holder: Holder, id: BlueprintId | null): World {
  const { farm } = world;
  const fits = id === null || (owns(farm, id) && BLUEPRINTS[id].holder === holder);
  if (farm.phase !== "morning" || !fits || fittedTo(farm, holder) === id) return world;
  return {
    ...world,
    farm: withFitted(farm, holder, id),
    events: [...world.events, { type: "fitted", slot, holder, blueprint: id }],
  };
}

export function canBuyGear(farm: Farm, id: GearId): boolean {
  return isShopOpen(farm.phase) && !farm.outfit.gear.includes(id) && canPay(farm, GEAR[id]);
}

/** Bought once by a seat, for that seat only. The buyer puts it on if that slot is bare. */
export function buyGear(world: World, slot: Slot, id: GearId): World {
  const { farm } = world;
  if (!canBuyGear(farm, id)) return world;
  const { outfit } = farm;
  const gearSlot = GEAR[id].slot;
  const worn = outfit.worn[gearSlot] === null ? { ...outfit.worn, [gearSlot]: id } : outfit.worn;
  return {
    ...world,
    farm: { ...pay(farm, GEAR[id]), outfit: { ...outfit, gear: [...outfit.gear, id], worn } },
    events: [...world.events, { type: "boughtGear", slot, gear: id }],
  };
}

/** Puts on the seat's own gear, or takes it off with null, at any time but at night. */
export function wear(world: World, slot: Slot, gearSlot: GearSlot, id: GearId | null): World {
  const { farm } = world;
  const { outfit } = farm;
  const fits = id === null || (outfit.gear.includes(id) && GEAR[id].slot === gearSlot);
  if (farm.phase === "night" || !fits || outfit.worn[gearSlot] === id) return world;
  return {
    ...world,
    farm: { ...farm, outfit: { ...outfit, worn: { ...outfit.worn, [gearSlot]: id } } },
    events: [...world.events, { type: "wore", slot, gearSlot, gear: id }],
  };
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
