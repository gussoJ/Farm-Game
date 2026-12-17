import { DISH_IDS } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { CropId, DishId, Player, TechId } from "../../../shared/state";
import { CROPS, CROWS_FROM_DAY, DISH_FROM_DAY, DISHES } from "../../../shared/tuning";
import { countCrops, DISH_NAMES } from "../names";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { createOrderLines } from "./orderCard";
import { createShop, type Purchase, shirt } from "./shop";
import { createStreak } from "./streak";

interface Options {
  readonly onReady: (ready: boolean) => void;
  readonly onBuy: (crop: CropId, count: number) => void;
  readonly onBuyTech: (tech: TechId) => void;
}

/** The crop that takes longest, which decides when to plant for a dish. */
function slowestCrop(dish: DishId): readonly [crop: CropId, count: number] {
  const needs = Object.entries(DISHES[dish].needs) as [CropId, number][];
  return needs.reduce((slowest, need) => (CROPS[need[0]].days > CROPS[slowest[0]].days ? need : slowest));
}

/** Warns about the next new dish in time to grow what it takes. Null once that is planted, or nothing new is coming. */
export function dishSoon({ day, tiles, crops }: View): string | null {
  const unprepared = DISH_IDS.filter((dish) => DISH_FROM_DAY[dish] > day).find((dish) => {
    const [crop, count] = slowestCrop(dish);
    return crops[crop] + tiles.filter((tile) => tile.crop === crop).length < count;
  });
  if (!unprepared) return null;
  const [crop, count] = slowestCrop(unprepared);
  const lastDay = DISH_FROM_DAY[unprepared] - CROPS[crop].days;
  const when = day < lastDay ? `by day ${lastDay} to be ready` : day === lastDay ? "today to be ready" : "as soon as you can";
  return `${DISH_NAMES[unprepared]} joins the orders on day ${DISH_FROM_DAY[unprepared]}. Plant ${countCrops(crop, count)} ${when}.`;
}

/** Warns about crows the day before they first come and on the day itself, while there is still time to get a weapon ready. */
export function crowsSoon({ day }: Pick<View, "day">): string | null {
  if (day !== CROWS_FROM_DAY && day !== CROWS_FROM_DAY - 1) return null;
  const when = day === CROWS_FROM_DAY ? "Crows come from tonight on" : `From day ${CROWS_FROM_DAY} on, crows come at night too`;
  return `${when}. They fly over walls, and turrets cannot hit them.`;
}

/** A line of news that is only there while it has something to say. */
function createNotice(selector: string) {
  const sign = element(selector, HTMLElement);
  const words = element(`${selector} span`, HTMLElement);
  return (text: string | null): void => {
    setText(words, text ?? "");
    sign.hidden = text === null;
  };
}

function noteFor(self: Player, partner: Player | undefined): string {
  if (!partner) return "The day starts when you are both here.";
  if (self.ready) return `Waiting for ${partner.name}`;
  return partner.ready ? `${partner.name} is ready` : "The day starts when you are both ready.";
}

/** Both names, each with a tick once ready. */
function createWho() {
  const list = element("#who", HTMLElement);
  const draw = onChange<string>((json) => {
    const players = JSON.parse(json) as Pick<Player, "slot" | "name" | "ready">[];
    list.replaceChildren(
      ...players.map(({ slot, name, ready }) => {
        const item = document.createElement("li");
        const state = document.createElement("span");
        state.className = "state";
        state.textContent = ready ? "Ready" : "Not ready";
        item.classList.toggle("ready", ready);
        item.append(shirt(slot), name, state);
        return item;
      }),
    );
  });
  return (players: readonly Player[]): void => {
    list.hidden = players.length < 2;
    draw(JSON.stringify([...players].sort((a, b) => a.slot - b.slot).map(({ slot, name, ready }) => ({ slot, name, ready }))));
  };
}

function createYesterday() {
  const part = (id: string) => element(`#${id}`, HTMLElement);
  const yesterday = part("yesterday");
  const welcome = part("welcome");
  const verdict = part("verdict");
  const numbers = { earned: part("earned"), tips: part("tips"), harvested: part("harvested"), lost: part("lost"), burnt: part("dishes-burnt") };
  const drawStreak = createStreak(yesterday);
  return (view: View): void => {
    yesterday.hidden = view.day === 1;
    welcome.hidden = view.day !== 1;
    const { earned, tips, harvested, eaten, trampled, burnt, orderMet } = view.report;
    setText(verdict, orderMet ? "Full order" : "Order missed");
    verdict.classList.toggle("met", orderMet === true);
    setText(numbers.earned, String(earned));
    setText(numbers.tips, String(tips));
    setText(numbers.harvested, String(harvested));
    setText(numbers.lost, String(eaten + trampled));
    setText(numbers.burnt, String(burnt));
    drawStreak(view);
  };
}

/** Yesterday's result, today's order, the shop, and the Ready button. */
export function createMorning({ onReady, ...shopping }: Options) {
  const sign = element("#morning", HTMLElement);
  const title = element("#morning-title", HTMLElement);
  const drawDishSoon = createNotice("#dish-soon");
  const drawCrowsSoon = createNotice("#crows-soon");
  const note = element("#ready-note", HTMLElement);
  const ready = element("#ready", HTMLButtonElement);
  const drawYesterday = createYesterday();
  const drawOrder = createOrderLines(element("#today-lines", HTMLElement));
  const drawWho = createWho();
  const shop = createShop(shopping);
  let isReady = false;
  ready.addEventListener("click", () => {
    onReady(!isReady);
  });

  return {
    bought: (event: Purchase, players: View["players"]): void => {
      shop.bought(event, players);
    },
    update(view: View, self: Player, partner: Player | undefined): void {
      sign.hidden = view.phase !== "morning";
      if (sign.hidden) return;
      isReady = self.ready;
      setText(title, `Day ${view.day}`);
      drawYesterday(view);
      drawOrder(view);
      drawDishSoon(dishSoon(view));
      drawCrowsSoon(crowsSoon(view));
      shop.update(view);
      drawWho(view.players);
      setText(note, noteFor(self, partner));
      setText(ready, self.ready ? "Not ready yet" : "Ready");
      ready.disabled = !partner;
    },
  };
}
