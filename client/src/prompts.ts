import { vanHasLeft } from "../../shared/bell";
import { type Interaction, interactionFor } from "../../shared/actions";
import { crateWorth, vanIsHere } from "../../shared/economy";
import { reviveTime } from "../../shared/combat";
import { canAfford, craftCost } from "../../shared/crafting";
import { boardsOf, hasCropsFor } from "../../shared/kitchen";
import { canBuyLand } from "../../shared/land";
import { canUse } from "../../shared/mushrooms";
import { bodyIn } from "../../shared/skills";
import type { View } from "../../shared/snapshot";
import { type CropId, type DishId, distance, type Find, fullHp, type LandId, nearest, type Player, type Point, type Recipe } from "../../shared/state";
import { wallToRepair } from "../../shared/structures";
import { squareCenter, tileCenter } from "../../shared/field";
import { pumpkinWalls, wallsFor } from "../../shared/tech";
import { BELL_SECONDS, CHOP_SECONDS, CLEARING, COMPOST, COMPOST_HEAP, FINDS, KITCHEN, KITCHEN_REACH, LAND, MUSHROOMS, SIGN_REACH, WELL, WORKBENCH } from "../../shared/tuning";
import { LAND_IDS } from "../../shared/world";
import { BYPRODUCT_NAMES, CROP_NAMES, DISH_NAMES, ingredients, LAND_NAMES, listCrops, RECIPE_NAMES } from "./names";
import { worldOf } from "./net/farmClient";
import { CROP_IDS } from "./recipe";
import { isInAFight, sightedEnemies } from "./ui/lessons";
import { BOARD_AT, canReadBoard } from "./ui/board";
import { LAND_BRINGS } from "./ui/does";
import { downWords } from "./ui/downs";
import { stovesOf } from "./ui/showing";
import { canShopAt } from "./ui/stall";

export interface Prompt {
  readonly text: string;
  /** The key must be held, not tapped. */
  readonly hold: boolean;
  /** False for explanations, when the key would do nothing. */
  readonly usable: boolean;
  /** How far along a hold is, from 0 to 1. */
  readonly progress: number;
  /** How much the farm has of what this uses up, when that is not on screen already. */
  readonly left?: number;
  /** What it is about, so the sign can stand next to it. Missing for the player's own business. */
  readonly at?: Point;
  /** Worth doing this very moment, before the chance is gone. */
  readonly urgent?: boolean;
  /** A second, smaller line: what it brings. */
  readonly detail?: string;
  /** Land that holding E buys. The rules have no hold for it, so the HUD counts the hold itself. */
  readonly land?: LandId;
}

const hint = (text: string): Prompt => ({ text, hold: false, usable: false, progress: 0 });
const tap = (text: string): Prompt => ({ text, hold: false, usable: true, progress: 0 });

export const TOO_FAR = hint("Too far away. Walk closer");

/** The cutting board in reach: the kitchen's, or the barn's once the north grounds are bought. */
function boardAt(view: View, player: Player): Point | undefined {
  return boardsOf(view).find((board) => distance(player, board) <= KITCHEN_REACH);
}

export function isAtBoard(view: View, player: Player): boolean {
  return view.phase === "day" && boardAt(view, player) !== undefined;
}

/** What it still takes to make the wall whole again. Each seed mends a bit of it. */
function describeRepair(view: View, { repairing }: Player, id: number): Prompt {
  const { structures, byproducts } = view;
  const { mend, repairSeconds } = bodyIn(view);
  const wall = structures.find((each) => each.id === id);
  const seeds = wall ? Math.ceil((fullHp(wall) - wall.hp) / mend) : 0;
  return {
    text: `Mend the wall for ${seeds} pumpkin ${seeds === 1 ? "seed" : "seeds"}`,
    hold: true,
    usable: true,
    progress: (repairing?.seconds ?? 0) / repairSeconds,
    left: byproducts.pumpkin,
  };
}

function describe(view: View, player: Player, use: Interaction): Prompt {
  const partner = view.players.find((each) => each.slot !== player.slot);
  switch (use.kind) {
    case "revive":
      return { text: `Help ${partner?.name ?? "your partner"} up`, hold: true, usable: true, progress: (partner?.revive ?? 0) / reviveTime(view) };
    case "refill":
      return tap("Refill the can");
    case "bell":
      return { text: "Ring: ready for night", hold: true, usable: true, progress: (view.bell?.seconds ?? 0) / BELL_SECONDS };
    case "finish":
      return { ...tap("Kick"), urgent: true };
    case "stomp":
      return { ...tap("Stomp it up"), urgent: true };
    case "harvest": {
      const crop = view.tiles[use.tile]?.crop;
      return tap(crop ? `Harvest the ${CROP_NAMES[crop].one}` : "Harvest");
    }
    case "repair":
      return describeRepair(view, player, use.wall);
    case "compost":
      return tap(`Compost ${COMPOST.byproducts} ${BYPRODUCT_NAMES[mostPlentiful(view)]}`);
    case "uproot": {
      const guard = view.tiles[use.tile]?.guard?.kind;
      return tap(`Pull up the ${guard ?? "plant"}`);
    }
    case "find": {
      const find = view.finds.find((each) => each.id === use.id);
      return tap(find ? findWords(find, player.hp < bodyIn(view).hp) : "Pick it up");
    }
    case "eat":
      return tap(`Eat a mushroom, ${FINDS.heal} health`);
    case "mend":
      return { ...tap("Mend the wall with a branch"), left: view.branches };
    case "clear": {
      const held = view.clearing.find((each) => each.slot === player.slot && each.tile === use.tile);
      return { text: "Clear the weeds", hold: true, usable: true, progress: (held?.seconds ?? 0) / CLEARING.seconds };
    }
    case "chop":
      return { text: `Chop for ${DISH_NAMES[use.dish]}`, hold: true, usable: true, progress: 0 };
    case "cook":
      return tap("Put it on the stove");
    case "take": {
      const pot = view.stoves[use.stove];
      return tap(pot ? `Take the ${DISH_NAMES[pot.dish]}` : "Take the dish");
    }
    case "deliver": {
      if (!player.carrying) return tap("Deliver");
      if (vanHasLeft(view)) return tap("Put it in the crate. No pay now");
      const pay = crateWorth(worldOf(view).farm, player.carrying.dish, player.carrying.bonus);
      return tap(vanIsHere(view) ? `Hand it over for ${pay}` : `Put it in the crate: ${pay} when the van comes`);
    }
  }
}

/** The kind the heap takes: the one there is most of, as the rule picks it. */
const mostPlentiful = ({ byproducts }: View): CropId => CROP_IDS.reduce((most, each) => (byproducts[each] > byproducts[most] ? each : most));

/** What lies there, and what it gives: "Mushrooms, 25 health". Someone in full health keeps them for later. */
function findWords({ kind, crop }: Find, isHurt: boolean): string {
  if (kind === "mushrooms") return isHurt ? `Mushrooms, ${FINDS.heal} health` : "Take the mushrooms along";
  return kind === "crate" ? `Lost crate, ${FINDS.crateSeeds} ${CROP_NAMES[crop].one} seeds` : "Branch, mends a wall";
}

/** Where the thing being used stands. */
function placeOf(view: View, player: Player, use: Interaction): Point | undefined {
  switch (use.kind) {
    case "revive":
      return view.players.find((each) => each.slot !== player.slot);
    case "refill":
    case "bell":
      return WELL;
    case "harvest":
      return tileCenter(use.tile);
    case "finish":
    case "stomp":
      return sightedEnemies(view).find((each) => each.id === use.id);
    case "repair":
    case "mend": {
      const wall = view.structures.find((each) => each.id === use.wall);
      return wall && squareCenter(wall.square);
    }
    case "compost":
      return COMPOST_HEAP;
    case "uproot":
    case "clear":
      return tileCenter(use.tile);
    case "find":
      return view.finds.find((each) => each.id === use.id);
    // Out of the own pocket.
    case "eat":
      return undefined;
    case "chop":
      return nearest(player, boardsOf(view));
    case "cook":
    case "take":
      return stovesOf(view.land)[use.stove];
    case "deliver":
      return KITCHEN.crate;
  }
}

/** Mushrooms at the feet of someone who has no room for them and does not need them. */
function explainMushrooms(view: View, player: Player): Prompt | null {
  const isFull = view.finds.some((find) => find.kind === "mushrooms" && distance(player, find) <= FINDS.reach) && !canUse(worldOf(view).farm, player);
  return isFull ? hint(`You carry ${MUSHROOMS.most} mushrooms already`) : null;
}

/** Asks the real rule what one seed would change. */
function explainWall(view: View, player: Player): Prompt | null {
  const withSeed = { ...view, byproducts: { ...view.byproducts, pumpkin: 1 } };
  return view.byproducts.pumpkin === 0 && wallToRepair(withSeed, player) ? hint("Mending the wall takes pumpkin seeds, and there are none left") : null;
}

/** Land not yet bought, by day, whose sign is in reach: its price and what it brings. Quiet while the money is short. */
function landSign(view: View, player: Player): Prompt | null {
  const land = LAND_IDS.find((id) => !view.land[id] && distance(player, LAND[id].sign) <= SIGN_REACH);
  if (!land || view.phase !== "day") return null;
  const { price, sign } = LAND[land];
  const about = { detail: LAND_BRINGS[land], at: sign };
  if (!canBuyLand(view, player, land)) return { ...hint(`${LAND_NAMES[land]} for sale: ${price}`), ...about };
  return { text: `Buy the ${LAND_NAMES[land]} for ${price}`, hold: true, usable: true, progress: 0, land, ...about };
}

/** Why nothing can be done here, when that is worth saying. */
function explain(view: View, player: Player, dish: DishId): Prompt | null {
  if (player.carrying && !player.carrying.cooked) {
    const inReach = stovesOf(view.land).filter((stove) => distance(player, stove) <= KITCHEN_REACH);
    if (inReach.length === 0 || view.phase !== "day") return null;
    return hint(inReach.length > 1 ? "Both stoves are busy" : "The stove is busy");
  }
  if (player.carrying) return null;
  if (canShopAt(view, player)) return { ...tap("Open the shop"), at: KITCHEN.crate };
  if (canReadBoard(view, player)) return { ...tap("Read the notice board"), at: BOARD_AT };
  if (!isAtBoard(view, player)) return landSign(view, player) ?? explainMushrooms(view, player) ?? explainWall(view, player);
  if (view.players.some((other) => other.slot !== player.slot && other.chopping)) return hint("The cutting board is in use");
  return hasCropsFor(view.crops, dish) ? null : hint(`${DISH_NAMES[dish]} needs ${ingredients(dish)}`);
}

/** What the workbench says. `recipe` is the one picked, or null when nobody can craft here. */
function describeCraft(view: View, recipe: Recipe): Prompt {
  const level = recipe === "wall" ? 0 : view.weapons[recipe];
  const name = RECIPE_NAMES[recipe];
  const cost = craftCost(view, recipe);
  if (!cost) return hint(`The ${name} is as good as it gets`);
  if (!canAfford(view, recipe)) return { ...hint(`${name} needs ${listCrops(cost)}`), at: WORKBENCH };
  const { walls } = wallsFor(pumpkinWalls(view));
  const what = recipe === "wall" && walls > 1 ? `Make ${walls} ${name}s` : level > 0 ? `Improve the ${name}` : `Make a ${name}`;
  return { ...tap(`${what} for ${listCrops(cost)}`), at: WORKBENCH };
}

const CHORES: ReadonlySet<Interaction["kind"]> = new Set(["harvest", "refill", "compost", "uproot", "find"]);

/** Farm work that can wait. In a fight its sign would only be in the way; mushrooms heal, so for someone hurt they are no chore. */
function isChore(view: View, { hp }: Player, use: Interaction): boolean {
  if (use.kind === "find") return view.finds.find((each) => each.id === use.id)?.kind !== "mushrooms" || hp >= bodyIn(view).hp;
  return CHORES.has(use.kind);
}

/** What to show above the hotbar, given where the player stands. */
export function promptFor(view: View, player: Player, tile: number | null, dish: DishId, recipe: Recipe | null = null): Prompt | null {
  if (player.hp === 0) return hint(downWords(null));
  if (player.chopping) {
    const { dish: chopping, seconds } = player.chopping;
    return { text: `Chopping for ${DISH_NAMES[chopping]}`, hold: true, usable: true, progress: seconds / CHOP_SECONDS };
  }
  if (view.phase === "morning" || view.players.length < 2) return null;
  const use = interactionFor(worldOf(view), player, tile, dish);
  if (use && isChore(view, player, use) && isInAFight(view, player)) return null;
  if (use) {
    const at = placeOf(view, player, use);
    return { ...describe(view, player, use), ...(at && { at: { x: at.x, z: at.z } }) };
  }
  return recipe ? describeCraft(view, recipe) : explain(view, player, dish);
}
