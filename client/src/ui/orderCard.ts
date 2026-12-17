import { isOrderMet } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { DishId } from "../../../shared/state";
import { DISH_NAMES } from "../names";
import { copyOf, icon, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";
import { orderLines, orderNews, showsResult, tipFor, type VanStatus, vanStatus } from "./order";
import { clockText } from "./sky";
import { createStreak } from "./streak";

/** How long the whole card stays after something on it changed, in milliseconds. */
const READ_MS = 6000;

/** One ring for each dish ordered, ticked for each one handed over. */
function ticksFor(needed: number, done: number): readonly HTMLElement[] {
  return Array.from({ length: needed }, (_, index) => {
    const tick = copyOf("#tick");
    tick.classList.toggle("done", index < done);
    return tick;
  });
}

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
        const ticks = ticksFor(needed, done);
        ticks.forEach((tick, index) => tick.classList.toggle("fresh", !first && index < done && index >= (ticked[dish] ?? 0)));
        element(".ticks", HTMLElement, line).append(...ticks);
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
  return met ? `Tip of ${tipFor(view)} on its way` : `Full order by then: tip of ${tipFor(view)}`;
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

/** The same card in one row: what is missing, and when the van comes or what it still pays. Screen readers get the whole card. */
function createBrief() {
  const list = element("#brief-lines", HTMLElement);
  const when = element("#brief-when", HTMLElement);
  const draw = onChange<string>((json) => {
    const lines = JSON.parse(json) as ReturnType<typeof orderLines>;
    list.replaceChildren(
      ...lines.map(({ dish, needed, done, extra }) => {
        const line = document.createElement("li");
        line.append(icon(dish), ...ticksFor(needed, done), extra > 0 ? `+${extra}` : "");
        return line;
      }),
    );
  });
  return (view: View, van: VanStatus): void => {
    draw(JSON.stringify(orderLines(view)));
    if (van.kind !== "away") setText(when, van.kind === "here" ? `${van.percent}%` : clockText(van.seconds));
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
  const drawBrief = createBrief();
  const drawStreak = createStreak(element("#order-whole", HTMLElement));
  let readUntil = 0;
  const notice = onChange<string>(() => (readUntil = performance.now() + READ_MS));
  const drawSettledStreak = createStreak(settled);

  return (view: View, secondsLeft: number): void => {
    const van = vanStatus(view.phase, secondsLeft);
    card.hidden = van.kind === "away";
    settled.hidden = !showsResult(view.phase, secondsLeft);
    if (!settled.hidden) {
      const met = view.report.orderMet === true;
      settled.classList.toggle("met", met);
      setText(result, met ? "Full order" : "Order missed");
      drawSettledStreak(view);
    }
    if (card.hidden) return;
    drawLines(view);
    drawBrief(view, van);
    notice(orderNews(view, van));
    card.classList.toggle("brief", performance.now() > readUntil);
    drawVan(view, van);
    drawStreak(view);
    stamp.hidden = !isOrderMet(view);
  };
}
