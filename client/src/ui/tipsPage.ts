// The notice board's page "Tips": every tip this player has seen, newest first, so closing the morning loses nothing.
import { type Tip, TIPS } from "../tips";
import { type TipMemory, tipMemory } from "./tipMemory";

/** The tips seen in this browser, newest first. One no longer in the list is left out. */
export function seenTips(memory: Pick<TipMemory, "seen">): readonly Tip[] {
  return memory.seen().flatMap((id) => TIPS.find((tip) => tip.id === id) ?? []);
}

function row({ icon, text }: Tip): HTMLElement {
  const item = document.createElement("li");
  const words = document.createElement("span");
  words.textContent = text;
  item.append(Object.assign(new Image(), { src: `/assets/icons/${icon}`, alt: "" }), words);
  return item;
}

/**
 * The page as one section, built from what is seen now. The board calls it each time the page is opened
 * and puts the result where its other sections are: `panel.append(tipsPage())`.
 */
export function tipsPage(memory: Pick<TipMemory, "seen"> = tipMemory()): HTMLElement {
  const page = document.createElement("section");
  const title = Object.assign(document.createElement("h3"), { textContent: "Tips" });
  const tips = seenTips(memory);
  page.className = "tips-page";
  if (tips.length === 0) {
    page.append(title, Object.assign(document.createElement("p"), { textContent: "Each morning brings a tip. The ones you have read are kept here." }));
    return page;
  }
  const list = document.createElement("ul");
  list.append(...tips.map(row));
  page.append(title, list);
  return page;
}
