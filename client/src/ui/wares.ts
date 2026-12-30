import type { View } from "../../../shared/snapshot";
import { type BlueprintId, type GearId, type GearSlot, type Holder, isWeaponHolder, type Material, type WeaponHolder } from "../../../shared/state";
import { BLUEPRINTS, GEAR } from "../../../shared/tuning";
import { canBuyBlueprint, canBuyGear, fittedTo, owedChoices } from "../../../shared/workshop";
import { BLUEPRINT_NAMES, GEAR_NAMES, HOLDER_NAMES, MATERIAL_NAMES } from "../names";
import { worldOf } from "../net/farmClient";
import { WEAPONS } from "../toolbelt";
import { copyOf, iconOf, onChange } from "./draw";
import { BLUEPRINT_DOES, GEAR_DOES } from "./does";
import { element, setText } from "./elements";

export const BLUEPRINT_IDS = Object.keys(BLUEPRINTS) as readonly BlueprintId[];
export const GEAR_IDS = Object.keys(GEAR) as readonly GearId[];
/** The farm's own things, in the Farm tab. Weapons are in the Gear tab. */
export const FARM_HOLDERS: readonly Holder[] = ["turret", "kitchen", "field"];
/** The weapons a blueprint fits: all but the Pink Wobbler. */
const PRINTED = WEAPONS.filter((weapon): weapon is WeaponHolder => weapon !== "wobbler");
export const GEAR_SLOTS: readonly GearSlot[] = ["boots", "belt"];
const GEAR_SLOT_NAMES: Readonly<Record<GearSlot, string>> = { boots: "Boots", belt: "Belt" };

interface Cost {
  readonly price: number;
  readonly material: Material;
  readonly count: number;
}

/** A blueprint or a piece of gear as the shop shows it to one player. */
export interface Offer {
  /** For sale; one of two to pick for free at the workbench; owned and can be fitted or put on now; fitted or worn; or owned and not to be changed right now. */
  readonly state: "buy" | "free" | "choose" | "chosen" | "owned";
  readonly canBuy: boolean;
  /** Coins still missing. 0 once the money is there. */
  readonly short: number;
  /** For screen readers. */
  readonly label: string;
}

function forSale(view: View, name: string, { price, material, count }: Cost, canBuy: boolean): Offer {
  const short = Math.max(0, price - view.money);
  const why = canBuy ? "" : `. Not enough ${short > 0 ? "money" : MATERIAL_NAMES[material]}`;
  return { state: "buy", canBuy, short, label: `Buy the ${name} for ${price} and ${count} ${MATERIAL_NAMES[material]}${why}` };
}

const had = (state: Offer["state"], label: string): Offer => ({ state, canBuy: false, short: 0, label });

/** Whether this player has the blueprint: a weapon's among their own, any other among the farm's. The view is the player's own. */
export function ownsBlueprint(view: Pick<View, "blueprints" | "outfit">, id: BlueprintId): boolean {
  return (isWeaponHolder(BLUEPRINTS[id].holder) ? view.outfit.blueprints : view.blueprints).includes(id);
}

export function blueprintOffer(view: View, id: BlueprintId): Offer {
  const name = BLUEPRINT_NAMES[id];
  const { holder } = BLUEPRINTS[id];
  // Selling what is still free would take the pick away for money.
  if (isWeaponHolder(holder) && owedChoices(view).some((weapon) => weapon === holder)) return had("free", `${name} blueprint. Pick one of the two for free at the workbench`);
  if (!ownsBlueprint(view, id)) return forSale(view, `${name} blueprint`, BLUEPRINTS[id], canBuyBlueprint(worldOf(view).farm, id));
  if (fittedTo(view, holder) === id) return had("chosen", `${name}, fitted to the ${HOLDER_NAMES[holder]}`);
  if (view.phase === "morning") return had("choose", `Fit ${name} to the ${HOLDER_NAMES[holder]}`);
  return had("owned", `${name}. Blueprints are changed in the morning`);
}

/** Boots and belts are each player's own: the view is theirs. */
export function gearOffer(view: View, id: GearId): Offer {
  const name = GEAR_NAMES[id];
  const { gear, worn } = view.outfit;
  if (!gear.includes(id)) return forSale(view, name, GEAR[id], canBuyGear(worldOf(view).farm, id));
  if (view.phase === "night") return had("owned", `${name}. Changed by day`);
  return worn[GEAR[id].slot] === id ? had("chosen", `You wear the ${name}`) : had("choose", `Put on the ${name}`);
}

/** What the farm has that can hold a blueprint: weapons it has made, a turret it owns, and always the kitchen and the fields. */
export function holdersOnShelf(view: Pick<View, "weapons" | "tech">): readonly Holder[] {
  const weapons = PRINTED.filter((weapon) => weapon === "shooter" || view.weapons[weapon] > 0);
  return [...weapons, ...FARM_HOLDERS.filter((holder) => holder !== "turret" || view.tech.turret > 0)];
}

const WORDS = { buy: "Buy", owned: "Owned", free: "Free at the bench" } as const;

interface Ware {
  readonly name: string;
  readonly does: string;
  readonly picture: string;
  readonly cost: Cost;
  /** What the button says once it is owned: to choose it, and when it is chosen. */
  readonly words: readonly [choose: string, chosen: string];
  readonly onClick: (state: Offer["state"]) => void;
}

/** One blueprint or piece of gear: its picture, what it does, and a button that buys it, then chooses it. */
function createWare(list: HTMLElement, ware: Ware) {
  const row = copyOf("#ware");
  const button = element("button", HTMLButtonElement, row);
  const words = element(".words", HTMLElement, row);
  let state: Offer["state"] = "buy";
  element("img", HTMLImageElement, row).src = iconOf(ware.picture);
  setText(element(".ware-name", HTMLElement, row), ware.name);
  row.dataset["card"] = ware.does;
  setText(element(".cost", HTMLElement, row), String(ware.cost.price));
  setText(element(".count", HTMLElement, row), String(ware.cost.count));
  Object.assign(element(".material", HTMLImageElement, row), { src: iconOf(ware.cost.material), alt: MATERIAL_NAMES[ware.cost.material] });
  button.addEventListener("click", () => {
    ware.onClick(state);
  });
  list.append(row);

  const draw = onChange<string>((json) => {
    const { offer, next } = JSON.parse(json) as { offer: Offer; next: boolean };
    state = offer.state;
    row.dataset["state"] = offer.state;
    row.classList.toggle("next", next);
    const [choose, chosen] = ware.words;
    setText(words, next ? `${offer.short} more` : offer.state === "choose" ? choose : offer.state === "chosen" ? chosen : WORDS[offer.state]);
    button.disabled = offer.state === "owned" || offer.state === "free" || (offer.state === "buy" && !offer.canBuy);
    // The words on the card are seen only on hover, so a screen reader hears them with the button.
    button.ariaLabel = `${offer.label}. ${ware.does}`;
    if (offer.state !== "buy") button.ariaPressed = String(offer.state === "chosen");
  });
  return (offer: Offer, next: boolean): void => {
    draw(JSON.stringify({ offer, next }));
  };
}

/** A headed group of wares: one thing's blueprints, or all the boots. */
function createGroup(shelf: HTMLElement, name: string, picture: string | null) {
  const group = copyOf("#ware-group");
  const image = element("img", HTMLImageElement, group);
  if (picture) image.src = iconOf(picture);
  else image.remove();
  setText(element(".group-name", HTMLElement, group), name);
  shelf.append(group);
  return { group, list: element("ul", HTMLElement, group) };
}

export interface WareOptions {
  readonly onBuyBlueprint: (blueprint: BlueprintId) => void;
  readonly onFit: (holder: Holder, blueprint: BlueprintId) => void;
  readonly onBuyGear: (gear: GearId) => void;
  readonly onWear: (gearSlot: GearSlot, gear: GearId) => void;
}

/** Icons of the things that hold blueprints. The kitchen and the fields have no model of their own. */
const HOLDER_PICTURES: Readonly<Record<Holder, string>> = { shooter: "shooter", crossbow: "crossbow", mortar: "mortar", blunderbuss: "blunderbuss", turret: "turret", kitchen: "stove", field: "field" };

function createHolder(shelf: HTMLElement, holder: Holder, { onBuyBlueprint, onFit }: WareOptions) {
  const { group, list } = createGroup(shelf, HOLDER_NAMES[holder], HOLDER_PICTURES[holder]);
  const wares = BLUEPRINT_IDS.filter((id) => BLUEPRINTS[id].holder === holder).map((id) => ({
    id,
    draw: createWare(list, {
      name: BLUEPRINT_NAMES[id],
      does: BLUEPRINT_DOES[id],
      picture: `blueprint-${id}`,
      cost: BLUEPRINTS[id],
      words: ["Fit", "Fitted"],
      onClick: (state) => {
        if (state === "buy") onBuyBlueprint(id);
        else if (state === "choose") onFit(holder, id);
      },
    }),
  }));
  return (view: View, next: string | null): void => {
    const shown = holdersOnShelf(view).includes(holder);
    if (group.hidden === shown) group.hidden = !shown;
    if (shown) for (const { id, draw } of wares) draw(blueprintOffer(view, id), next === id);
  };
}

function createGearSlot(shelf: HTMLElement, gearSlot: GearSlot, { onBuyGear, onWear }: WareOptions) {
  const { list } = createGroup(shelf, GEAR_SLOT_NAMES[gearSlot], null);
  const wares = GEAR_IDS.filter((id) => GEAR[id].slot === gearSlot).map((id) => ({
    id,
    draw: createWare(list, {
      name: GEAR_NAMES[id],
      does: GEAR_DOES[id],
      picture: `${gearSlot}-${id}`,
      cost: GEAR[id],
      words: ["Wear", "Worn"],
      onClick: (state) => {
        if (state === "buy") onBuyGear(id);
        else if (state === "choose") onWear(gearSlot, id);
      },
    }),
  }));
  return (view: View, next: string | null): void => {
    for (const { id, draw } of wares) draw(gearOffer(view, id), next === id);
  };
}

/** Blueprints for the farm's own things, blueprints for weapons, and what a farmer wears. `next` is the one thing the shop marks. */
export function createWares(options: WareOptions) {
  const shelf = (id: string) => element(`#${id}`, HTMLElement);
  const holders = [
    ...FARM_HOLDERS.map((holder) => createHolder(shelf("farm-prints"), holder, options)),
    ...PRINTED.map((weapon) => createHolder(shelf("weapon-prints"), weapon, options)),
  ];
  const slots = GEAR_SLOTS.map((gearSlot) => createGearSlot(shelf("wear"), gearSlot, options));
  return (view: View, next: string | null): void => {
    for (const draw of holders) draw(view, next);
    for (const draw of slots) draw(view, next);
  };
}
