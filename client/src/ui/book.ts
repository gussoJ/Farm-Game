// Draws the farm's book: three tabs on one cream page of the notice board.
import type { Book } from "../../../shared/book";
import type { View } from "../../../shared/snapshot";
import { type Entry, entriesOf, type PageKind } from "./bookPages";
import { bestLines, farmLines, starsLastNight } from "./bookWords";
import { icon } from "./draw";
import { element } from "./elements";
import { createTabs } from "./tabs";

const SVG = "http://www.w3.org/2000/svg";

function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = "", className = ""): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  if (text) made.textContent = text;
  if (className) made.className = className;
  return made;
}

/** The rosette a full order earns, here for a best and for a star. */
function rosette(): SVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 32 40");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", "#i-rosette");
  svg.append(use);
  return svg;
}

function bestItem({ label, value, day }: ReturnType<typeof bestLines>[number]): HTMLElement {
  const item = make("li", "", value === null ? "unset" : "");
  item.append(rosette(), make("span", label), make("strong", value ?? "Not set yet"), make("small", day ?? ""));
  return item;
}

function starItem({ name, earned }: NonNullable<ReturnType<typeof starsLastNight>>[number]): HTMLElement {
  const item = make("li", "", earned ? "" : "unset");
  item.append(rosette(), make("span", name), make("small", earned ? "Earned" : "Missed"));
  return item;
}

function countedItem({ icon: name, text }: ReturnType<typeof farmLines>[number]): HTMLElement {
  const item = make("li");
  item.append(icon(name), text);
  return item;
}

/** A page for something met, or its grey shape. */
function entryItem({ icon: name, name: title, lines, stamp, opened }: Entry): HTMLElement {
  const item = make("li", "", title === null ? "entry unmet" : "entry");
  const words = make("div");
  if (title !== null) words.append(make("h4", title), ...lines.map((line) => make("p", line)));
  if (opened !== null) words.append(make("p", opened, "opened"));
  item.append(icon(name, title === null ? "Not met yet" : ""), words);
  if (stamp !== null) item.append(make("strong", stamp, "stamp"));
  return item;
}

/** The book's three tabs. Drawn again only when the book or the day is another: the book comes with each change of phase. */
export function createBook() {
  const part = (id: string) => element(`#book-${id}`, HTMLElement);
  const fill = (id: string, kinds: readonly PageKind[], book: Book, day: number): void => {
    part(id).replaceChildren(...entriesOf(kinds, book, day).map(entryItem));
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
    fill("pest-pages", ["pest", "elite"], book, day);
    fill("crops", ["crop"], book, day);
    fill("dishes", ["dish"], book, day);
    fill("owned", ["blueprint", "gear"], book, day);
  };
}
