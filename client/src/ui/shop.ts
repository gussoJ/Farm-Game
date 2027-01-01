import { DISH_IDS } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { BlueprintId, CropId, DefenseId, DishId, GameEvent, GearId, Material, SeedId, Slot, TechId } from "../../../shared/state";
import { canBuyTech, isSold, limitOf, nextMaterial, nextPrice, ownedOf, soldFrom } from "../../../shared/tech";
import { BIG_CAN_FACTOR, BLUEPRINTS, CAN_USES, CROPS, DEFENSES, DISHES, GEAR, MORTAR_TURRET, PUFFBALL, QUICK_STOVE_SPEED, SPRINKLER_REACH, TECH, THORN } from "../../../shared/tuning";
import { TURRET_ITEMS } from "../../../shared/turrets";
import { BLUEPRINT_NAMES, coins, CROP_NAMES, DISH_NAMES, GEAR_NAMES, GUARD_NAMES, MATERIAL_NAMES, TECH_NAMES, techArticle } from "../names";
import { SOLD_CROPS } from "../recipe";
import { copyOf, icon, iconOf, onChange, play, shirt } from "./draw";
import { element, setText } from "./elements";
import type { Notice } from "./notices";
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
/** What each is for, in one short line. */
export const DOES: Readonly<Record<TechId, string>> = {
  bigCan: `Your own can holds ${CAN_USES * BIG_CAN_FACTOR}, not ${CAN_USES}.`,
  quickStove: `Stoves ${Math.round((QUICK_STOVE_SPEED - 1) * 100)}% faster.`,
  sprinkler: `Waters ${SPRINKLED} by ${SPRINKLED} each morning.`,
  turret: "Shoots the nearest slug, beetle or spitter.",
  mortarTurret: `Shells a pack of ${MORTAR_TURRET.pack} or more.`,
  boltThrower: "Shoots beetles and spitters through armor.",
  crowRattle: "Scares one crow at a time off nearby crops.",
};

/** What each kind of turret cannot do, so a pair sees which gap it leaves open. */
export const CANNOT: Readonly<Partial<Record<TechId, string>>> = {
  turret: "Cannot hit crows or get through armor.",
  mortarTurret: `Cannot hit crows, or anything within ${MORTAR_TURRET.nearest} m.`,
  boltThrower: "Cannot aim at slugs or crows.",
  crowRattle: "Cannot turn the Magpie Queen. Hurts nothing.",
};

/** The lines of a kind's card: what it is for, then what it cannot do. */
export function aboutOf(tech: TechId): readonly string[] {
  const cannot = CANNOT[tech];
  return cannot ? [DOES[tech], cannot] : [DOES[tech]];
}

/** The picture of each: its own icon, by its own name. */
export const PICTURES: Readonly<Record<TechId, string>> = {
  ...{ bigCan: "bigCan", quickStove: "quickStove", sprinkler: "sprinkler", turret: "turret" },
  ...{ mortarTurret: "mortarTurret", boltThrower: "boltThrower", crowRattle: "crowRattle" },
};

const TURRET_TECH: ReadonlySet<TechId> = new Set(Object.values(TURRET_ITEMS));
/** The farm shelf's rows from the top: the turrets first, since a farm keeps buying those, and what it buys once last. */
export const SHELF: readonly TechId[] = [...TURRET_TECH, "sprinkler", "bigCan", "quickStove"];

/** The kinds first sold today. None on day 1, when all there is is new, and never one the server does not count. */
const newKinds = ({ day, tech }: Pick<View, "day" | "tech">): readonly TechId[] => SHELF.filter((id) => id in tech && day > 1 && soldFrom(id) === day);

/** What the shop says on the morning a kind is first sold. Null on every other day. */
export function newInShop(view: Pick<View, "day" | "tech">): string | null {
  const names = newKinds(view).map((id) => `the ${TECH_NAMES[id].toLowerCase()}`);
  return names.length > 0 ? `New in the shop: ${names.join(" and ")}.` : null;
}

/** The same line as the notice board keeps it that day, with what the kind is for and what it cannot do under it. */
export function shopNotice(view: Pick<View, "day" | "tech">): Notice | null {
  const title = newInShop(view);
  return title === null ? null : { title, detail: newKinds(view).flatMap(aboutOf).join(" "), day: view.day, phase: "morning" };
}

/** The picture for that line: the first new kind's own. */
export const newPicture = (view: Pick<View, "day" | "tech">): string | null => newKinds(view).map((id) => iconOf(PICTURES[id]))[0] ?? null;

/** The kinds the shop does not sell yet, each with the day it comes, the soonest first. One the server does not count never comes. */
export function comingKinds(view: Pick<View, "day" | "tech">): readonly { readonly tech: TechId; readonly day: number }[] {
  const waiting = SHELF.filter((tech) => tech in view.tech && !isSold(view, tech));
  return waiting.map((tech) => ({ tech, day: soldFrom(tech) })).toSorted((a, b) => a.day - b.day);
}

export interface Upgrade {
  /** How many the farm has: "1 of 1" for the can and the stove, "You have 2." for what is built. Of a first one that waits for its material, how much of that. */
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

/** Whether the first of a kind waits for its material. */
const isShortOf = (view: View, also: Upgrade["also"]): also is NonNullable<Upgrade["also"]> => also !== null && view.materials[also.material] < also.count;

/** Why the offer cannot be taken, for a screen reader: the money first, then the material. */
function lacking(view: View, price: number, also: Upgrade["also"]): string {
  if (view.money < price) return ". Not enough money";
  return isShortOf(view, also) ? `. Not enough ${MATERIAL_NAMES[also.material]}` : "";
}

export function upgradeFor(view: View, tech: TechId): Upgrade {
  const have = ownedOf(view.tech, tech);
  const limit = limitOf(tech);
  const [price, also] = [nextPrice(tech, have), nextMaterial(tech, have)];
  const isFull = limit !== null && have >= limit;
  const isOnSale = isSold(view, tech);
  const cost = `${price}${also ? ` and ${also.count} ${MATERIAL_NAMES[also.material]}` : ""}`;
  const offer = `Buy ${purchaseWords({ what: tech, count: 1 }, view.tech)} for ${cost}${lacking(view, price, also)}`;
  // Until its day a kind is a grey shape, which keeps its name to itself.
  const label = isFull ? `${TECH_NAMES[tech]}: you have ${have}, and that is the most a farm can have` : isOnSale ? offer : `Sold from day ${soldFrom(tech)}`;
  const built = isShortOf(view, also) ? `You have ${view.materials[also.material]} of ${also.count} ${MATERIAL_NAMES[also.material]}.` : `You have ${have}.`;
  return {
    owned: limit === null ? built : `${have} of ${limit}`,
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

/** How far up, in pixels, a card moves so the scrolling shelf does not cut it. */
export function liftOf(card: Pick<DOMRect, "top" | "bottom">, shelf: Pick<DOMRect, "top" | "bottom">): number {
  return Math.max(0, Math.min(card.bottom - shelf.bottom, card.top - shelf.top));
}

function createUpgrade(list: HTMLElement, tech: TechId, onBuy: (tech: TechId) => void) {
  const row = copyOf("#upgrade");
  const button = element("button", HTMLButtonElement, row);
  const words = element(".words", HTMLElement, row);
  const owned = element(".owned", HTMLElement, row);
  const cost = element(".cost", HTMLElement, row);
  // What the first of a kind also costs, beside its price.
  const alsoIcon = element(".material", HTMLImageElement, row);
  const alsoCount = element(".also", HTMLElement, row);
  const card = element(".card", HTMLElement, row);
  card.id = `about-${tech}`;
  card.append(...aboutOf(tech).map((line) => Object.assign(document.createElement("span"), { textContent: line })));
  button.setAttribute("aria-describedby", card.id);
  element("img", HTMLImageElement, row).src = iconOf(PICTURES[tech]);
  setText(element(".tech-name", HTMLElement, row), TECH_NAMES[tech]);
  // Never switched off for good: a button the keyboard cannot reach would keep its card from whoever cannot pay yet.
  button.addEventListener("click", () => {
    if (button.ariaDisabled !== "true") onBuy(tech);
  });
  list.append(row);
  // A frame later, when the shelf has scrolled to a row the keyboard reached.
  const keepWhole = () => requestAnimationFrame(() => {
    card.style.setProperty("--lift", "0px");
    const shelf = row.closest(".shelf");
    if (shelf) card.style.setProperty("--lift", `${liftOf(card.getBoundingClientRect(), shelf.getBoundingClientRect())}px`);
  });
  row.addEventListener("pointerenter", keepWhole);
  row.addEventListener("focusin", keepWhole);

  /** `short`: coins missing, if this is the one thing the shop marks. */
  return (view: View, short: number | null): void => {
    const now = upgradeFor(view, tech);
    const isShown = now.isKnown && now.isSold;
    if (row.hidden === isShown) row.hidden = !isShown;
    if (!isShown) return;
    setText(owned, now.owned);
    setText(cost, coins(now.price));
    setText(words, now.isFull ? "Owned" : short === null ? "Buy" : `${coins(short)} more`);
    if (alsoIcon.hidden !== (now.also === null)) alsoIcon.hidden = alsoCount.hidden = now.also === null;
    if (now.also) {
      const src = iconOf(now.also.material);
      if (!alsoIcon.src.endsWith(src)) alsoIcon.src = src;
      setText(alsoCount, String(now.also.count));
    }
    row.classList.toggle("full", now.isFull);
    row.classList.toggle("next", short !== null);
    const off = String(!now.canBuy);
    if (button.ariaDisabled !== off) button.ariaDisabled = off;
    if (button.ariaLabel !== now.label) button.ariaLabel = now.label;
  };
}

/** The kinds not sold yet, side by side as grey shapes with the day each comes, as the book shows what is not met. */
function createComing(list: HTMLElement) {
  const row = document.createElement("li");
  row.className = "later";
  list.append(row);
  const draw = onChange<string>((json) => {
    const kinds = JSON.parse(json) as readonly { readonly tech: TechId; readonly day: number; readonly label: string }[];
    row.hidden = kinds.length === 0;
    row.replaceChildren(
      ...kinds.map(({ tech, day, label }) => {
        const [shape, when] = [document.createElement("span"), document.createElement("small")];
        // The picture's name says it whole, so the short words under it are for the eye alone.
        when.ariaHidden = "true";
        setText(when, `Day ${day}`);
        shape.append(icon(PICTURES[tech], label), when);
        return shape;
      }),
    );
  });
  return (view: View): void => {
    draw(JSON.stringify(comingKinds(view).map((kind) => ({ ...kind, label: upgradeFor(view, kind.tech).label }))));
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
  const shelf = element("#upgrades", HTMLElement);
  const row = (tech: TechId) => ({ tech, draw: createUpgrade(shelf, tech, onBuyTech) });
  const turrets = SHELF.filter((tech) => TURRET_TECH.has(tech)).map(row);
  // The kinds to come are turrets, so their shapes follow the turrets on sale.
  const drawComing = createComing(shelf);
  const upgrades = [...turrets, ...SHELF.filter((tech) => !(TURRET_TECH.has(tech))).map(row)];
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
      setText(money, coins(view.money));
      const next = nextInShop(view);
      for (const draw of packets) draw(view);
      for (const { tech, draw } of upgrades) draw(view, next?.id === tech ? next.short : null);
      drawComing(view);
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
