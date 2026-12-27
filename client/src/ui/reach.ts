import type { View } from "../../../shared/snapshot";
import type { BlueprintId, GearId, LandId, TechId } from "../../../shared/state";
import { BLUEPRINTS, GEAR, LAND, TECH } from "../../../shared/tuning";
import { LAND_IDS } from "../../../shared/world";
import { BLUEPRINT_NAMES, GEAR_NAMES, LAND_NAMES, TECH_NAMES } from "../names";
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

/** Everything in the shop that money alone would buy: not owned yet, and its material already there. */
function wanted(view: View): readonly { readonly id: ShopId; readonly price: number }[] {
  const holders = holdersOnShelf(view);
  const hasMaterialFor = ({ material, count }: (typeof GEAR)[GearId] | (typeof BLUEPRINTS)[BlueprintId]) => view.materials[material] >= count;
  return [
    ...TECH_IDS.filter((id) => view.tech[id] < TECH[id].limit).map((id) => ({ id, price: TECH[id].price })),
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

function nameOf(id: ShopId): string {
  if (id in TECH) return TECH_NAMES[id as TechId];
  return id in GEAR ? GEAR_NAMES[id as GearId] : `${BLUEPRINT_NAMES[id as BlueprintId]} blueprint`;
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
  return next && `${next.short} more and the ${nameOf(next.id)} is yours.`;
}
