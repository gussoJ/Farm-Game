import { distance, type Phase, type Player, type Point } from "../../../shared/state";
import { KITCHEN, PLAYER_MAX_HP, WORKBENCH } from "../../../shared/tuning";

/** Close enough to a place to be busy there, in meters. */
const NEAR = 3;
/** How long the crops stay up after they change, in seconds. */
const CROPS_SECONDS = 3;
/** Share of health below which the partner's sign speaks up. */
const HURT = 0.35;

const KITCHEN_SPOTS: readonly Point[] = [KITCHEN.board, ...KITCHEN.stoves, KITCHEN.crate];
const isNear = (at: Point, spots: readonly Point[]): boolean => spots.some((spot) => distance(at, spot) <= NEAR);

/** The whole order card, instead of its one line. */
export function isOrderOpen(at: Point, tabbed: boolean): boolean {
  return tabbed || isNear(at, KITCHEN_SPOTS);
}

/** Crops show where they are spent, and for a moment after they change. */
export function showsCrops({ phase, at, sinceChange }: { readonly phase: Phase; readonly at: Point; readonly sinceChange: number }): boolean {
  return phase === "morning" || sinceChange <= CROPS_SECONDS || isNear(at, [...KITCHEN_SPOTS, WORKBENCH]);
}

export type Voice = "calm" | "hurt" | "down";

export function partnerVoice({ hp }: Pick<Player, "hp">): Voice {
  if (hp === 0) return "down";
  return hp < PLAYER_MAX_HP * HURT ? "hurt" : "calm";
}
