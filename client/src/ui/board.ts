import { vanHasLeft } from "../../../shared/bell";
import { fallen } from "../../../shared/book";
import { isOrderMet, isShopOpen, vanArrives } from "../../../shared/economy";
import type { View } from "../../../shared/snapshot";
import { type CropId, type DefenseId, distance, type Phase, type Player, type Point, type TechId } from "../../../shared/state";
import { COMPOST, CROPS, DEFENSES, KITCHEN_REACH, LIKES, NOTICE_BOARD, TECH } from "../../../shared/tuning";
import { isTyping } from "../input";
import { createBook } from "./book";
import { type BookTab, PAGE_FIRSTS } from "./bookPages";
import { coins, CROP_NAMES, MATERIAL_NAMES, TECH_NAMES } from "../names";
import { plural } from "./tileLine";
import { SOLD_CROPS } from "../recipe";
import { icon, onChange } from "./draw";
import { element, setText } from "./elements";
import { isInAFight } from "./lessons";
import { createMirror, type MirrorSide } from "./mirror";
import { waveLine } from "./night";
import { type Notice, noticeWhen } from "./notices";
import { tipFor, vanStatus } from "./order";
import { createOrderLines } from "./orderCard";
import { customerOrder } from "./orderChoice";
import { PICTURES, type Upgrade, upgradeFor } from "./shop";
import { clockText } from "./sky";
import { createTabs } from "./tabs";
import { tipsPage } from "./tipsPage";

/** The board west of the counter (see SOLIDS in scene/layout.ts). Over twice KITCHEN_REACH from the cutting board, so one E never both chops and reads. */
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

/** Tonight, in the words of the line under the clock at dusk. By day the farm still holds last night's plan. */
export function forecastWords({ phase, night }: Pick<View, "phase" | "night">): { readonly text: string; readonly from: string } {
  const line = phase === "day" ? null : waveLine("dusk", night);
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

/** What the shop sells right now, each at what the next one costs. The can and the stove the farm has are left out, and kinds not sold yet. */
export function pricesToday(view: View): readonly ({ readonly tech: TechId } & Pick<Upgrade, "price" | "also">)[] {
  const rows = (Object.keys(TECH) as TechId[]).map((tech) => ({ tech, ...upgradeFor(view, tech) }));
  return rows.filter(({ isFull, isSold }) => !isFull && isSold).map(({ tech, price, also }) => ({ tech, price, also }));
}

function shelf(name: string, label: string, price: number, also: Upgrade["also"] = null): HTMLElement {
  const line = document.createElement("li");
  const cost = document.createElement("strong");
  setText(cost, coins(price));
  if (also) cost.append(" + ", String(also.count), " ", MATERIAL_NAMES[also.material]);
  line.append(icon(name), label, cost);
  return line;
}

function createShelves(list: HTMLElement) {
  const draw = onChange<string>((json) => {
    const sold = JSON.parse(json) as ReturnType<typeof pricesToday>;
    list.replaceChildren(
      ...SEED_SHELVES.map(({ name, label, price }) => shelf(name, label, price)),
      ...sold.map(({ tech, price, also }) => shelf(PICTURES[tech], TECH_NAMES[tech], price, also)),
    );
  });
  return (view: View): void => {
    draw(JSON.stringify(pricesToday(view)));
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
    const forecast = forecastWords(view);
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

/** Where the panel was opened: at the board's post, or from the morning sign, where it holds only the book and the mirror. */
export type Reading = "post" | "morning" | null;

/** The book opened in the morning stays until the day begins. At the post it closes as the board always did. */
export function stillReading(reading: Reading, view: View, self: Player, hpBefore: number): Reading {
  if (reading === "morning") return view.phase === "morning" ? reading : null;
  return reading === "post" && staysOpen(view, self, hpBefore) ? reading : null;
}

/** The book's tab that holds yesterday's news: the bests' own for a best that fell, else the one with the newest page a first brought. Null: no news. */
export function bookNewsTab({ book, day }: Pick<View, "book" | "day">): BookTab | null {
  if (fallen(book, day).length > 0) return "farm";
  // A first is written after the ones before it, so yesterday's last is the newest.
  const tabs = Object.entries(book.firsts).flatMap(([first, on]) => (on === day - 1 ? [PAGE_FIRSTS.get(first)] : []));
  return tabs.findLast((tab) => tab !== undefined) ?? null;
}

/** Whether the book holds something from yesterday: a best that fell, or a first that brought a page. */
export const bookHasNews = (view: Pick<View, "book" | "day">): boolean => bookNewsTab(view) !== null;

/** The Book button's name: its dot is only seen, so the name says the same. */
export const bookButtonName = (hasNews: boolean): string => `Open the farm's book${hasNews ? ", news inside" : ""}`;

/** Which of `count` things Tab goes to next. A focus outside them (-1) comes in at the nearer end. */
export function nextFocus(count: number, current: number, backwards: boolean): number {
  if (current < 0) return backwards ? count - 1 : 0;
  return (current + (backwards ? count - 1 : 1)) % count;
}

/** Keeps the keyboard inside the open panel, and gives the focus back to where it was. */
export function createFocus(board: HTMLElement) {
  let cameFrom: Element | null = null;
  const stops = (): HTMLElement[] => [...board.querySelectorAll<HTMLElement>("button, [tabindex]")].filter((each) => each.tabIndex === 0 && each.offsetParent !== null);
  return {
    take(): void {
      cameFrom = document.activeElement;
      // The chosen tab of the innermost row showing: the book's own in the morning, the board's pages at the post.
      stops().findLast((each) => each.ariaSelected === "true")?.focus({ preventScroll: true });
    },
    giveBack(): void {
      if (cameFrom instanceof HTMLElement && cameFrom !== document.body && cameFrom.isConnected) cameFrom.focus({ preventScroll: true });
      else if (document.activeElement instanceof HTMLElement && board.contains(document.activeElement)) document.activeElement.blur();
      cameFrom = null;
    },
    step(backwards: boolean): void {
      const all = stops();
      all[nextFocus(all.length, all.indexOf(document.activeElement as HTMLElement), backwards)]?.focus();
    },
  };
}

/** The morning sign's ways in: its Book button, the line for a fallen best, and the finder's line, to the mirror. Gives back the switch of the button's dot. */
function createWaysIn(signal: AbortSignal, onBook: () => void, onBests: () => void, onFound: () => void) {
  const openBook = element("#open-book", HTMLButtonElement);
  openBook.addEventListener("click", onBook, { signal });
  element("#best-fell", HTMLButtonElement).addEventListener("click", onBests, { signal });
  element("#rare-found", HTMLButtonElement).addEventListener("click", onFound, { signal });
  return onChange<boolean>((hasNews) => {
    openBook.classList.toggle("has-news", hasNews);
    openBook.ariaLabel = bookButtonName(hasNews);
  });
}

/**
 * One calm panel at the notice board by the kitchen: the order, tonight, the shop and the news that went by, and the farm's book
 * and the mirror on its post as two more pages, which the morning sign opens too. E opens and closes it; Esc, the close button, walking away or a fight close it.
 * The farm goes on around it.
 */
export function createBoard(signal: AbortSignal, atMirror: MirrorSide) {
  const board = element("#board", HTMLElement);
  const morning = element("#morning", HTMLElement);
  const postOnly = [element("#today-tab", HTMLElement), element("#tips-tab", HTMLElement)];
  const title = element("#board-title", HTMLElement);
  const drawPanel = createPanel();
  const drawBook = createBook();
  const mirror = createMirror(atMirror);
  const focus = createFocus(board);
  let page = "";
  createTabs("#board-pages", (id) => {
    page = id;
    // Built when the page is turned to, so a tip read this morning is on it.
    if (id === "tips-tab") element("#board-tips", HTMLElement).replaceChildren(tipsPage());
  });
  let canRead = false;
  let reading: Reading = null;
  let hpBefore = 0;
  /** The page the morning opens: the book, or for a find the mirror. */
  let opensOn: "book" | "mirror" = "book";
  // The day the book was last opened from the morning sign: its dot is gone for that morning.
  let readOn = 0;
  window.addEventListener("keydown", (event) => {
    if (document.querySelector("dialog[open]")) return;
    if (event.code === "Tab" && reading) {
      // Tab stays among the panel's own buttons, and the HUD must not take it to fold the order.
      event.stopImmediatePropagation();
      event.preventDefault();
      focus.step(event.shiftKey);
      return;
    }
    if (event.repeat || isTyping(event)) return;
    if (event.code === "KeyE" && (canRead || reading)) reading = reading ? null : "post";
    if (event.code !== "Escape" || !reading) return;
    // Esc closes the board first, and only a second one opens the settings.
    event.stopImmediatePropagation();
    event.preventDefault();
    reading = null;
  }, { signal, capture: true });
  element("#board-close", HTMLButtonElement).addEventListener("click", () => {
    reading = null;
  }, { signal });
  // The tab yesterday's news stands on, while the Book button's dot is lit.
  let newsTab: BookTab | null = null;
  // The morning sign's own button shows the book alone, in front of that sign, on its news if it has any; the line for a fallen best opens it where the bests are.
  const markNews = createWaysIn(signal, () => {
    if (!reading && newsTab) element(`#book-${newsTab}-tab`, HTMLButtonElement).click();
    opensOn = "book";
    reading = reading ? null : "morning";
  }, () => {
    element("#book-farm-tab", HTMLButtonElement).click();
    opensOn = "book";
    reading = "morning";
  }, () => {
    opensOn = "mirror";
    reading = "morning";
  });

  /** Shows the panel as it was opened: at the post on today's page, in the morning as the book with the mirror behind it. */
  const open = (): void => {
    const isMorning = reading === "morning";
    for (const tab of postOnly) tab.hidden = isMorning;
    board.dataset["over"] = isMorning ? "morning" : "farm";
    setText(title, isMorning ? "The farm's book" : "Notice board");
    element(isMorning ? `#${opensOn}-tab` : "#today-tab", HTMLButtonElement).click();
    board.hidden = false;
    focus.take();
    // The dimmed sign behind the book takes no click and no focus. After the focus is taken, which remembers the sign's button.
    morning.inert = isMorning;
  };

  const update = (view: View, self: Player, secondsLeft: number, notices: readonly Notice[]): void => {
    canRead = canReadBoard(view, self);
    reading = stillReading(reading, view, self, hpBefore);
    hpBefore = self.hp;
    newsTab = view.phase === "morning" && readOn !== view.day ? bookNewsTab(view) : null;
    markNews(newsTab !== null);
    if (board.hidden && reading) open();
    if (reading === "morning" && page === "book-tab") readOn = view.day;
    if (!board.hidden && !reading) {
      board.hidden = true;
      morning.inert = false;
      focus.giveBack();
    }
    // Also as the board closes: that is when the mirror hands over the look.
    mirror.update(reading !== null && page === "mirror-tab", view.phase, self, { firsts: view.book.firsts, found: view.found });
    if (!reading) return;
    if (page === "book-tab") drawBook(view);
    else if (page === "today-tab") drawPanel(view, secondsLeft, notices);
  };
  return { update, glass: mirror.glass };
}
