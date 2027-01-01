import { boardsOf } from "../../../shared/kitchen";
import type { View } from "../../../shared/snapshot";
import { type CropId, distance, NO_LAND, type Phase, type Player, type Point, STOVES } from "../../../shared/state";
import { CROPS, KITCHEN, WORKBENCH } from "../../../shared/tuning";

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

/** Crops show where they are spent, and for a moment after they change. */
export function showsCrops({ phase, at, sinceChange, land = NO_LAND }: { readonly phase: Phase; readonly at: Point; readonly sinceChange: number; readonly land?: Land }): boolean {
  return phase === "morning" || sinceChange <= CROPS_SECONDS || isNear(at, [...kitchenSpots(land), WORKBENCH]);
}

/** A wild crop is counted only once the farm has some, or the land it grows on. */
export function showsStore({ crops, land }: Pick<View, "crops" | "land">, crop: CropId): boolean {
  return CROPS[crop].seedPrice > 0 || crops[crop] > 0 || land.west;
}

export type Voice = "calm" | "hurt" | "down";

/** `most` is the health the partner's own body can have. */
export function partnerVoice({ hp }: Pick<Player, "hp">, most: number): Voice {
  if (hp === 0) return "down";
  return hp < most * HURT ? "hurt" : "calm";
}
