import { vanHasLeft } from "../../shared/bell";
import { type Interaction, interactionFor } from "../../shared/actions";
import { payNow, vanIsHere } from "../../shared/economy";
import { canAfford, craftCost } from "../../shared/crafting";
import { hasCropsFor } from "../../shared/kitchen";
import type { View } from "../../shared/snapshot";
import { type DishId, distance, type Player, type Point, type Recipe } from "../../shared/state";
import { wallToRepair } from "../../shared/structures";
import { squareCenter, tileCenter } from "../../shared/field";
import { BELL_SECONDS, CHOP_SECONDS, COMPOST_HEAP, KITCHEN, KITCHEN_REACH, REVIVE_SECONDS, WALL, WELL, WELL_REACH, WORKBENCH } from "../../shared/tuning";
import { CROP_NAMES, DISH_NAMES, ingredients, listCrops, RECIPE_NAMES } from "./names";
import { worldOf } from "./net/farmClient";
import { isInAFight } from "./ui/lessons";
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
}

const hint = (text: string): Prompt => ({ text, hold: false, usable: false, progress: 0 });
const tap = (text: string): Prompt => ({ text, hold: false, usable: true, progress: 0 });

export const TOO_FAR = hint("Too far away. Walk closer");

export function isAtBoard(view: View, player: Player): boolean {
  return view.phase === "day" && distance(player, KITCHEN.board) <= KITCHEN_REACH;
}

/** What it still takes to make the wall whole again. Each seed mends a bit of it. */
function describeRepair({ structures, byproducts }: View, { repairing }: Player, id: number): Prompt {
  const damage = WALL.hp - (structures.find((each) => each.id === id)?.hp ?? WALL.hp);
  const seeds = Math.ceil(damage / WALL.repairHp);
  return {
    text: `Mend the wall for ${seeds} pumpkin ${seeds === 1 ? "seed" : "seeds"}`,
    hold: true,
    usable: true,
    progress: (repairing?.seconds ?? 0) / WALL.repairSeconds,
    left: byproducts.pumpkin,
  };
}

function describe(view: View, player: Player, use: Interaction): Prompt {
  const partner = view.players.find((each) => each.slot !== player.slot);
  switch (use.kind) {
    case "revive":
      return { text: `Help ${partner?.name ?? "your partner"} up`, hold: true, usable: true, progress: (partner?.revive ?? 0) / REVIVE_SECONDS };
    case "refill":
      return tap("Refill the can");
    case "bell":
      return { text: "Ring for the evening", hold: true, usable: true, progress: (view.bell?.seconds ?? 0) / BELL_SECONDS };
    case "finish":
      return { ...tap("Finish it"), urgent: true };
    case "harvest": {
      const crop = view.tiles[use.tile]?.crop;
      return tap(crop ? `Harvest the ${CROP_NAMES[crop].one}` : "Harvest");
    }
    case "repair":
      return describeRepair(view, player, use.wall);
    // shortcut: plain wording for phase 3's uses until the interface pass words them.
    case "compost":
      return tap("Put tops in the compost");
    case "uproot":
      return tap("Pull up the plant");
    case "find": {
      const find = view.finds.find((each) => each.id === use.id);
      return tap(find?.kind === "mushrooms" ? "Eat the mushrooms" : find?.kind === "crate" ? "Open the crate" : "Pick up the branch");
    }
    case "mend":
      return tap("Mend the wall with a branch");
    case "clear":
      return { text: "Clear the weeds", hold: true, usable: true, progress: 0 };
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
      const pay = payNow(worldOf(view).farm, player.carrying.dish);
      if (vanHasLeft(view)) return tap("Put it in the crate. No pay now");
      return tap(vanIsHere(view) ? `Hand it over for ${pay}` : "Put it in the crate");
    }
  }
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
      return [...view.slugs, ...view.crows].find((each) => each.id === use.id);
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
    case "chop":
      return KITCHEN.board;
    case "cook":
    case "take":
      return KITCHEN.stoves[use.stove];
    case "deliver":
      return KITCHEN.crate;
  }
}

/** Asks the real rule what one seed would change. */
function explainWall(view: View, player: Player): Prompt | null {
  const withSeed = { ...view, byproducts: { ...view.byproducts, pumpkin: 1 } };
  return view.byproducts.pumpkin === 0 && wallToRepair(withSeed, player) ? hint("Mending the wall takes pumpkin seeds, and there are none left") : null;
}

/** Why nothing can be done here, when that is worth saying. */
function explain(view: View, player: Player, dish: DishId): Prompt | null {
  if (player.carrying && !player.carrying.cooked) {
    const atStoves = KITCHEN.stoves.some((stove) => distance(player, stove) <= KITCHEN_REACH);
    return atStoves && view.phase === "day" ? hint("Both stoves are busy") : null;
  }
  if (player.carrying) return null;
  if (canShopAt(view, player)) return { ...tap("Open the shop"), at: KITCHEN.crate };
  if (view.phase === "day" && !vanHasLeft(view) && distance(player, WELL) <= WELL_REACH) return { ...hint("The bell rings once the van has gone"), at: WELL };
  if (!isAtBoard(view, player)) return explainWall(view, player);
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
  return { ...tap(`${level > 0 ? `Improve the ${name}` : `Make a ${name}`} for ${listCrops(cost)}`), at: WORKBENCH };
}

/** Farm work that can wait. In a fight its sign would only be in the way. */
const isChore = ({ kind }: Interaction): boolean => kind === "harvest" || kind === "refill";

/** What to show above the hotbar, given where the player stands. */
export function promptFor(view: View, player: Player, tile: number | null, dish: DishId, recipe: Recipe | null = null): Prompt | null {
  if (player.hp === 0) return hint("You are down. Your partner can help you up");
  if (player.chopping) {
    const { dish: chopping, seconds } = player.chopping;
    return { text: `Chopping for ${DISH_NAMES[chopping]}`, hold: true, usable: true, progress: seconds / CHOP_SECONDS };
  }
  if (view.phase === "morning" || view.players.length < 2) return null;
  const use = interactionFor(worldOf(view), player, tile, dish);
  if (use && isChore(use) && isInAFight(view, player)) return null;
  if (use) {
    const at = placeOf(view, player, use);
    return { ...describe(view, player, use), ...(at && { at: { x: at.x, z: at.z } }) };
  }
  return recipe ? describeCraft(view, recipe) : explain(view, player, dish);
}
