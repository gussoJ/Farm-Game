import { canAfford, craftCost } from "../../../shared/crafting";
import type { View } from "../../../shared/snapshot";
import { type Buildable, distance, type Player, type Tool } from "../../../shared/state";
import { inStock } from "../../../shared/structures";
import { CROWS_FROM_DAY, PLAYER_MAX_HP, WORKBENCH } from "../../../shared/tuning";
import { BUILD_NAMES, listCrops, RECIPE_NAMES, WEAPON_NAMES } from "../names";
import { suggestRecipe } from "../recipe";
import { BUILDABLES, isBuildable } from "../toolbelt";
import { type Hint, hint } from "./hint";
import { ammoName } from "./hotbar";
import type { Learned } from "./learned";

/** Close enough that rolling away from a slug makes sense, in meters. */
const SLUG_CLOSE = 3;

const WHERE: Readonly<Record<Buildable, string>> = {
  wall: "Click free ground where slugs come from. They have to chew through it.",
  turret: "Click free ground next to the field.",
  sprinkler: "Click a tile in the field. It starts tomorrow morning, so today still needs the can.",
};

/** For whatever the farm owns and has never put anywhere. Something to build in hand is the only thing to talk about. */
function placeHint(view: View, self: Player, tool: Tool, learned: Learned): Hint | null {
  const isNew = (item: Buildable) =>
    !learned.has(item) && inStock(view, item) > 0 && (view.phase !== "night" || item === "wall") && !view.structures.some(({ kind }) => kind === item);
  const held = isBuildable(tool) && inStock(view, tool) > 0 ? tool : null;
  const item = (held ? [held] : BUILDABLES).find(isNew);
  if (!item) return null;
  return hint(self, `Place the ${BUILD_NAMES[item]}`, tool === item ? WHERE[item] : `Press [4] until you hold it.`);
}

function craftHint(view: View, self: Player, learned: Learned): Hint | null {
  const recipe = suggestRecipe(view);
  if (view.phase !== "dusk" || learned.has("craft") || !canAfford(view, recipe)) return null;
  return hint(self, `Make a ${RECIPE_NAMES[recipe]}`, `Press [E] at the workbench. It takes ${listCrops(craftCost(view, recipe) ?? {})}.`, WORKBENCH);
}

function switchHint(view: View, self: Player, learned: Learned): Hint | null {
  const weapon = (["crossbow", "mortar"] as const).find((each) => view.weapons[each] > 0);
  if (!weapon || learned.has("switch")) return null;
  return hint(self, `Try the ${WEAPON_NAMES[weapon]}`, `Press [3] until you hold it. It shoots ${ammoName(weapon)}.`);
}

function crowHint(view: View, self: Player, learned: Learned): Hint | null {
  if (view.day < CROWS_FROM_DAY || learned.has("crow")) return null;
  return view.crows.length > 0
    ? hint(self, "Shoot the crow", "Turrets cannot hit it, and it flies over walls.")
    : hint(self, "Crows come tonight", "They fly over walls, and turrets cannot hit them.");
}

/** For someone who has been bitten, and is about to be again. */
function rollHint(view: View, self: Player, learned: Learned): Hint | null {
  const isInDanger = self.hp < PLAYER_MAX_HP && view.slugs.some((slug) => !slug.full && distance(slug, self) < SLUG_CLOSE);
  if (!isInDanger || learned.has("roll")) return null;
  return hint(self, "Get away from slugs", "Press [Space] to roll. Nothing can bite you while you do.");
}

/** Hints about defending the farm. Each comes up on whatever day it first matters, the most urgent one first. */
export function defenseHint(view: View, self: Player, tool: Tool, learned: Learned): Hint | null {
  if (view.phase === "morning") return null;
  const isDark = view.phase === "night";
  if (self.hp === 0) return learned.has("ping") ? null : hint(self, "Call your partner", "Press [F] to show where you are.");
  // Their sign already says who needs help, and nothing else matters until then.
  if (view.players.some(({ slot, hp }) => slot !== self.slot && hp === 0)) return null;
  const roll = rollHint(view, self, learned);
  if (roll) return roll;
  const place = placeHint(view, self, tool, learned);
  if (view.phase === "day") return place;
  const pointing = isDark && view.day > 1 && !learned.has("ping");
  return (
    place ??
    craftHint(view, self, learned) ??
    switchHint(view, self, learned) ??
    crowHint(view, self, learned) ??
    (pointing ? hint(self, "Point things out", "Press [F], and your partner sees what you point at.") : null)
  );
}
