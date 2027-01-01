import { canAfford, craftCost } from "../../../shared/crafting";
import type { View } from "../../../shared/snapshot";
import type { CraftedWeapon, CropId, Gadget, Material, Recipe } from "../../../shared/state";
import { pumpkinWalls, wallsFor } from "../../../shared/tech";
import { CHOICE_LEVEL, GLUE_TRAP, SHELL_WALL } from "../../../shared/tuning";
import { canMakeGadget, owedChoices } from "../../../shared/workshop";
import { BUILD_NAMES, listCrops, MATERIAL_NAMES, RECIPE_NAMES } from "../names";
import { GADGETS, RECIPES, takenFromOrder } from "../recipe";
import { betterWith, type Level, LEVELS, listed } from "./better";
import { GADGET_DOES } from "./does";
import { copyOf, icon, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";
import { ammoName, onGameClick } from "./hotbar";

export interface BenchCard {
  readonly recipe: Recipe;
  /** The weapon's level, or how many walls wait to be placed. */
  readonly have: string;
  /** Null once it cannot get any better. */
  readonly needs: readonly { readonly crop: CropId; readonly count: number; readonly have: number }[] | null;
  readonly possible: boolean;
  /** Set when making it would leave too little for today's order. */
  readonly warning: string | null;
  /** What making it changes, in plain words. */
  readonly gain: string;
  /** The same in a few words, always in sight. For walls, how many the next go makes. Empty for a first level and a finished weapon. */
  readonly better: string;
}

function firstLevel(weapon: CraftedWeapon): string {
  const what = weapon === "crossbow" ? "Bolts fly through every enemy in their way" : "Bursts where you point, hits everything there and slows it";
  return `${what}. Shoots ${ammoName(weapon)}.`;
}

/** Every way a level differs from the one before, the quicker wait first: that is what a player feels. */
function changesTo(now: Level, next: Level): readonly string[] {
  const more = (key: "splash" | "slowSeconds" | "seeds") => (next[key] ?? 0) > (now[key] ?? 0);
  return [
    ...(next.cooldown < now.cooldown ? [`a shot every ${next.cooldown} s instead of ${now.cooldown}`] : []),
    ...(next.damage === now.damage ? [] : [`${next.damage} damage instead of ${now.damage}`]),
    ...(more("seeds") ? [`${next.seeds ?? 0} seeds instead of ${now.seeds ?? 0}`] : []),
    ...(more("splash") ? ["a wider burst"] : []),
    ...(more("slowSeconds") ? [`${next.slowSeconds ?? 0} seconds of slowing instead of ${now.slowSeconds ?? 0}`] : []),
    ...(next.ricochet ? ["a killing bolt flies on"] : []),
    ...(next.pulp ? ["slowing pulp where it bursts"] : []),
    ...(next.staggersWithin ? [`a hit within ${next.staggersWithin} m staggers`] : []),
  ];
}

/** Compares a weapon with its next level. */
function improvement(weapon: CraftedWeapon, level: number, picks: boolean): string {
  const [now, next] = [LEVELS[weapon][level - 1], LEVELS[weapon][level]];
  if (!now || !next) return "As good as it gets.";
  const changes = [...changesTo(now, next), ...(picks ? ["one of its two specials, free"] : [])];
  return `Level ${level + 1}: ${listed(changes)}.`;
}

/** What the next go at walls gives, by how many the farm has: "3 walls from one pumpkin", and later "1 wall from 2 pumpkins". */
function wallsGain(view: View): string {
  const { pumpkins, walls } = wallsFor(pumpkinWalls(view));
  return `${walls} ${walls === 1 ? "wall" : "walls"} from ${pumpkins === 1 ? "one pumpkin" : `${pumpkins} pumpkins`}`;
}

function gainOf(view: View, recipe: Recipe): string {
  const { weapons, outfit } = view;
  if (recipe === "wall") return `${wallsGain(view)}. Slugs have to chew through them. Crows fly over. The more walls a farm has, the fewer a pumpkin makes.`;
  if (weapons[recipe] === 0) return firstLevel(recipe);
  // The level that brings the pick says so, unless buying one of the two has made the choice already.
  const picks = weapons[recipe] + 1 === CHOICE_LEVEL && owedChoices({ weapons: { ...weapons, [recipe]: CHOICE_LEVEL }, outfit }).includes(recipe);
  return improvement(recipe, weapons[recipe], picks);
}

function betterOf(view: View, recipe: Recipe): string {
  if (recipe === "wall") return wallsGain(view);
  const level = view.weapons[recipe] + 1;
  const words = betterWith(recipe, level);
  return words && `Level ${level} ${words}`;
}

export function benchCards(view: View): readonly BenchCard[] {
  return RECIPES.map((recipe) => {
    const cost = craftCost(view, recipe);
    const needs = cost && (Object.entries(cost) as [CropId, number][]).filter(([, count]) => count > 0);
    const level = recipe === "wall" ? 0 : view.weapons[recipe];
    const [short] = takenFromOrder(view, recipe);
    return {
      recipe,
      have: recipe === "wall" ? `${view.walls} to place` : level === 0 ? "New" : `Level ${level}`,
      needs: needs && needs.map(([crop, count]) => ({ crop, count, have: view.crops[crop] })),
      possible: canAfford(view, recipe),
      warning: short ? `Order needs ${short.needed}` : null,
      gain: gainOf(view, recipe),
      better: betterOf(view, recipe),
    };
  });
}

function labelOf({ recipe, have, needs, possible, warning, gain }: BenchCard): string {
  const cost = needs?.map(({ crop, count, have: stock }) => `Takes ${listCrops({ [crop]: count })}, the farm has ${stock}.`).join(" ") ?? "";
  return [`${RECIPE_NAMES[recipe]}, ${have}.`, gain, cost, needs && !possible ? "Not enough yet." : "", warning ? `${warning} of them today.` : ""].filter(Boolean).join(" ");
}

function createCard(list: HTMLElement, recipe: Recipe, onPick: (recipe: Recipe) => void) {
  const card = copyOf("#recipe");
  const button = element("button", HTMLButtonElement, card);
  const needsRow = element(".needs", HTMLElement, card);
  const tag = element(".tag", HTMLElement, card);
  const warning = element(".warning", HTMLElement, card);
  // Things made at the bench are not sold.
  element(".worth", HTMLElement, card).remove();
  element("img", HTMLImageElement, card).src = iconOf(recipe);
  setText(element(".dish-name", HTMLElement, card), RECIPE_NAMES[recipe]);
  onGameClick(button, () => {
    onPick(recipe);
  });
  list.append(card);

  const draw = onChange<string>((json) => {
    const now = JSON.parse(json) as BenchCard;
    // As good as it gets is something to be proud of, and must not look like something out of reach.
    button.classList.toggle("impossible", !now.possible && now.needs !== null);
    card.classList.toggle("finished", now.needs === null);
    setText(tag, now.have);
    setText(warning, now.warning ?? "");
    button.ariaLabel = labelOf(now);
    needsRow.replaceChildren(
      ...(now.needs ?? []).map(({ crop, count, have }) => {
        const need = document.createElement("span");
        const stock = document.createElement("small");
        const isShort = have < count;
        need.className = isShort ? "need short" : "need";
        stock.textContent = isShort ? `only ${have}` : `of ${have}`;
        need.append(icon(crop), String(count), stock);
        return need;
      }),
      ...(now.needs ? [] : [copyOf("#tick"), "Finished"]),
    );
  });
  const drawChosen = onChange<boolean>((chosen) => (button.ariaPressed = String(chosen)));
  return (now: BenchCard, chosen: boolean): void => {
    draw(JSON.stringify(now));
    drawChosen(chosen);
  };
}

/** What the workbench can make, while standing at it. Works like the recipes at the cutting board. */
export function createBench(onPick: (recipe: Recipe) => void, onMake: (gadget: Gadget) => void) {
  const list = element("#bench-list", HTMLElement);
  const gain = element("#bench-gain", HTMLElement);
  const better = element("#bench-better", HTMLElement);
  const cards = RECIPES.map((recipe) => createCard(list, recipe, onPick));
  const gadgets = GADGETS.map((gadget) => ({ gadget, draw: createGadgetCard(list, gadget, onMake) }));
  return (view: View, chosen: Recipe): void => {
    const offered = gadgetCards(view);
    for (const { gadget, draw } of gadgets) draw(JSON.stringify(offered.find((card) => card.gadget === gadget) ?? null));
    benchCards(view).forEach((card, index) => {
      cards[index]?.(card, card.recipe === chosen);
      if (card.recipe !== chosen) return;
      setText(gain, `${card.gain} Crops spent here cannot be cooked.`);
      setText(better, card.better);
    });
  };
}

export interface GadgetCard {
  readonly gadget: Gadget;
  readonly have: string;
  readonly needs: readonly { readonly material: Material; readonly count: number; readonly have: number }[];
  readonly possible: boolean;
}

const GADGET_COSTS: Readonly<Record<Gadget, Partial<Record<Material, number>>>> = { glueTrap: GLUE_TRAP.cost, shellWall: SHELL_WALL.cost };

/** What enemies left makes glue traps and shell walls. Each is on the bench once the farm has its material, or one in stock. */
export function gadgetCards({ materials, gadgets }: Pick<View, "materials" | "gadgets">): readonly GadgetCard[] {
  return GADGETS.flatMap((gadget) => {
    const needs = (Object.entries(GADGET_COSTS[gadget]) as [Material, number][]).map(([material, count]) => ({ material, count, have: materials[material] }));
    if (gadgets[gadget] === 0 && needs.every(({ have }) => have === 0)) return [];
    return [{ gadget, have: `${gadgets[gadget]} to place`, needs, possible: canMakeGadget({ materials }, gadget) }];
  });
}

/** A glue trap or shell wall: a click makes one at once, from the farm's materials. */
function createGadgetCard(list: HTMLElement, gadget: Gadget, onMake: (gadget: Gadget) => void) {
  const card = copyOf("#recipe");
  const button = element("button", HTMLButtonElement, card);
  const needsRow = element(".needs", HTMLElement, card);
  const tag = element(".tag", HTMLElement, card);
  element(".worth", HTMLElement, card).remove();
  element("img", HTMLImageElement, card).src = iconOf(gadget);
  setText(element(".dish-name", HTMLElement, card), BUILD_NAMES[gadget]);
  card.classList.add("gadget");
  onGameClick(button, () => {
    onMake(gadget);
  });
  list.append(card);
  return onChange<string>((json) => {
    const now = JSON.parse(json) as GadgetCard | null;
    card.hidden = now === null;
    if (!now) return;
    button.classList.toggle("impossible", !now.possible);
    setText(tag, now.have);
    const cost = now.needs.map(({ material, count, have }) => `${count} ${MATERIAL_NAMES[material]}, the farm has ${have}`).join(", ");
    button.ariaLabel = `Make a ${BUILD_NAMES[gadget]}: ${GADGET_DOES[gadget]} Takes ${cost}. ${now.have}.`;
    needsRow.replaceChildren(
      ...now.needs.map(({ material, count, have }) => {
        const need = document.createElement("span");
        const stock = document.createElement("small");
        need.className = have < count ? "need short" : "need";
        stock.textContent = have < count ? `only ${have}` : `of ${have}`;
        need.append(icon(material), String(count), stock);
        return need;
      }),
    );
  });
}

/** At night the hotbar stays up for whoever is fighting next to the bench, because their ammo matters more. */
export function showsBench(phase: View["phase"], craft: Recipe | null): craft is Recipe {
  return craft !== null && phase !== "night";
}
