import { DISH_IDS } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import type { CropId, DishId, Player, Report } from "../../../shared/state";
import { CROPS, DISH_FROM_DAY, DISHES } from "../../../shared/tuning";
import { countCrops, DISH_NAMES } from "../names";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { createOrderLines } from "./orderCard";
import { createShop, type Purchase, shirt } from "./shop";
import { createStreak } from "./streak";

interface Options {
  readonly onReady: (ready: boolean) => void;
  readonly onBuy: (crop: CropId, count: number) => void;
}

const countOf = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What the farm itself did yesterday. Money and the order have their own place. */
export function reportRows({ harvested, eaten, trampled, burnt }: Report): readonly string[] {
  const lost = eaten + trampled;
  return [
    harvested === 0 ? "Nothing harvested" : `${countOf(harvested, "crop", "crops")} harvested`,
    lost === 0 ? "No crops lost" : `${countOf(lost, "crop", "crops")} lost in the night`,
    ...(burnt === 0 ? [] : [`${countOf(burnt, "dish", "dishes")} burnt`]),
  ];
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
    draw(JSON.stringify([...players].sort((a, b) => a.slot - b.slot).map(({ slot, name, ready }) => ({ slot, name, ready }))));
  };
}

function createYesterday() {
  const part = (id: string) => element(`#${id}`, HTMLElement);
  const parts = { yesterday: part("yesterday"), welcome: part("welcome"), earned: part("earned"), tips: part("tips"), verdict: part("verdict"), report: part("report") };
  const drawStreak = createStreak(parts.yesterday);
  const drawRows = onChange<string>((rows) => {
    parts.report.replaceChildren(...rows.split("\n").map((row) => Object.assign(document.createElement("li"), { textContent: row })));
  });
  return (view: View): void => {
    parts.yesterday.hidden = view.day === 1;
    parts.welcome.hidden = view.day !== 1;
    const { earned, tips, orderMet } = view.report;
    setText(parts.earned, String(earned));
    setText(parts.tips, String(tips));
    setText(parts.verdict, orderMet ? "Full order" : "Order missed");
    parts.verdict.classList.toggle("met", orderMet === true);
    drawRows(reportRows(view.report).join("\n"));
    drawStreak(view);
  };
}

/** Yesterday's result, today's order, the seed shop, and the Ready button. */
export function createMorning({ onReady, onBuy }: Options) {
  const sign = element("#morning", HTMLElement);
  const title = element("#morning-title", HTMLElement);
  const soon = element("#soon", HTMLElement);
  const note = element("#ready-note", HTMLElement);
  const ready = element("#ready", HTMLButtonElement);
  const drawYesterday = createYesterday();
  const drawOrder = createOrderLines(element("#today-lines", HTMLElement));
  const drawWho = createWho();
  const shop = createShop(onBuy);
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
      const coming = dishSoon(view);
      setText(soon, coming ?? "");
      soon.hidden = coming === null;
      shop.update(view);
      drawWho(view.players);
      setText(note, noteFor(self, partner));
      setText(ready, self.ready ? "Not ready yet" : "Ready");
      ready.disabled = !partner;
    },
  };
}
