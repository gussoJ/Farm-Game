// Draws the farm's book: three tabs on one cream page of the notice board.
import type { Book } from "../../../shared/book";
import { RARES } from "../../../shared/looks";
import type { View } from "../../../shared/snapshot";
import { type Entry, entriesOf, type PageKind, RARE_WORDS, rareEntry, rareThings } from "./bookPages";
import { bestLines, farmLines, starsLastNight } from "./bookWords";
import { icon } from "./draw";
import { element } from "./elements";
import { createTabs } from "./tabs";

const SVG = "http://www.w3.org/2000/svg";

export function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = "", className = ""): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  if (text) made.textContent = text;
  if (className) made.className = className;
  return made;
}

/** One of the page's own drawings: the rosette a full order earns for a best, the morning sign's star for a star. */
function drawing(symbol: "rosette" | "star"): SVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", symbol === "star" ? "0 0 32 32" : "0 0 32 40");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#i-${symbol}`);
  svg.append(use);
  return svg;
}

function bestItem({ label, value, day, now }: ReturnType<typeof bestLines>[number]): HTMLElement {
  const item = make("li", "", value === null ? "unset" : "");
  item.append(drawing("rosette"), make("span", label), make("strong", value ?? "Not set yet"), make("small", [day, now].filter((each) => each !== null).join(" · ")));
  return item;
}

function starItem({ name, earned }: NonNullable<ReturnType<typeof starsLastNight>>[number]): HTMLElement {
  const item = make("li", "", earned ? "" : "unset");
  item.append(drawing("star"), make("span", name), make("small", earned ? "Earned" : "Missed"));
  return item;
}

function countedItem({ icon: name, text }: ReturnType<typeof farmLines>[number]): HTMLElement {
  const item = make("li");
  item.append(icon(name), text);
  return item;
}

/** A page for something met: its picture, its name and what the farm knows of it. */
function entryItem({ icon: name, name: title, lines, stamp, opened }: Entry): HTMLElement {
  const item = make("li", "", "entry");
  const words = make("div");
  words.append(make("h4", title ?? ""), ...lines.map((line) => make("p", line)));
  if (opened !== null) words.append(make("p", opened, "opened"));
  item.append(icon(name), words);
  if (stamp !== null) item.append(make("strong", stamp, "stamp"));
  return item;
}

/** The next few things not met, side by side as grey shapes, with what opens one where the pair's own doing does. */
function comingItem(coming: readonly Entry[], words: string): HTMLElement {
  const item = make("li", "", "coming");
  const shapes = coming.map(({ icon: name, opened }) => {
    const shape = make("span");
    shape.append(icon(name), ...(opened === null ? [] : [make("small", opened)]));
    return shape;
  });
  item.append(...shapes, make("p", words));
  return item;
}

/** One grey question mark for however many rare things are left: the book does not say how many, nor what. */
function unknownItem(): HTMLElement {
  const item = make("li", "", "coming");
  const mark = make("span", "?", "unknown");
  mark.ariaHidden = "true";
  item.append(mark, make("p", RARE_WORDS));
  return item;
}

/** The book's three tabs. Drawn again only when the book or the day is another: the book comes with each change of phase. */
export function createBook() {
  const part = (id: string) => element(`#book-${id}`, HTMLElement);
  const fill = (id: string, kinds: readonly PageKind[], { book, day }: Pick<View, "book" | "day">, notYet: string): void => {
    const entries = entriesOf(kinds, book, day);
    const coming = entries.filter(({ name }) => name === null);
    part(id).replaceChildren(...entries.filter(({ name }) => name !== null).map(entryItem), ...(coming.length > 0 ? [comingItem(coming, notYet)] : []));
  };
  /** The thing that only drops stands by itself: first once it is found, and until then a shape under everything else. */
  const addRare = (list: HTMLElement, rare: Entry): void => {
    if (rare.name === null) list.append(comingItem([rare], RARE_WORDS));
    else list.prepend(entryItem(rare));
  };
  let drawn: Book | null = null;
  let drawnDay = 0;
  createTabs("#book-tabs", () => {
    // A tab chosen begins at its top, whatever the last one was scrolled to.
    for (const leaf of document.querySelectorAll("#board-book .leaf")) leaf.scrollTop = 0;
  });
  return ({ book, day }: Pick<View, "book" | "day">): void => {
    if (book === drawn && day === drawnDay) return;
    [drawn, drawnDay] = [book, day];
    const stars = starsLastNight(book);
    part("bests").replaceChildren(...bestLines(book).map(bestItem));
    part("no-night").hidden = stars !== null;
    part("stars").replaceChildren(...(stars ?? []).map(starItem));
    part("counted").replaceChildren(...farmLines(book).map(countedItem));
    fill("pest-pages", ["pest", "elite"], { book, day }, "Not met yet");
    fill("crops", ["crop"], { book, day }, "Not grown yet");
    fill("dishes", ["dish"], { book, day }, "Not sold yet");
    fill("turrets", ["tech"], { book, day }, "Not bought yet");
    fill("owned", ["blueprint", "gear"], { book, day }, "Not bought yet");
    addRare(part("owned"), rareEntry(book));
    const things = rareThings(book);
    part("rare").replaceChildren(...things.map(entryItem), ...(things.length < RARES.length ? [unknownItem()] : []));
  };
}
