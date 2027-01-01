import { type Best, type BestName, fallen } from "../../../shared/book";
import { DISH_IDS } from "../../../shared/economy";
import { costOf } from "../../../shared/skills";
import type { View } from "../../../shared/snapshot";
import { respecPrice } from "../../../shared/spending";
import type { CropId, DishId, GameEvent, Player, Slot } from "../../../shared/state";
import { CROPS, CROWS_FROM_DAY, DISH_FROM_DAY, DISHES } from "../../../shared/tuning";
import { countCrops, CROP_NAMES, DISH_NAMES, WEAPON_NAMES } from "../names";
import { growsOnLandOwned } from "../recipe";
import { onChange, shirt } from "./draw";
import { element, setText } from "./elements";
import { createFoundLine, type Found } from "./found";
import { createMorningTip } from "./morningTip";
import { createOrderChoice } from "./orderChoice";
import { reachLine } from "./reach";
import { createShop, newInShop, newPicture, type Purchase } from "./shop";
import { createStars } from "./stars";
import { createStreak } from "./streak";

type Options = Parameters<typeof createShop>[0] & {
  readonly onReady: (ready: boolean) => void;
  /** Takes the customer's order, or goes back to the regular one. */
  readonly onChooseOrder: (special: boolean) => void;
};

/** The crop that takes longest, which decides when to plant for a dish. */
function slowestCrop(dish: DishId): readonly [crop: CropId, count: number] {
  const needs = Object.entries(DISHES[dish].needs) as [CropId, number][];
  return needs.reduce((slowest, need) => (CROPS[need[0]].days > CROPS[slowest[0]].days ? need : slowest));
}

/** Warns about the next new dish in time to grow what it takes. Null once that is planted, or nothing new is coming. */
export function dishSoon({ day, tiles, crops, land }: View): string | null {
  const unprepared = DISH_IDS.filter((dish) => DISH_FROM_DAY[dish] > day && growsOnLandOwned(dish, land)).find((dish) => {
    const [crop, count] = slowestCrop(dish);
    return crops[crop] + tiles.filter((tile) => tile.crop === crop).length < count;
  });
  if (!unprepared) return null;
  const [crop, count] = slowestCrop(unprepared);
  const lastDay = DISH_FROM_DAY[unprepared] - CROPS[crop].days;
  const when = day < lastDay ? `by day ${lastDay}` : day === lastDay ? "today" : "now";
  return `${DISH_NAMES[unprepared]} from day ${DISH_FROM_DAY[unprepared]}. Plant ${countCrops(crop, count)} ${when}.`;
}

/** Warns about crows the day before they first come and on the day itself, while there is still time to get a weapon ready. */
export function crowsSoon({ day }: Pick<View, "day">): string | null {
  if (day !== CROWS_FROM_DAY && day !== CROWS_FROM_DAY - 1) return null;
  return `Crows from ${day === CROWS_FROM_DAY ? "tonight" : `day ${CROWS_FROM_DAY}`}. They fly over walls.`;
}

/** How the fields are, in one line: only tired soil is worth saying. */
export function fieldsNow({ tiles }: Pick<View, "tiles">): string | null {
  const tired = tiles.filter((tile) => tile.soil === 0).length;
  if (tired === 0) return null;
  return tired === 1 ? "1 tile is tired" : `${tired} tiles are tired`;
}

/**
 * One line for a skill tree that changed between two messages, the player's own too: a purse that only drops asks where it went. Read off the trees, because a client one release older trips over an
 * event it does not know. Both views are the player's own.
 */
export function skillsChanged(before: View, after: View, self: Slot): string | null {
  // Players change their trees only in the morning, so at any other time it was dawn that emptied one.
  if (before.phase !== "morning") {
    const isEmptied = costOf(before.skills[0]) > 0 && costOf(after.skills[0]) === 0;
    return isEmptied ? "Skills changed in an update. All your points are free to spend again." : null;
  }
  const own = respecPrice(before.skills[0], after.skills[0], before.day);
  if (own > 0) return `You rebuilt your skills: ${own}.`;
  const paid = respecPrice(before.skills[1], after.skills[1], before.day);
  const name = after.players.find(({ slot }) => slot !== self)?.name ?? "Your partner";
  return paid > 0 ? `${name} rebuilt their skills: ${paid}.` : null;
}

/** "pumpkin.golden" as a player says it: a golden pumpkin. A plain one has no quality to name. */
function cropSaid(what = ""): string {
  const [crop = "", quality = "normal"] = what.split(".");
  const names: Readonly<Record<string, { readonly one: string }>> = CROP_NAMES;
  return `a ${quality === "normal" ? "" : `${quality} `}${names[crop]?.one ?? "crop"}`;
}

const dishSaid = (what = ""): string => (DISH_NAMES as Readonly<Record<string, string>>)[what] ?? "dish";

/** What each best says the morning after it fell. */
const BEST_LINES: Readonly<Record<BestName, (best: Best) => string>> = {
  van: ({ value }) => `the van paid ${value}`,
  orderStreak: ({ value }) => `${value} full orders in a row`,
  pests: ({ value }) => `${value} pests in one night`,
  cleanRun: ({ value }) => `${value} nights in a row with the Field star`,
  threeStarRun: ({ value }) => `${value} three-star nights in a row`,
  dish: ({ value, what }) => `a ${dishSaid(what)} sold for ${Math.round(value)}`,
  crop: ({ what }) => `${cropSaid(what)} picked`,
};

/** One line for a best that fell yesterday. If more than one did, the first in the book's order; the rest are in the book. */
export function bestFell({ book, day }: Pick<View, "book" | "day">): string | null {
  const [name] = fallen(book, day);
  const best = name && book.bests[name];
  return name && best ? `New best: ${BEST_LINES[name](best)}.` : null;
}

/** The weapon that lay in the field until dawn, and who has it now. What a crate held has the line of ./found.ts. */
export function leftOver(found: readonly Found[], players: View["players"], self: Slot): string | null {
  const said = found.flatMap((event) => {
    const { slot, drop, left } = event;
    if (!left || drop === "ribbonCrate") return [];
    const who = slot === self ? "You" : (players.find((each) => each.slot === slot)?.name ?? "Your partner");
    const mine = event.level > 1 ? `yours is level ${event.level} now` : "press 3 to hold it";
    return `A ${WEAPON_NAMES[drop]} was left in the field. ${who} got it${slot === self ? `: ${mine}` : ""}.`;
  });
  return said.length > 0 ? said.join(" ") : null;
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
  if (!partner) return "Starts when you are both here.";
  if (self.ready) return `Waiting for ${partner.name}`;
  return partner.ready ? `${partner.name} is ready` : "Starts when you are both ready.";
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
  const numbers = { earned: part("earned"), tips: part("tips"), lost: part("lost"), burnt: part("dishes-burnt") };
  const drawStreak = createStreak(yesterday);
  return (view: View): void => {
    yesterday.hidden = view.day === 1;
    welcome.hidden = view.day !== 1;
    const { earned, tips, eaten, trampled, burnt, orderMet } = view.report;
    setText(verdict, orderMet ? "Full order" : "Order missed");
    verdict.classList.toggle("met", orderMet === true);
    setText(numbers.earned, String(earned));
    setText(numbers.tips, String(tips));
    setText(numbers.lost, String(eaten + trampled));
    setText(numbers.burnt, String(burnt));
    drawStreak(view);
  };
}

/** Yesterday's result, today's order, the shop, and the Ready button. */
export function createMorning({ onReady, onChooseOrder, ...shopping }: Options) {
  const sign = element("#morning", HTMLElement);
  const title = element("#morning-title", HTMLElement);
  const drawDishSoon = createNotice("#dish-soon");
  const drawCrowsSoon = createNotice("#crows-soon");
  const drawFields = createNotice("#fields-now");
  const drawReach = createNotice("#reach");
  const drawNew = createNotice("#shop-new");
  const newKind = element("#shop-new img", HTMLImageElement);
  const drawSkills = createNotice("#skills-changed");
  const drawBest = createNotice("#best-fell");
  const drawLeft = createNotice("#left-over");
  const drawFound = createFoundLine();
  const note = element("#ready-note", HTMLElement);
  const ready = element("#ready", HTMLButtonElement);
  const drawYesterday = createYesterday();
  const drawStars = createStars();
  const tip = createMorningTip();
  const drawOrder = createOrderChoice(onChooseOrder);
  const drawWho = createWho();
  const shop = createShop(shopping);
  let isReady = false;
  /** The last line about a changed tree, which stays up for its morning. */
  let skills: { readonly line: string; readonly day: number } | null = null;
  /** What somebody found in the night or got at dawn, until the day begins. */
  let found: readonly Found[] = [];
  ready.addEventListener("click", () => {
    onReady(!isReady);
  });

  return {
    /** The same shop is lent to the crate by day. */
    shop,
    bought: (event: Purchase, players: View["players"]): void => {
      shop.bought(event, players);
    },
    /** Notes what tomorrow's tip may be about. */
    react: (event: GameEvent, self: Slot): void => {
      tip.react(event, self);
      if (event.type === "rareFound") found = [...found, event];
    },
    /** Call with the farm before and after each message. */
    compare: (before: View, after: View, self: Slot): void => {
      const line = skillsChanged(before, after, self);
      if (line) skills = { line, day: after.day };
    },
    update(view: View, self: Player, partner: Player | undefined): void {
      sign.hidden = view.phase !== "morning";
      if (view.phase === "day") found = [];
      if (sign.hidden) return;
      drawLeft(leftOver(found, view.players, self.slot));
      drawFound(found, view, self);
      isReady = self.ready;
      setText(title, `Day ${view.day}`);
      drawStars(view);
      tip.update(view);
      drawYesterday(view);
      drawBest(bestFell(view));
      drawOrder(view);
      drawDishSoon(dishSoon(view));
      drawCrowsSoon(crowsSoon(view));
      drawFields(fieldsNow(view));
      drawReach(reachLine(view));
      const picture = newPicture(view);
      if (picture && !newKind.src.endsWith(picture)) newKind.src = picture;
      drawNew(newInShop(view));
      drawSkills(skills?.day === view.day ? skills.line : null);
      shop.update(view);
      drawWho(view.players);
      setText(note, noteFor(self, partner));
      setText(ready, self.ready ? "Not ready yet" : "Ready");
      ready.disabled = !partner;
    },
  };
}
