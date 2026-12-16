import type { View } from "../../../shared/snapshot";
import { RAISE_SHARE, STREAK_DAYS } from "../../../shared/tuning";
import { copyOf, onChange } from "./draw";
import { element, setText } from "./elements";
import { streakText } from "./order";

/** Rosettes for full orders in a row, and the raises they have earned. */
export function createStreak(parent: HTMLElement) {
  const row = copyOf("#streak-row");
  const rosettes = element(".rosettes", HTMLElement, row);
  const text = element(".streak-text", HTMLElement, row);
  const pay = element(".raise", HTMLElement, row);
  for (let index = 1; index < STREAK_DAYS; index += 1) rosettes.append(element("svg", SVGElement, rosettes).cloneNode(true));
  parent.append(row);

  const drawLit = onChange<number>((lit) => {
    [...rosettes.children].forEach((each, index) => each.classList.toggle("won", index < lit));
    rosettes.ariaLabel = `${lit} of ${STREAK_DAYS} full orders in a row`;
  });
  return ({ streak, raises, report }: View): void => {
    // Earning a raise starts the next row, but the three that earned it stay up until a new day.
    drawLit(report.raised ? STREAK_DAYS : streak);
    setText(text, report.raised ? `${STREAK_DAYS} full orders in a row. Pay raised!` : streakText({ streak, raises }));
    setText(pay, `Pay +${Math.round(raises * RAISE_SHARE * 100)}%`);
    pay.hidden = raises === 0;
  };
}
