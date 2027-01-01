// The morning's line about a rare thing to wear that the night brought: whose it is, and for its finder the way to the mirror.
import type { FirstName } from "../../../shared/book";
import { RARES } from "../../../shared/looks";
import type { View } from "../../../shared/snapshot";
import { type GameEvent, type Player, type Slot } from "../../../shared/state";
import { RARE_NAMES, rareIt } from "../names";
import { iconOf } from "./draw";
import { element, setText } from "./elements";
import { canSeeOneself } from "./mirror";

export type Found = Extract<GameEvent, { type: "rareFound" }>;
type Crate = Extract<Found, { drop: "ribbonCrate" }>;
/** Who found what, and whether it lay in the field until dawn. */
type Find = Pick<Crate, "slot" | "thing" | "left">;

/** What the book says was first found in the night, for a page that was loaded after it. */
function findInBook(view: View, self: Slot): Find | null {
  const thing = RARES.find((id) => view.book.firsts[`found.${id}` satisfies FirstName] === view.day - 1);
  if (!thing) return null;
  const partner: Slot = self === 0 ? 1 : 0;
  return { slot: view.found?.includes(thing) ? self : partner, thing, left: false };
}

/** The find this morning tells of: the player's own before the partner's. */
export function findToday(heard: readonly Found[], view: View, self: Slot): Find | null {
  const crates = heard.filter((event) => event.drop === "ribbonCrate");
  return crates.find(({ slot }) => slot === self) ?? crates[0] ?? findInBook(view, self);
}

/** The find in one line. `hasMirror`: the server knows looks. The three words that ask for something stay on one line. */
export function foundSays({ slot, thing, left }: Find, players: View["players"], self: Slot, hasMirror: boolean): string {
  const isOwn = slot === self;
  const who = isOwn ? "You" : (players.find((each) => each.slot === slot)?.name ?? "Your partner");
  const putOn = isOwn && hasMirror ? ` Put\u00a0${rareIt(thing)}\u00a0on.` : "";
  if (left) return `A crate was left in the field. ${who} got it: the ${RARE_NAMES[thing]}.${putOn}`;
  return `${who} found the ${RARE_NAMES[thing]}.${isOwn ? putOn : ` Only ${who} can wear ${rareIt(thing)}.`}`;
}

/** Draws the line. Only its finder can press it, which the board listens for. */
export function createFoundLine() {
  const line = element("#rare-found", HTMLButtonElement);
  const picture = element("#rare-found img", HTMLImageElement);
  const words = element("#rare-found span", HTMLElement);
  return (heard: readonly Found[], view: View, self: Player): void => {
    const find = findToday(heard, view, self.slot);
    line.hidden = find === null;
    if (!find) return;
    const hasMirror = canSeeOneself(view.phase, self);
    line.disabled = find.slot !== self.slot || !hasMirror;
    const icon = iconOf(find.thing);
    if (picture.getAttribute("src") !== icon) picture.src = icon;
    setText(words, foundSays(find, view.players, self.slot, hasMirror));
  };
}
