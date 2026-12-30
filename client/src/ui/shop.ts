import { DISH_IDS } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { BlueprintId, CropId, DefenseId, DishId, GameEvent, GearId, Material, SeedId, Slot, TechId } from "../../../shared/state";
import { canBuyTech, isSold, limitOf, nextMaterial, nextPrice, ownedOf, soldFrom } from "../../../shared/tech";
import { BIG_CAN_FACTOR, BLUEPRINTS, CAN_USES, CROPS, DEFENSES, DISHES, GEAR, PUFFBALL, QUICK_STOVE_SPEED, SPRINKLER_REACH, TECH, THORN } from "../../../shared/tuning";
import { BLUEPRINT_NAMES, CROP_NAMES, DISH_NAMES, GEAR_NAMES, GUARD_NAMES, MATERIAL_NAMES, TECH_NAMES, techArticle } from "../names";
import { SOLD_CROPS } from "../recipe";
import { copyOf, icon, iconOf, play, shirt } from "./draw";
import { element, setText } from "./elements";
import { nextInShop } from "./reach";
import { createTabs } from "./tabs";
import { createWares, FARM_HOLDERS, type WareOptions } from "./wares";

const BUNDLES = [1, 5] as const;
/** Lines of the purchase list that stay readable. */
const PURCHASES_SHOWN = 3;

export interface Purchase {
  readonly slot: Slot;
  readonly what: SeedId | TechId | BlueprintId | GearId;
  readonly count: number;
}

/** What an event says was bought, if anything. */
export function purchaseOf(event: GameEvent): Purchase | null {
  if (event.type === "bought") return { slot: event.slot, what: event.crop, count: event.count };
  if (event.type === "boughtBlueprint") return { slot: event.slot, what: event.blueprint, count: 1 };
  if (event.type === "boughtGear") return { slot: event.slot, what: event.gear, count: 1 };
  return event.type === "boughtTech" ? { slot: event.slot, what: event.tech, count: 1 } : null;
}

/** Adds a purchase, newest first. Buying the same thing again only makes that line's number grow. */
export function addPurchase(list: readonly Purchase[], { slot, what, count }: Purchase): readonly Purchase[] {
  const [latest, ...older] = list;
  if (latest?.slot === slot && latest.what === what) return [{ ...latest, count: latest.count + count }, ...older];
  return [{ slot, what, count }, ...list].slice(0, PURCHASES_SHOWN);
}

/** For example "5 carrot seeds" or "a Sprinkler". */
export function purchaseWords({ what, count }: Omit<Purchase, "slot">, tech: Readonly<Partial<Record<TechId, number>>> = {}): string {
  if (what in CROPS) return `${count} ${CROP_NAMES[what as CropId].one} ${count === 1 ? "seed" : "seeds"}`;
  if (what in DEFENSES) return `${count} ${what} ${count === 1 ? "seed" : "seeds"}`;
  if (what in BLUEPRINTS) return `the ${BLUEPRINT_NAMES[what as BlueprintId]} blueprint`;
  if (what in GEAR) return `the ${GEAR_NAMES[what as GearId]}`;
  const id = what as TechId;
  if (count > 1) return `${count} ${TECH_NAMES[id]}s`;
  return `${techArticle(tech, id)} ${TECH_NAMES[id]}`;
}

const SPRINKLED = SPRINKLER_REACH * 2 + 1;
/** What each upgrade does, in one short line. */
export const DOES: Readonly<Record<TechId, string>> = {
  bigCan: `Your own can holds ${CAN_USES * BIG_CAN_FACTOR}, not ${CAN_USES}.`,
  quickStove: `Stoves ${Math.round((QUICK_STOVE_SPEED - 1) * 100)}% faster.`,
  sprinkler: `Waters ${SPRINKLED} by ${SPRINKLED} each morning.`,
  turret: "Shoots slugs, not crows.",
  mortarTurret: "Shells three or more pests that crowd together. Not one alone, and not up close.",
  boltThrower: "Shoots beetles and spitters through their armor. Not slugs, not crows.",
  crowRattle: "Scares off a crow that has picked a crop. Hurts nothing.",
};

/** The picture of each, from the icons the game has. The three new kinds borrow their weapon's or their prey's until their own are drawn. */
export const PICTURES: Readonly<Record<TechId, string>> = {
  bigCan: "bigCan",
  quickStove: "quickStove",
  sprinkler: "sprinkler",
  turret: "turret",
  mortarTurret: "mortar",
  boltThrower: "crossbow",
  crowRattle: "crow",
};

export interface Upgrade {
  /** How many the farm has: "1 of 1" for the can and the stove, "You have 2." for what is built. */
  readonly owned: string;
  /** Money for the next one. */
  readonly price: number;
  /** What the first of a kind also costs. Null: money alone. */
  readonly also: { readonly material: Material; readonly count: number } | null;
  /** The farm has the one it can have. Never true of anything built. */
  readonly isFull: boolean;
  /** The server counts this kind. One a release behind does not, and would not understand an order for it. */
  readonly isKnown: boolean;
  /** On sale today. */
  readonly isSold: boolean;
  /** The day it is first sold. */
  readonly soldFrom: number;
  readonly canBuy: boolean;
  /** For screen readers. */
  readonly label: string;
}

/** Why the offer cannot be taken, for a screen reader: the money first, then the material. */
function lacking(view: View, price: number, also: Upgrade["also"]): string {
  if (view.money < price) return ". Not enough money";
  return also && view.materials[also.material] < also.count ? `. Not enough ${MATERIAL_NAMES[also.material]}` : "";
}

export function upgradeFor(view: View, tech: TechId): Upgrade {
  const have = ownedOf(view.tech, tech);
  const limit = limitOf(tech);
  const [price, also] = [nextPrice(tech, have), nextMaterial(tech, have)];
  const isFull = limit !== null && have >= limit;
  const isOnSale = isSold(view, tech);
  const cost = `${price}${also ? ` and ${also.count} ${MATERIAL_NAMES[also.material]}` : ""}`;
  const offer = `Buy ${purchaseWords({ what: tech, count: 1 }, view.tech)} for ${cost}${lacking(view, price, also)}`;
  const label = isFull ? `${TECH_NAMES[tech]}: you have ${have}, and that is the most a farm can have` : isOnSale ? offer : `${TECH_NAMES[tech]}: sold from day ${soldFrom(tech)}`;
  return {
    owned: limit === null ? `You have ${have}.` : `${have} of ${limit}`,
    ...{ price, also, isFull, label },
    isKnown: tech in view.tech,
    isSold: isOnSale,
    soldFrom: soldFrom(tech),
    canBuy: canBuyTech(view, tech),
  };
}

/** What each plant that guards the field does, in one honest line. */
export const GUARD_DOES: Readonly<Record<DefenseId, string>> = {
  marigold: "Slugs spare the crops beside it while others are in reach. Not crows.",
  thornbush: `Slugs crawling through lose ${THORN.damage} health and slow down. ${DEFENSES.thornbush.uses} pricks. Grows on open ground too.`,
  puffball: `Bursts when an enemy comes close or it is shot: ${PUFFBALL.damage} damage to all around.`,
};

const isCropSeed = (seed: SeedId): seed is CropId => seed in CROPS;
const seedPrice = (seed: SeedId): number => (isCropSeed(seed) ? CROPS[seed].seedPrice : DEFENSES[seed].seedPrice);

export function seedFacts(seed: SeedId): { readonly grows: string; readonly dishes: readonly DishId[] } {
  if (!isCropSeed(seed)) return { grows: `Grown in ${DEFENSES[seed].days} days. ${GUARD_DOES[seed]}`, dishes: [] };
  return { grows: `Ripe in ${CROPS[seed].days} days`, dishes: DISH_IDS.filter((dish) => seed in DISHES[dish].needs) };
}

function createPacket(list: HTMLElement, crop: SeedId, onBuy: (crop: SeedId, count: number) => void) {
  const row = copyOf("#packet");
  const { grows, dishes } = seedFacts(crop);
  const owned = element(".owned", HTMLElement, row);
  element("img", HTMLImageElement, row).src = iconOf(`seeds-${crop}`);
  setText(element(".crop-name", HTMLElement, row), isCropSeed(crop) ? CROP_NAMES[crop].many : GUARD_NAMES[crop]);
  setText(element(".grows", HTMLElement, row), grows);
  element(".uses", HTMLElement, row).append(...dishes.map((dish) => icon(dish, `For ${DISH_NAMES[dish]}`)));
  const buttons = BUNDLES.map((count) => {
    const price = seedPrice(crop) * count;
    const button = document.createElement("button");
    const cost = document.createElement("span");
    cost.className = "price";
    cost.append(icon("coin"), String(price));
    button.append(`Buy ${count}`, cost);
    button.addEventListener("click", () => {
      onBuy(crop, count);
    });
    element(".buy", HTMLElement, row).append(button);
    return { button, count, price };
  });
  list.append(row);

  return (view: View): void => {
    setText(owned, String(view.seeds[crop]));
    for (const { button, count, price } of buttons) {
      const tooDear = price > view.money;
      if (button.disabled !== tooDear) button.disabled = tooDear;
      const label = `Buy ${purchaseWords({ what: crop, count })} for ${price}${tooDear ? ". Not enough money" : ""}`;
      if (button.ariaLabel !== label) button.ariaLabel = label;
    }
  };
}

function createUpgrade(list: HTMLElement, tech: TechId, onBuy: (tech: TechId) => void) {
  const row = copyOf("#upgrade");
  const button = element("button", HTMLButtonElement, row);
  const words = element(".words", HTMLElement, row);
  const owned = element(".owned", HTMLElement, row);
  const cost = element(".cost", HTMLElement, row);
  // What the first of a kind also costs, under its price.
  const [also, alsoIcon, alsoCount] = [document.createElement("span"), new Image(), document.createElement("span")];
  also.className = "price also";
  also.append(alsoIcon, alsoCount);
  button.append(also);
  element("img", HTMLImageElement, row).src = iconOf(PICTURES[tech]);
  setText(element(".tech-name", HTMLElement, row), TECH_NAMES[tech]);
  setText(element(".does", HTMLElement, row), DOES[tech]);
  button.addEventListener("click", () => {
    onBuy(tech);
  });
  list.append(row);

  /** `short`: coins missing, if this is the one thing the shop marks. */
  return (view: View, short: number | null): void => {
    const now = upgradeFor(view, tech);
    if (row.hidden === now.isKnown) row.hidden = !now.isKnown;
    setText(owned, now.isSold ? now.owned : "");
    setText(cost, String(now.price));
    setText(words, now.isFull ? "Owned" : !now.isSold ? `Day ${now.soldFrom}` : short === null ? "Buy" : `${short} more`);
    if (also.hidden !== (now.also === null)) also.hidden = now.also === null;
    if (now.also) {
      const src = iconOf(now.also.material);
      if (!alsoIcon.src.endsWith(src)) alsoIcon.src = src;
      setText(alsoCount, String(now.also.count));
    }
    row.classList.toggle("full", now.isFull);
    row.classList.toggle("unsold", !now.isSold);
    row.classList.toggle("next", short !== null);
    if (button.disabled === now.canBuy) button.disabled = !now.canBuy;
    if (button.ariaLabel !== now.label) button.ariaLabel = now.label;
  };
}

const MATERIALS: readonly Material[] = ["slime", "feathers", "shell"];

/** What enemies left, shown only on the shelves that take it in payment. */
function createMaterials() {
  const list = element("#materials", HTMLElement);
  const counts = MATERIALS.map((material) => {
    const item = document.createElement("li");
    const count = document.createElement("strong");
    item.append(icon(material, MATERIAL_NAMES[material]), count);
    list.append(item);
    return { material, item, count };
  });
  return {
    list,
    draw(materials: View["materials"]): void {
      for (const { material, item, count } of counts) {
        setText(count, String(materials[material]));
        item.classList.toggle("none", materials[material] === 0);
      }
    },
  };
}

/** The tab that holds something for sale. */
function tabOf(id: string): string {
  if (id in TECH) return "farm-tab";
  return id in BLUEPRINTS && FARM_HOLDERS.includes(BLUEPRINTS[id as BlueprintId].holder) ? "farm-tab" : "gear-tab";
}

interface Options extends WareOptions {
  readonly onBuy: (crop: SeedId, count: number) => void;
  readonly onBuyTech: (tech: TechId) => void;
}

/** One shop with three shelves: seeds, the farm's machines and blueprints, and what a farmer carries. Paid from the shared purse. */
export function createShop({ onBuy, onBuyTech, ...wareOptions }: Options) {
  const money = element("#shop-money", HTMLElement);
  const log = element("#purchases", HTMLElement);
  const materials = createMaterials();
  createTabs("#shop .shop-tabs", (id) => {
    materials.list.hidden = id === "seeds-tab";
  });
  const packets = [
    ...SOLD_CROPS.map((crop) => createPacket(element("#packets", HTMLElement), crop, onBuy)),
    ...(Object.keys(DEFENSES) as DefenseId[]).map((guard) => createPacket(element("#guards", HTMLElement), guard, onBuy)),
  ];
  const upgrades = (Object.keys(TECH) as TechId[]).map((tech) => ({ tech, draw: createUpgrade(element("#upgrades", HTMLElement), tech, onBuyTech) }));
  const drawWares = createWares(wareOptions);
  const tabs = [...document.querySelectorAll<HTMLElement>("#shop .shop-tabs [role=tab]")];
  let purchases: readonly Purchase[] = [];
  let day = 0;

  return {
    bought(event: Purchase, players: View["players"]): void {
      purchases = addPurchase(purchases, event);
      log.replaceChildren(...purchases.map((purchase) => purchaseLine(purchase, players.find(({ slot }) => slot === purchase.slot)?.name ?? "Your partner")));
      if (log.firstElementChild) play(log.firstElementChild, [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], 240);
    },
    /** The view is the player's own, so their weapon blueprints and gear are on the Gear shelf. */
    update(view: View): void {
      if (view.day !== day) {
        day = view.day;
        purchases = [];
        log.replaceChildren();
      }
      setText(money, String(view.money));
      const next = nextInShop(view);
      for (const draw of packets) draw(view);
      for (const { tech, draw } of upgrades) draw(view, next?.id === tech ? next.short : null);
      drawWares(view, next?.id ?? null);
      materials.draw(view.materials);
      for (const tab of tabs) tab.classList.toggle("has-next", next !== null && tabOf(next.id) === tab.id);
    },
  };
}

function purchaseLine({ slot, ...bought }: Purchase, name: string): HTMLElement {
  const line = document.createElement("li");
  line.append(shirt(slot), `${name} bought ${purchaseWords(bought)}`);
  return line;
}
