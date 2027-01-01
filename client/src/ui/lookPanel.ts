import { type Body, bodyIn, type Choice, extraOf, type Look, LOOKS, type Opened, type Part } from "../../../shared/looks";
import { LOOK_COLORS } from "../art/palette";
import { setText } from "./elements";
import { hasChoice, inBody, isDyed, nextOpen, withPlace } from "./lookChoice";

type Pieces = "heads" | "tops" | "trousers" | "extras";
/** The rows of a list for whoever has this look. An extra goes on both bodies. */
const rowsFor = (pieces: Pieces, look: Look): readonly Part[] => (pieces === "extras" ? LOOKS.extras : bodyIn(look)[pieces]);

/** What the panel offers from top to bottom: the place each has in a look, and the list it comes from. */
const ROWS = [
  { place: 1, label: "Head", pieces: "heads" },
  { place: 5, label: "Hair", colors: LOOKS.hairs },
  { place: 4, label: "Skin", colors: LOOKS.skins },
  { place: 2, label: "Top", pieces: "tops" },
  { place: 6, label: "Top color", colors: LOOKS.topColors },
  { place: 3, label: "Trousers", pieces: "trousers" },
  { place: 7, label: "Trousers color", colors: LOOKS.trousersColors },
  { place: 8, label: "Extra", pieces: "extras" },
] as const satisfies readonly ({ readonly place: number; readonly label: string } & ({ readonly pieces: Pieces } | { readonly colors: readonly Choice[] }))[];

interface Control {
  readonly element: HTMLElement;
  readonly show: (look: Look, opened: Opened) => void;
}

function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className: string, ...inside: readonly (Node | string)[]): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  made.className = className;
  made.append(...inside);
  return made;
}

const hexOf = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

/** A row of buttons of which one is chosen: a click, or an arrow key from the chosen one. */
function radios(label: string, choices: readonly Choice[], dress: (button: HTMLButtonElement, choice: Choice) => void, onPick: (value: number) => void) {
  const buttons = choices.map((choice, value) => {
    const button = make("button", "");
    button.type = "button";
    button.role = "radio";
    dress(button, choice);
    button.addEventListener("click", () => {
      onPick(value);
    });
    return button;
  });
  const element = make("div", "picks", ...buttons);
  element.role = "radiogroup";
  element.ariaLabel = label;
  element.addEventListener("keydown", ({ key }) => {
    const step = key === "ArrowRight" || key === "ArrowDown" ? 1 : key === "ArrowLeft" || key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const next = (buttons.findIndex(({ ariaChecked }) => ariaChecked === "true") + step + buttons.length) % buttons.length;
    onPick(next);
    buttons[next]?.focus();
  });
  return {
    element,
    show(chosen: number): void {
      for (const [value, button] of buttons.entries()) {
        button.ariaChecked = String(value === chosen);
        button.tabIndex = value === chosen ? 0 : -1;
      }
    },
  };
}

function arrow(label: string, step: 1 | -1): HTMLButtonElement {
  const button = make("button", "step");
  button.type = "button";
  button.ariaLabel = label;
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${step === 1 ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"}" /></svg>`;
  return button;
}

/** One piece at a time, with its name between two arrows. Its whole row is gone while there is nothing to choose. */
function stepper(label: string, rowsOf: (look: Look) => readonly Part[], place: number, onStep: (value: number) => void): Control {
  const name = make("output", "piece");
  const [back, on] = [arrow(`Last ${label.toLowerCase()}`, -1), arrow(`Next ${label.toLowerCase()}`, 1)];
  const element = make("div", "stepper", back, name, on);
  element.role = "group";
  element.ariaLabel = label;
  let shown: { readonly look: Look; readonly opened: Opened } | null = null;
  const go = (step: 1 | -1) => {
    if (shown) onStep(nextOpen(rowsOf(shown.look), shown.look[place] ?? 0, step, shown.opened));
  };
  back.addEventListener("click", () => {
    go(-1);
  });
  on.addEventListener("click", () => {
    go(1);
  });
  return {
    element,
    show(look, opened) {
      shown = { look, opened };
      setText(name, rowsOf(look)[look[place] ?? 0]?.name ?? "");
      if (element.parentElement) element.parentElement.hidden = !hasChoice(rowsOf(look), opened);
    },
  };
}

function swatches(label: string, colors: readonly Choice[], place: number, onPick: (value: number) => void): Control {
  const paint = (button: HTMLButtonElement, { id, name }: Choice) => {
    button.ariaLabel = name;
    button.title = name;
    button.style.setProperty("--paint", hexOf(LOOK_COLORS[id as keyof typeof LOOK_COLORS]));
  };
  const group = radios(label, colors, paint, onPick);
  group.element.classList.add("swatches");
  return {
    element: group.element,
    show(look) {
      group.show(look[place] ?? 0);
      // Unseen and not gone, so the arrows above and below stay under the pointer.
      group.element.parentElement?.classList.toggle("moot", !isDyed(look, place));
    },
  };
}

/** The pieces a look is made of, in words, for whoever cannot see the glass. */
export function lookWords(look: Look): string {
  const { heads, tops, trousers }: Body = bodyIn(look);
  const extra = extraOf(look) === null ? [] : [LOOKS.extras[look[8]]];
  return [heads[look[1]], tops[look[2]], trousers[look[3]], ...extra].map((part) => part?.name ?? "").join(", ");
}

/** A mirror's glass and everything one can change in it: the same on the title and at the notice board. `onChange` hears every look as it is chosen. */
export function createLookPanel(root: HTMLElement, onChange: (look: Look) => void) {
  const glass = make("canvas", "glass");
  glass.role = "img";
  new ResizeObserver(() => {
    glass.width = Math.round(glass.clientWidth * devicePixelRatio);
    glass.height = Math.round(glass.clientHeight * devicePixelRatio);
  }).observe(glass);
  let look: Look | null = null;
  let opened: Opened = {};
  /** What each body wore last, so trying the other one on loses nothing. */
  const last = new Map<number, Look>();

  const change = (next: (now: Look) => Look) => {
    if (!look) return;
    show(next(look), opened);
    onChange(look);
  };
  const body = radios("Body", LOOKS.bodies, (button, { name }) => { setText(button, name); }, (value) => {
    change((now) => (value === now[0] ? now : inBody(now, value, last.get(value) ?? null)));
  });
  const controls: readonly Control[] = ROWS.map((row) => {
    const pick = (value: number) => {
      change((now) => withPlace(now, row.place, value));
    };
    return "pieces" in row ? stepper(row.label, (now) => rowsFor(row.pieces, now), row.place, pick) : swatches(row.label, row.colors, row.place, pick);
  });
  const rows = controls.map(({ element }, index) => {
    const { label } = ROWS[index] ?? { label: "" };
    // The colors of a top and of trousers stand right under them, so only their readers need the words.
    const words = make("span", label.endsWith(" color") ? "unseen" : "row-name", label);
    words.ariaHidden = "true";
    return make("div", "row", words, element);
  });
  body.element.classList.add("bodies");
  root.replaceChildren(make("div", "look", make("div", "glass-side", make("div", "frame", glass), body.element), make("div", "rows", ...rows)));

  function show(next: Look, here: Opened): void {
    look = next;
    opened = here;
    last.set(next[0], next);
    body.show(next[0]);
    for (const each of controls) each.show(next, here);
    glass.ariaLabel = `Your farmer: ${lookWords(next)}`;
  }
  return { glass, show };
}
