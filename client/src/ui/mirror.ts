import type { Firsts } from "../../../shared/book";
import { type Look, lookOf } from "../../../shared/looks";
import type { Phase, Player } from "../../../shared/state";
import { element } from "./elements";
import { createLookPanel } from "./lookPanel";

export interface MirrorSide {
  /** Hears every look as it is tried on, to show it on this player's own farmer at once. */
  readonly onTry: (look: Look) => void;
  /** Hears the look one walks away in, if it is not the one they came in. */
  readonly onWear: (look: Look) => void;
}

/** One visit to the mirror at a time: looks are tried on as often as one likes, and the partner hears of the last. */
export function createVisit({ onTry, onWear }: MirrorSide) {
  let came: Look | null = null;
  let wears: Look | null = null;
  return {
    come(look: Look): void {
      came = look;
      wears = look;
    },
    tryOn(look: Look): void {
      wears = look;
      onTry(look);
    },
    leave(): void {
      if (wears && String(wears) !== String(came)) onWear(wears);
      came = null;
      wears = null;
    },
  };
}

/** It is too dark at night. A server from before looks tells none, and would hang up on hearing one. */
export function canSeeOneself(phase: Phase, { look }: Pick<Player, "look">): boolean {
  return phase !== "night" && look !== undefined;
}

/** The notice board's page "Mirror". It stands open or closed as `update` says, and gives its glass while it is open. */
export function createMirror(side: MirrorSide) {
  const visit = createVisit(side);
  const panel = createLookPanel(element("#mirror-look", HTMLElement), visit.tryOn);
  const dark = element("#mirror-dark", HTMLElement);
  const choices = element("#mirror-look", HTMLElement);
  const tab = element("#mirror-tab", HTMLButtonElement);
  let isOpen = false;
  return {
    update(isShown: boolean, phase: Phase, self: Player, firsts: Firsts): void {
      tab.hidden = self.look === undefined;
      const next = isShown && canSeeOneself(phase, self);
      dark.hidden = next;
      choices.hidden = !next;
      if (next === isOpen) return;
      isOpen = next;
      if (!isOpen) {
        visit.leave();
        return;
      }
      visit.come(lookOf(self));
      panel.show(lookOf(self), firsts);
    },
    glass: (): HTMLCanvasElement | null => (isOpen ? panel.glass : null),
  };
}
