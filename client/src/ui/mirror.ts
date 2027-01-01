import { type Look, lookOf, type Opened, type RareId, RARES, wishedLook } from "../../../shared/looks";
import type { Phase, Player } from "../../../shared/state";
import { savedLook } from "../identity";
import { element, setText } from "./elements";
import { keptLook } from "./lookChoice";
import { createLookPanel } from "./lookPanel";

export interface MirrorSide {
  /** Hears every look as it is tried on, to show it on this player's own farmer at once, and what the browser is to keep of it. */
  readonly onTry: (look: Look, kept: Look) => void;
  /** Hears the look one walks away in, if it is not the one they came in. */
  readonly onWear: (look: Look) => void;
}

/** One visit to the mirror at a time: looks are tried on as often as one likes, and the partner hears of the last. */
export function createVisit({ onTry, onWear }: MirrorSide) {
  let came: Look | null = null;
  let wished: Look | null = null;
  let wears: Look | null = null;
  return {
    /** `wish` is the look the browser keeps, of which this farm may open less. */
    come(look: Look, wish: Look): void {
      came = look;
      wished = wish;
      wears = look;
    },
    tryOn(look: Look): void {
      wears = look;
      onTry(look, wished && came ? keptLook(wished, came, look) : look);
    },
    leave(): void {
      if (wears && String(wears) !== String(came)) onWear(wears);
      came = null;
      wished = null;
      wears = null;
    },
  };
}

/** It is too dark at night. A server from before looks tells none, and would hang up on hearing one. */
export function canSeeOneself(phase: Phase, { look }: Pick<Player, "look">): boolean {
  return phase !== "night" && look !== undefined;
}

/** How many rare things this player found here, and where more come from. */
export function rareWords(found: readonly RareId[]): string {
  if (found.length >= RARES.length) return `All ${RARES.length} rare things found.`;
  return `${found.length} of ${RARES.length} rare things found. Pests drop them, now and then.`;
}

/** The page "Mirror", on the notice board and in the morning's book. It stands open or closed as `update` says, and gives its glass while it is open. */
export function createMirror(side: MirrorSide) {
  const visit = createVisit(side);
  const choices = element("#mirror-look", HTMLElement);
  const panel = createLookPanel(choices, (look) => {
    visit.tryOn(look);
  });
  const dark = element("#mirror-dark", HTMLElement);
  const count = element("#mirror-rare", HTMLElement);
  const tab = element("#mirror-tab", HTMLButtonElement);
  let isOpen = false;
  return {
    update(isShown: boolean, phase: Phase, self: Player, opened: Opened): void {
      tab.hidden = self.look === undefined;
      const next = isShown && canSeeOneself(phase, self);
      dark.hidden = next;
      choices.hidden = !next;
      count.hidden = !next;
      if (next === isOpen) return;
      isOpen = next;
      if (!isOpen) {
        visit.leave();
        return;
      }
      setText(count, rareWords(opened.found ?? []));
      visit.come(lookOf(self), wishedLook(savedLook(), self.slot));
      panel.show(lookOf(self), opened);
    },
    glass: (): HTMLCanvasElement | null => (isOpen ? panel.glass : null),
  };
}
