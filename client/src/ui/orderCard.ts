import { isOrderMet } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { DishId } from "../../../shared/state";
import { DISH_NAMES } from "../names";
import { copyOf, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";
import { orderLines, tipFor, type VanStatus, vanStatus } from "./order";
import { clockText } from "./sky";
import { createStreak } from "./streak";

/** Fills `list` with a tile per dish. Ticks that were not there before pop in. */
export function createOrderLines(list: HTMLElement) {
  let ticked: Partial<Record<DishId, number>> = {};
  const draw = onChange<string>((json, first) => {
    const lines = JSON.parse(json) as ReturnType<typeof orderLines>;
    list.replaceChildren(
      ...lines.map(({ dish, needed, done, extra }) => {
        const line = copyOf("#order-line");
        Object.assign(element("img", HTMLImageElement, line), { src: iconOf(dish) });
        setText(element(".dish-name", HTMLElement, line), DISH_NAMES[dish]);
        const ticks = element(".ticks", HTMLElement, line);
        for (let index = 0; index < needed; index += 1) {
          const tick = copyOf("#tick");
          tick.classList.toggle("done", index < done);
          tick.classList.toggle("fresh", !first && index < done && index >= (ticked[dish] ?? 0));
          ticks.append(tick);
        }
        setText(element(".extra", HTMLElement, line), extra > 0 ? `+${extra}` : "");
        setText(element(".unseen", HTMLElement, line), `${done} of ${needed} handed over${extra > 0 ? `, ${extra} extra` : ""}`);
        line.classList.toggle("complete", done === needed);
        return line;
      }),
    );
    ticked = Object.fromEntries(lines.map(({ dish, done }) => [dish, done]));
  });
  return (view: Pick<View, "order" | "crate">): void => {
    draw(JSON.stringify(orderLines(view)));
  };
}

function vanNote(view: View, van: VanStatus): string {
  const met = isOrderMet(view);
  if (van.kind === "here") return met ? "for anything extra" : "of the full price";
  return met ? `Tip of ${tipFor(view)} on its way` : `Tip of ${tipFor(view)} if all of it is here by then`;
}

function createVan(card: HTMLElement) {
  const part = (id: string) => element(`#${id}`, HTMLElement);
  const parts = { ride: part("van-ride"), percent: part("van-percent"), note: part("van-note"), tip: part("van-tip"), label: part("van-label"), time: part("van-time"), gauge: part("van-gauge") };
  const drawKind = onChange<string>((kind) => (card.dataset["van"] = kind));
  const drawRide = onChange<string>((share) => (parts.ride.style.transform = `translateX(${share}%)`));
  const drawGauge = onChange<number>((percent) => (parts.gauge.style.transform = `scaleX(${percent / 100})`));
  return (view: View, van: VanStatus): void => {
    if (van.kind === "away") return;
    drawKind(van.kind);
    setText(parts.time, clockText(van.seconds));
    if (van.kind === "here") {
      drawRide("100");
      setText(parts.label, "Leaves in");
      setText(parts.percent, `${van.percent}%`);
      setText(parts.note, vanNote(view, van));
      drawGauge(van.percent);
      return;
    }
    setText(parts.label, "Van comes in");
    setText(parts.tip, vanNote(view, van));
    drawRide((van.progress * 100).toFixed(1));
  };
}

/** The one cream sign: what the van wants, how long is left, and what it pays. Once the day is over, a small note takes its place. */
export function createOrderCard() {
  const card = element("#order", HTMLElement);
  const stamp = element("#order-stamp", HTMLElement);
  const settled = element("#settled", HTMLElement);
  const result = element("#settled-result", HTMLElement);
  const drawLines = createOrderLines(element("#order-lines", HTMLElement));
  const drawVan = createVan(card);
  const drawStreak = createStreak(card);
  const drawSettledStreak = createStreak(settled);

  return (view: View, secondsLeft: number): void => {
    const van = vanStatus(view.phase, secondsLeft);
    card.hidden = van.kind === "away";
    settled.hidden = view.phase !== "dusk" && view.phase !== "night";
    if (!settled.hidden) {
      const met = view.report.orderMet === true;
      settled.classList.toggle("met", met);
      setText(result, met ? "Full order" : "Order missed");
      drawSettledStreak(view);
    }
    if (card.hidden) return;
    drawLines(view);
    drawVan(view, van);
    drawStreak(view);
    stamp.hidden = !isOrderMet(view);
  };
}
