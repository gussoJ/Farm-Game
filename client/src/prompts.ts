import { type Interaction, interactionFor } from "../../shared/actions";
import { payNow, vanIsHere } from "../../shared/economy";
import { canAfford, craftCost } from "../../shared/crafting";
import { hasCropsFor } from "../../shared/kitchen";
import type { View } from "../../shared/snapshot";
import { type DishId, distance, type Player, type Recipe } from "../../shared/state";
import { CHOP_SECONDS, KITCHEN, KITCHEN_REACH, REVIVE_SECONDS, WALL } from "../../shared/tuning";
import { CROP_NAMES, DISH_NAMES, ingredients, listCrops, RECIPE_NAMES } from "./names";
import { worldOf } from "./net/farmClient";

export interface Prompt {
  readonly text: string;
  /** The key must be held, not tapped. */
  readonly hold: boolean;
  /** False for explanations, when the key would do nothing. */
  readonly usable: boolean;
  /** How far along a hold is, from 0 to 1. */
  readonly progress: number;
}

const hint = (text: string): Prompt => ({ text, hold: false, usable: false, progress: 0 });
const tap = (text: string): Prompt => ({ text, hold: false, usable: true, progress: 0 });

export const TOO_FAR = hint("Too far away. Walk closer");

export function isAtBoard(view: View, player: Player): boolean {
  return view.phase === "day" && distance(player, KITCHEN.board) <= KITCHEN_REACH;
}

function describe(view: View, player: Player, use: Interaction): Prompt {
  const partner = view.players.find((each) => each.slot !== player.slot);
  switch (use.kind) {
    case "revive":
      return { text: `Help ${partner?.name ?? "your partner"} up`, hold: true, usable: true, progress: (partner?.revive ?? 0) / REVIVE_SECONDS };
    case "refill":
      return tap("Refill the can");
    case "harvest": {
      const crop = view.tiles[use.tile]?.crop;
      return tap(crop ? `Harvest the ${CROP_NAMES[crop].one}` : "Harvest");
    }
    case "repair":
      return { text: "Mend the wall", hold: true, usable: true, progress: (player.repairing?.seconds ?? 0) / WALL.repairSeconds };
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
      return tap(vanIsHere(view) ? `Hand it over for ${pay}` : "Put it in the crate");
    }
  }
}

/** Why nothing can be done here, when that is worth saying. */
function explain(view: View, player: Player, dish: DishId): Prompt | null {
  if (player.carrying && !player.carrying.cooked) {
    const atStoves = KITCHEN.stoves.some((stove) => distance(player, stove) <= KITCHEN_REACH);
    return atStoves && view.phase === "day" ? hint("Both stoves are busy") : null;
  }
  if (player.carrying || !isAtBoard(view, player)) return null;
  if (view.players.some((other) => other.slot !== player.slot && other.chopping)) return hint("The cutting board is in use");
  return hasCropsFor(view.crops, dish) ? null : hint(`${DISH_NAMES[dish]} needs ${ingredients(dish)}`);
}

/** What the workbench says. `recipe` is the one picked, or null when nobody can craft here. */
function describeCraft(view: View, recipe: Recipe): Prompt {
  const level = recipe === "wall" ? 0 : view.weapons[recipe];
  const name = RECIPE_NAMES[recipe];
  const cost = craftCost(view, recipe);
  if (!cost) return hint(`The ${name} is as good as it gets`);
  if (!canAfford(view, recipe)) return hint(`${name} needs ${listCrops(cost)}`);
  return tap(`${level > 0 ? `Improve the ${name}` : `Make a ${name}`} for ${listCrops(cost)}`);
}

/** What to show above the hotbar, given where the player stands. */
export function promptFor(view: View, player: Player, tile: number | null, dish: DishId, recipe: Recipe | null = null): Prompt | null {
  if (player.hp === 0) return hint("You are down. Your partner can help you up");
  if (player.chopping) {
    const { dish: chopping, seconds } = player.chopping;
    return { text: `Chopping for ${DISH_NAMES[chopping]}`, hold: true, usable: true, progress: seconds / CHOP_SECONDS };
  }
  if (view.phase === "morning" || view.players.length < 2) return null;
  const use = interactionFor(worldOf(view), player, tile, dish);
  if (use) return describe(view, player, use);
  return recipe ? describeCraft(view, recipe) : explain(view, player, dish);
}
