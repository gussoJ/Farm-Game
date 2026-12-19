import { DISH_IDS, isOrderMet, payRate, secondsUntilVan, vanIsHere, welcomeVan } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { DishId, Phase } from "../../../shared/state";
import { DUSK_SECONDS, MAX_RAISES, STREAK_DAYS, VAN_ARRIVES } from "../../../shared/tuning";
import { worldOf } from "../net/farmClient";

export interface OrderLine {
  readonly dish: DishId;
  readonly needed: number;
  /** Handed over, up to what was ordered. */
  readonly done: number;
  /** Handed over on top of the order. */
  readonly extra: number;
}

export type VanStatus =
  /** `progress` is how much of the way it has driven, from 0 to 1. */
  | { readonly kind: "coming"; readonly seconds: number; readonly progress: number }
  /** `percent` is the share of the price it pays right now. `seconds` are left until it leaves. */
  | { readonly kind: "here"; readonly seconds: number; readonly percent: number }
  | { readonly kind: "away" };

export function orderLines({ order, crate }: Pick<View, "order" | "crate">): readonly OrderLine[] {
  return DISH_IDS.filter((dish) => order[dish] > 0 || crate[dish] > 0).map((dish) => ({
    dish,
    needed: order[dish],
    done: Math.min(order[dish], crate[dish]),
    extra: Math.max(0, crate[dish] - order[dish]),
  }));
}

/** `hasLeft`: the van took a full order early and is gone for the day. */
/** `arrives`: seconds into the day when the van comes, earlier than usual for a full order. */
export function vanStatus(phase: Phase, secondsLeft: number, hasLeft = false, arrives = VAN_ARRIVES): VanStatus {
  if (phase !== "day" || hasLeft) return { kind: "away" };
  if (vanIsHere({ phase, secondsLeft, report: { vanComes: arrives } })) {
    return { kind: "here", seconds: secondsLeft, percent: Math.round(payRate(secondsLeft, arrives) * 100) };
  }
  const seconds = secondsUntilVan(secondsLeft, arrives);
  return { kind: "coming", seconds, progress: 1 - seconds / arrives };
}

/** How long into dusk the day's result stays up, in seconds. After that there are other things to think about. */
const RESULT_SECONDS = 12;

export function showsResult(phase: Phase, secondsLeft: number, hasLeft = false): boolean {
  return (phase === "day" && hasLeft) || (phase === "dusk" && secondsLeft > DUSK_SECONDS - RESULT_SECONDS);
}

/** The tip for having the whole order in the crate as the van arrives. Asks the real rule, so the two cannot disagree. */
export function tipFor(view: View): number {
  return welcomeVan(worldOf({ ...view, crate: view.order })).farm.report.tips - view.report.tips;
}

/** True if the dish that was just handed over was the last one missing. */
export function completesOrder(view: View, dish: DishId): boolean {
  return isOrderMet(view) && view.crate[dish] === view.order[dish];
}

export function streakText({ streak, raises }: Pick<View, "streak" | "raises">): string {
  if (raises >= MAX_RAISES) return "Top pay reached";
  if (streak === 0) return `${STREAK_DAYS} full orders in a row raise the pay`;
  const missing = STREAK_DAYS - streak;
  return missing === 1 ? "1 more for a raise" : `${missing} more in a row for a raise`;
}
