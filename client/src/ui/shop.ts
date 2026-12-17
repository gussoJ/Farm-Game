import { DISH_IDS } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { CropId, DefenseId, DishId, GameEvent, SeedId, Slot, TechId } from "../../../shared/state";
import { canBuyTech } from "../../../shared/tech";
import { BIG_CAN_FACTOR, CAN_USES, CROPS, DEFENSES, DISHES, PUFFBALL, QUICK_STOVE_SPEED, SPRINKLER_REACH, TECH, THORN } from "../../../shared/tuning";
import { CROP_NAMES, DISH_NAMES, SEED_NAMES, TECH_NAMES } from "../names";
import { CROP_IDS } from "../recipe";
import { copyOf, icon, iconOf, play } from "./draw";
import { element, setText } from "./elements";

const BUNDLES = [1, 5] as const;
/** Lines of the purchase list that stay readable. */
const PURCHASES_SHOWN = 3;

export interface Purchase {
  readonly slot: Slot;
  readonly what: SeedId | TechId;
  readonly count: number;
}

/** What an event says was bought, if anything. */
export function purchaseOf(event: GameEvent): Purchase | null {
  if (event.type === "bought") return { slot: event.slot, what: event.crop, count: event.count };
  return event.type === "boughtTech" ? { slot: event.slot, what: event.tech, count: 1 } : null;
}

/** Adds a purchase, newest first. Buying the same thing again only makes that line's number grow. */
export function addPurchase(list: readonly Purchase[], { slot, what, count }: Purchase): readonly Purchase[] {
  const [latest, ...older] = list;
  if (latest?.slot === slot && latest.what === what) return [{ ...latest, count: latest.count + count }, ...older];
  return [{ slot, what, count }, ...list].slice(0, PURCHASES_SHOWN);
}

/** For example "5 carrot seeds" or "a Sprinkler". */
export function purchaseWords({ what, count }: Omit<Purchase, "slot">): string {
  if (what in CROPS) return `${count} ${CROP_NAMES[what as CropId].one} ${count === 1 ? "seed" : "seeds"}`;
  if (what in DEFENSES) return `${count} ${what} ${count === 1 ? "seed" : "seeds"}`;
  const tech = what as TechId;
  if (count > 1) return `${count} ${TECH_NAMES[tech]}s`;
  return `${TECH[tech].limit === 1 ? "the" : "a"} ${TECH_NAMES[tech]}`;
}

const SPRINKLED = SPRINKLER_REACH * 2 + 1;
/** What each upgrade does, in one short line. */
export const DOES: Readonly<Record<TechId, string>> = {
  bigCan: `Cans hold ${CAN_USES * BIG_CAN_FACTOR}, not ${CAN_USES}.`,
  quickStove: `Stoves ${Math.round((QUICK_STOVE_SPEED - 1) * 100)}% faster.`,
  sprinkler: `Waters ${SPRINKLED} by ${SPRINKLED} each morning.`,
  turret: "Shoots slugs, not crows.",
};

export interface Upgrade {
  /** How many of how many, for example "1 of 2". */
  readonly owned: string;
  /** The farm has as many as it can. */
  readonly isFull: boolean;
  readonly canBuy: boolean;
  /** For screen readers. */
  readonly label: string;
}

export function upgradeFor(view: View, tech: TechId): Upgrade {
  const { limit, price } = TECH[tech];
  const have = view.tech[tech];
  const isFull = have >= limit;
  const canBuy = canBuyTech(view, tech);
  const offer = `Buy ${purchaseWords({ what: tech, count: 1 })} for ${price}${canBuy ? "" : ". Not enough money"}`;
  const label = isFull ? `${TECH_NAMES[tech]}: you have ${have}, and that is the most a farm can have` : offer;
  return { owned: `${have} of ${limit}`, isFull, canBuy, label };
}

/** What each plant that guards the field does, in one honest line. */
export const GUARD_DOES: Readonly<Record<DefenseId, string>> = {
  marigold: "Slugs leave the crops beside it alone while they can reach others. Crows do not care.",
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
  setText(element(".crop-name", HTMLElement, row), isCropSeed(crop) ? CROP_NAMES[crop].many : `${SEED_NAMES[crop]}s`);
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
  element("img", HTMLImageElement, row).src = iconOf(tech);
  setText(element(".tech-name", HTMLElement, row), TECH_NAMES[tech]);
  setText(element(".does", HTMLElement, row), DOES[tech]);
  setText(element(".cost", HTMLElement, row), String(TECH[tech].price));
  button.addEventListener("click", () => {
    onBuy(tech);
  });
  list.append(row);

  return (view: View): void => {
    const now = upgradeFor(view, tech);
    setText(owned, now.owned);
    setText(words, now.isFull ? "Owned" : "Buy");
    row.classList.toggle("full", now.isFull);
    if (button.disabled === now.canBuy) button.disabled = !now.canBuy;
    if (button.ariaLabel !== now.label) button.ariaLabel = now.label;
  };
}

/** Crop seeds and plants that guard share one shelf, one list at a time, so the shop stays calm. */
function createSeedTabs(): void {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("#shop .seed-tabs [role=tab]")];
  const choose = (chosen: HTMLButtonElement) => {
    for (const tab of tabs) {
      const isChosen = tab === chosen;
      tab.ariaSelected = String(isChosen);
      tab.tabIndex = isChosen ? 0 : -1;
      element(`#${tab.getAttribute("aria-controls") ?? ""}`, HTMLElement).hidden = !isChosen;
    }
  };
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => {
      choose(tab);
    });
    tab.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      if (!step || !next) return;
      choose(next);
      next.focus();
    });
  }
}

interface Options {
  readonly onBuy: (crop: SeedId, count: number) => void;
  readonly onBuyTech: (tech: TechId) => void;
}

/** Seeds and farm upgrades for sale, paid from the shared purse, and who just bought what. */
export function createShop({ onBuy, onBuyTech }: Options) {
  const money = element("#shop-money", HTMLElement);
  const log = element("#purchases", HTMLElement);
  createSeedTabs();
  const packets = [
    ...CROP_IDS.map((crop) => createPacket(element("#packets", HTMLElement), crop, onBuy)),
    ...(Object.keys(DEFENSES) as DefenseId[]).map((guard) => createPacket(element("#guards", HTMLElement), guard, onBuy)),
  ];
  const upgrades = (Object.keys(TECH) as TechId[]).map((tech) => createUpgrade(element("#upgrades", HTMLElement), tech, onBuyTech));
  let purchases: readonly Purchase[] = [];
  let day = 0;

  return {
    bought(event: Purchase, players: View["players"]): void {
      purchases = addPurchase(purchases, event);
      log.replaceChildren(...purchases.map((purchase) => purchaseLine(purchase, players.find(({ slot }) => slot === purchase.slot)?.name ?? "Your partner")));
      if (log.firstElementChild) play(log.firstElementChild, [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], 240);
    },
    update(view: View): void {
      if (view.day !== day) {
        day = view.day;
        purchases = [];
        log.replaceChildren();
      }
      setText(money, String(view.money));
      for (const draw of [...packets, ...upgrades]) draw(view);
    },
  };
}

function purchaseLine({ slot, ...bought }: Purchase, name: string): HTMLElement {
  const line = document.createElement("li");
  line.append(shirt(slot), `${name} bought ${purchaseWords(bought)}`);
  return line;
}

/** A dot in the color of a player's shirt. */
export function shirt(slot: Slot): HTMLElement {
  const dot = document.createElement("span");
  dot.className = "shirt";
  dot.dataset["slot"] = String(slot);
  return dot;
}
