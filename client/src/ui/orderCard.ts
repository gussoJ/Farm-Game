import { vanHasLeft } from "../../../shared/bell";
import { isOrderMet, vanArrives } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { DishId } from "../../../shared/state";
import { DISH_NAMES } from "../names";
import { copyOf, icon, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";
import { orderLines, showsResult, tipFor, type VanStatus, vanStatus } from "./order";
import { type CustomerOrder, customerOrder } from "./orderChoice";
import { clockText } from "./sky";
import { createStreak } from "./streak";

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

/** Whose order it is, and a customer's wish and gift: as icons in the one row, in words on the whole card. */
function createCustomer() {
  const face = element("#order-face", HTMLImageElement);
  const whose = element("#order-whose", HTMLElement);
  const lines = element("#order-customer", HTMLElement);
  const wishIcon = element("#brief-wish", HTMLImageElement);
  const [wish, gift] = [element(".wish", HTMLElement, lines), element(".gift", HTMLElement, lines)];
  const fill = (line: HTMLElement, picture: string, words: string) => {
    element("img", HTMLImageElement, line).src = picture;
    setText(element("span", HTMLElement, line), words);
  };
  return onChange<string>((json) => {
    const customer = JSON.parse(json) as CustomerOrder | null;
    face.hidden = lines.hidden = wishIcon.hidden = customer === null;
    setText(whose, customer?.title ?? "Today's order");
    if (!customer) return;
    face.src = customer.face;
    Object.assign(wishIcon, { src: customer.wishPicture, alt: customer.wish });
    wishIcon.classList.toggle("spoiled", customer.spoiled);
    wish.classList.toggle("spoiled", customer.spoiled);
    fill(wish, customer.wishPicture, customer.wish);
    fill(gift, customer.giftPicture, customer.gift);
    gift.hidden = customer.spoiled;
  });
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
  const drawCustomer = createCustomer();
  const drawStreak = createStreak(element("#order-whole", HTMLElement));
  const drawSettledStreak = createStreak(settled);
  // Resting the pointer on the icons, or giving them the focus, opens the card for as long as that lasts.
  let isPointedAt = false;
  card.tabIndex = 0;
  for (const type of ["pointerenter", "focusin"]) card.addEventListener(type, () => (isPointedAt = true));
  for (const type of ["pointerleave", "focusout"]) card.addEventListener(type, () => (isPointedAt = false));

  /** `isOpen` shows the whole card instead of its one line. */
  return (view: View, secondsLeft: number, isOpen: boolean): void => {
    const hasLeft = vanHasLeft(view);
    const van = vanStatus(view.phase, secondsLeft, hasLeft, vanArrives(view));
    card.hidden = van.kind === "away";
    settled.hidden = !showsResult(view.phase, secondsLeft, hasLeft);
    if (!settled.hidden) {
      const met = view.report.orderMet === true;
      settled.classList.toggle("met", met);
      setText(result, met ? "Full order" : "Order missed");
      drawSettledStreak(view);
    }
    if (card.hidden) return;
    drawLines(view);
    drawBrief(view, van);
    drawCustomer(JSON.stringify(customerOrder(view)));
    card.classList.toggle("brief", !isOpen && !isPointedAt);
    drawVan(view, van);
    drawStreak(view);
    stamp.hidden = !isOrderMet(view);
  };
}
