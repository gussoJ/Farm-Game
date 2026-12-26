import { vanHasLeft } from "../../../shared/bell";
import { isOrderMet, isShopOpen, vanArrives } from "../../../shared/economy";
import type { NightView, View } from "../../../shared/snapshot";
import { type CropId, type DefenseId, distance, type Phase, type Player, type Point } from "../../../shared/state";
import { COMPOST, CROPS, DEFENSES, KITCHEN_REACH, LIKES, NOTICE_BOARD, TECH } from "../../../shared/tuning";
import { isTyping } from "../input";
import { CROP_NAMES, TECH_NAMES } from "../names";
import { plural } from "./tileLine";
import { SOLD_CROPS } from "../recipe";
import { icon, onChange } from "./draw";
import { element, setText } from "./elements";
import { isInAFight } from "./lessons";
import { waveLine } from "./night";
import { type Notice, noticeWhen } from "./notices";
import { tipFor, vanStatus } from "./order";
import { createOrderLines } from "./orderCard";
import { customerOrder } from "./orderChoice";
import { upgradeFor } from "./shop";
import { clockText } from "./sky";

/** The signpost west of the counter (see scene/dressing.ts). Over twice KITCHEN_REACH from the cutting board, so one E never both chops and reads. */
export const BOARD_AT: Point = NOTICE_BOARD;

/** Mornings have their own sign, and full hands belong to the kitchen. */
export function canReadBoard(view: View, self: Player): boolean {
  return view.phase !== "morning" && self.hp > 0 && !self.carrying && distance(self, BOARD_AT) <= KITCHEN_REACH;
}

/** Reading stops as soon as the reader is hit or an enemy comes close. `hpBefore` is the reader's health a frame ago. */
export function staysOpen(view: View, self: Player, hpBefore: number): boolean {
  return canReadBoard(view, self) && self.hp >= hpBefore && !isInAFight(view, self);
}

export function shopWords(phase: Phase): string {
  return isShopOpen(phase) ? "Open now, at the crate by the gate. Closed at night" : "Closed for the night. It opens again in the morning";
}

/** Tonight, in the words of the line under the clock at dusk. */
export function forecastWords(tonight: NightView | null): { readonly text: string; readonly from: string } {
  const line = waveLine("dusk", tonight);
  return line ? { text: line.text, from: line.from ?? "" } : { text: "The forecast is pinned up at dusk", from: "" };
}

/** When the van comes or goes, and what it pays meanwhile. */
export function vanWords(view: View, secondsLeft: number): string {
  const van = vanStatus(view.phase, secondsLeft, vanHasLeft(view), vanArrives(view));
  const tip = isOrderMet(view) ? `A tip of ${tipFor(view)} is on its way` : `A full order by then earns a tip of ${tipFor(view)}`;
  if (van.kind === "coming") return `The van comes in ${clockText(van.seconds)} and pays in full for every dish in the crate. ${tip}`;
  if (van.kind === "here") return `Every dish handed over now earns ${van.percent}% of its price, until the van leaves in ${clockText(van.seconds)}`;
  return "The van has gone. A new order comes in the morning";
}

const capital = (words: string): string => `${words[0]?.toUpperCase() ?? ""}${words.slice(1)}`;

/** The field's notes, kept here rather than on the screen: compost ready, branches in hand, and which plants like which. */
export function fieldWords({ compost, branches }: Pick<View, "compost" | "branches">): readonly string[] {
  const heap = `The heap turns ${COMPOST.byproducts} tops, vines or seeds of one kind into`;
  const likes = (Object.entries(LIKES) as [CropId, CropId | DefenseId][]).map(([crop, liked]) => `${plural(crop)} like ${plural(liked)}`);
  return [
    compost === 0 ? `No compost yet. ${heap} a basket` : `${compost} ${compost === 1 ? "basket" : "baskets"} of compost ready. ${heap} one`,
    ...(branches > 0 ? [`${branches} ${branches === 1 ? "branch" : "branches"} to mend a wall with`] : []),
    capital(likes.join(", ")),
  ];
}

/** Every seed the shop sells, the plants that guard the field after the crops. */
export const SEED_SHELVES: readonly { readonly name: string; readonly label: string; readonly price: number }[] = [
  // Mushrooms have no price: they grow by themselves in the woodland.
  ...SOLD_CROPS.map((crop) => ({ name: `seeds-${crop}`, label: `${CROP_NAMES[crop].one} seeds`, price: CROPS[crop].seedPrice })),
  ...(Object.keys(DEFENSES) as DefenseId[]).map((guard) => ({ name: `seeds-${guard}`, label: `${guard} seeds`, price: DEFENSES[guard].seedPrice })),
];

function shelf(name: string, label: string, price: number): HTMLElement {
  const line = document.createElement("li");
  const cost = document.createElement("strong");
  setText(cost, String(price));
  line.append(icon(name), label, cost);
  return line;
}

/** What the shop sells right now. Upgrades the farm has in full are left out. */
function createShelves(list: HTMLElement) {
  const draw = onChange<string>((json) => {
    const sold = JSON.parse(json) as readonly (keyof typeof TECH)[];
    list.replaceChildren(
      ...SEED_SHELVES.map(({ name, label, price }) => shelf(name, label, price)),
      ...sold.map((tech) => shelf(tech, TECH_NAMES[tech], TECH[tech].price)),
    );
  });
  const techs = Object.keys(TECH) as (keyof typeof TECH)[];
  return (view: View): void => {
    draw(JSON.stringify(techs.filter((tech) => !upgradeFor(view, tech).isFull)));
  };
}

function createNoticeList(list: HTMLElement) {
  return onChange<string>((json) => {
    const notices = JSON.parse(json) as readonly Notice[];
    list.replaceChildren(
      ...notices.map((notice) => {
        const line = document.createElement("li");
        const [title, detail, when] = [document.createElement("strong"), document.createElement("span"), document.createElement("small")];
        setText(title, notice.title);
        setText(detail, notice.detail);
        setText(when, noticeWhen(notice));
        line.append(title, when, detail);
        return line;
      }),
    );
  });
}

function createPanel() {
  const part = (id: string) => element(`#board-${id}`, HTMLElement);
  const drawLines = createOrderLines(part("lines"));
  const drawShelves = createShelves(part("shop"));
  const drawNotices = createNoticeList(part("notices"));
  const drawFields = onChange<string>((json) => {
    const lines = (JSON.parse(json) as readonly string[]).map((words) => Object.assign(document.createElement("li"), { textContent: words }));
    part("fields").replaceChildren(...lines);
  });
  return (view: View, secondsLeft: number, notices: readonly Notice[]): void => {
    const forecast = forecastWords(view.night);
    part("lines").hidden = view.phase !== "day";
    const customer = view.phase === "day" ? customerOrder(view) : null;
    part("whose").hidden = customer === null;
    setText(part("whose"), customer ? `${customer.title}. ${customer.wish}.${customer.spoiled ? "" : ` ${customer.gift}.`}` : "");
    if (view.phase === "day") drawLines(view);
    setText(part("van"), vanWords(view, secondsLeft));
    setText(part("night"), forecast.text);
    setText(part("from"), forecast.from);
    setText(part("open"), shopWords(view.phase));
    drawFields(JSON.stringify(fieldWords(view)));
    drawShelves(view);
    drawNotices(JSON.stringify(notices));
    part("none").hidden = notices.length > 0;
  };
}

/**
 * One calm panel at the notice board by the kitchen: the order, tonight, the shop and the news that went by.
 * E opens and closes it; Esc, the close button, walking away or a fight close it. The farm goes on around it.
 */
export function createBoard(signal: AbortSignal) {
  const board = element("#board", HTMLElement);
  const drawPanel = createPanel();
  let canRead = false;
  let isOpen = false;
  let hpBefore = 0;
  window.addEventListener("keydown", (event) => {
    if (event.repeat || isTyping(event) || document.querySelector("dialog[open]")) return;
    if (event.code === "KeyE" && (canRead || isOpen)) isOpen = !isOpen;
    if (event.code !== "Escape" || !isOpen) return;
    // Esc closes the board first, and only a second one opens the settings.
    event.stopImmediatePropagation();
    event.preventDefault();
    isOpen = false;
  }, { signal, capture: true });
  element("#board-close", HTMLButtonElement).addEventListener("click", () => {
    isOpen = false;
  }, { signal });

  return (view: View, self: Player, secondsLeft: number, notices: readonly Notice[]): void => {
    canRead = canReadBoard(view, self);
    if (!staysOpen(view, self, hpBefore)) isOpen = false;
    hpBefore = self.hp;
    if (board.hidden === isOpen) board.hidden = !isOpen;
    if (isOpen) drawPanel(view, secondsLeft, notices);
  };
}
