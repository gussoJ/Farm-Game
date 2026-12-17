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

export function vanStatus(phase: Phase, secondsLeft: number): VanStatus {
  if (phase !== "day") return { kind: "away" };
  if (vanIsHere({ phase, secondsLeft })) {
    return { kind: "here", seconds: secondsLeft, percent: Math.round(payRate(secondsLeft) * 100) };
  }
  const seconds = secondsUntilVan(secondsLeft);
  return { kind: "coming", seconds, progress: 1 - seconds / VAN_ARRIVES };
}

/** The van's last stretch, in seconds. The whole card comes back for it, as a reminder. */
const ALMOST_HERE = 30;

/** Changes whenever something on the card is worth another look. The clock and the falling pay are not, because they never rest. */
export function orderNews(view: View, van: VanStatus): string {
  const isClose = van.kind === "coming" && van.seconds <= ALMOST_HERE;
  return JSON.stringify([orderLines(view), van.kind, isClose, view.streak, view.raises]);
}

/** How long into dusk the day's result stays up, in seconds. After that there are other things to think about. */
const RESULT_SECONDS = 12;

export function showsResult(phase: Phase, secondsLeft: number): boolean {
  return phase === "dusk" && secondsLeft > DUSK_SECONDS - RESULT_SECONDS;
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
