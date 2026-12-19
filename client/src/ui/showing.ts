import { boardsOf } from "../../../shared/kitchen";
import type { View } from "../../../shared/snapshot";
import { type CropId, distance, NO_LAND, type Phase, type Player, type Point, STOVES } from "../../../shared/state";
import { CROPS, KITCHEN, PLAYER_MAX_HP, WORKBENCH } from "../../../shared/tuning";

/** Close enough to a place to be busy there, in meters. */
const NEAR = 3;
/** How long the crops stay up after they change, in seconds. */
const CROPS_SECONDS = 3;
/** Share of health below which the partner's sign speaks up. */
const HURT = 0.35;

type Land = View["land"];

/** The stoves in use: the kitchen's two, and the barn's once the north grounds are bought. */
export function stovesOf(land: Land): readonly Point[] {
  return land.north ? STOVES : KITCHEN.stoves;
}

const kitchenSpots = (land: Land): readonly Point[] => [...boardsOf({ land }), ...stovesOf(land), KITCHEN.crate];
const isNear = (at: Point, spots: readonly Point[]): boolean => spots.some((spot) => distance(at, spot) <= NEAR);

/** The whole order card, instead of its one line. */
export function isOrderOpen(at: Point, tabbed: boolean, land: Land = NO_LAND): boolean {
  return tabbed || isNear(at, kitchenSpots(land));
}

/** Crops show where they are spent, and for a moment after they change. */
export function showsCrops({ phase, at, sinceChange, land = NO_LAND }: { readonly phase: Phase; readonly at: Point; readonly sinceChange: number; readonly land?: Land }): boolean {
  return phase === "morning" || sinceChange <= CROPS_SECONDS || isNear(at, [...kitchenSpots(land), WORKBENCH]);
}

/** A wild crop is counted only once the farm has some, or the land it grows on. */
export function showsStore({ crops, land }: Pick<View, "crops" | "land">, crop: CropId): boolean {
  return CROPS[crop].seedPrice > 0 || crops[crop] > 0 || land.west;
}

export type Voice = "calm" | "hurt" | "down";

export function partnerVoice({ hp }: Pick<Player, "hp">): Voice {
  if (hp === 0) return "down";
  return hp < PLAYER_MAX_HP * HURT ? "hurt" : "calm";
}
