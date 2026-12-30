import type { View } from "../../../shared/snapshot";
import type { BlueprintId, GearId, LandId, Material, TechId } from "../../../shared/state";
import { hasRoomFor, isSold, nextMaterial, nextPrice, ownedOf } from "../../../shared/tech";
import { BLUEPRINTS, GEAR, LAND, TECH } from "../../../shared/tuning";
import { LAND_IDS } from "../../../shared/world";
import { BLUEPRINT_NAMES, GEAR_NAMES, LAND_NAMES, TECH_NAMES, techArticle } from "../names";
import { LAND_SIGN_AT } from "./does";
import { BLUEPRINT_IDS, blueprintOffer, GEAR_IDS, holdersOnShelf } from "./wares";

type ShopId = TechId | BlueprintId | GearId;

/** What a little more money would buy. */
export interface Next {
  readonly id: ShopId;
  /** Coins still missing. */
  readonly short: number;
}

const TECH_IDS = Object.keys(TECH) as readonly TechId[];
/** What money alone buys also costs none of this. */
const NOTHING_MORE = { material: "slime", count: 0 } as const;

/** Everything in the shop that money alone would buy: not owned yet, and its material already there. */
function wanted(view: View): readonly { readonly id: ShopId; readonly price: number }[] {
  const holders = holdersOnShelf(view);
  const hasMaterialFor = ({ material, count }: { readonly material: Material; readonly count: number }) => view.materials[material] >= count;
  const owned = (id: TechId) => ownedOf(view.tech, id);
  // The first of a new kind of turret also costs a material, as a blueprint does.
  const isForMoney = (id: TechId) => isSold(view, id) && hasRoomFor(view.tech, id) && hasMaterialFor(nextMaterial(id, owned(id)) ?? NOTHING_MORE);
  return [
    ...TECH_IDS.filter(isForMoney).map((id) => ({ id, price: nextPrice(id, owned(id)) })),
    ...BLUEPRINT_IDS.filter((id) => blueprintOffer(view, id).state === "buy" && holders.includes(BLUEPRINTS[id].holder) && hasMaterialFor(BLUEPRINTS[id])).map((id) => ({ id, price: BLUEPRINTS[id].price })),
    ...GEAR_IDS.filter((id) => !view.outfit.gear.includes(id) && hasMaterialFor(GEAR[id])).map((id) => ({ id, price: GEAR[id].price })),
  ];
}

/** The one thing the shop marks: what the least more money would buy. Null when everything left is in reach, or nothing is left. */
export function nextInShop(view: View): Next | null {
  const tooDear = wanted(view).filter(({ price }) => price > view.money);
  const nearest = tooDear.reduce<(typeof tooDear)[number] | undefined>((best, each) => (best && best.price <= each.price ? best : each), undefined);
  return nearest ? { id: nearest.id, short: nearest.price - view.money } : null;
}

/** With its article: "the" for what a farm has one of, "a" for the first of what it can have any number of, then "another". */
function nameOf(id: ShopId, { tech }: Pick<View, "tech">): string {
  if (id in GEAR) return `the ${GEAR_NAMES[id as GearId]}`;
  if (!(id in TECH)) return `the ${BLUEPRINT_NAMES[id as BlueprintId]} blueprint`;
  return `${techArticle(tech, id as TechId)} ${TECH_NAMES[id as TechId]}`;
}

/** The cheapest land not yet bought. */
function nextLand({ land }: Pick<View, "land">): LandId | undefined {
  return LAND_IDS.filter((id) => !land[id]).sort((a, b) => LAND[a].price - LAND[b].price)[0];
}

/** One line each morning about the next thing worth saving for: land first, then whatever the shop still has. */
export function reachLine(view: View): string | null {
  const land = nextLand(view);
  if (land) {
    const { price } = LAND[land];
    const name = LAND_NAMES[land];
    return price > view.money ? `${price - view.money} more and the ${name} is yours.` : `The ${name} is yours for ${price}. Its sign stands ${LAND_SIGN_AT[land]}.`;
  }
  const next = nextInShop(view);
  return next && `${next.short} more and ${nameOf(next.id, view)} is yours.`;
}
