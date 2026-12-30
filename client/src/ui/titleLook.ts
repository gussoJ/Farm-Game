import { cleanLook, DEFAULT_LOOKS, type Look, looksAlike } from "../../../shared/looks";
import type { Slot } from "../../../shared/state";
import { codeInAddress } from "../farmCode";
import { savedLook, saveLook } from "../identity";
import { element } from "./elements";
import { createLookPanel } from "./lookPanel";

/** The two farmers on the title: this player's own, and one who is not to be mistaken for them. `seat` is the one they will likely get. */
export function titleLooks(kept: unknown, seat: Slot): Readonly<Record<Slot, Look>> {
  // Which firsts a farm has is not known before it opens, so nothing earned is shown here.
  const own = cleanLook(kept, seat, {});
  const [other, spare] = seat === 0 ? [DEFAULT_LOOKS[1], DEFAULT_LOOKS[0]] : [DEFAULT_LOOKS[0], DEFAULT_LOOKS[1]];
  return { 0: own, 1: looksAlike(own, other) ? spare : other };
}

/** Choosing one's look on the title: the sign with the name gives way to the mirror, and comes back. */
export function createTitleLook() {
  const title = element("#title", HTMLElement);
  const lobby = element("#lobby", HTMLElement);
  const sign = element("#title-look", HTMLElement);
  const open = element("#open-look", HTMLButtonElement);
  const done = element("#look-done", HTMLButtonElement);
  // Whoever follows an invitation is the second to come, so an own look starts from the second farmer.
  const seat: Slot = codeInAddress() ? 1 : 0;
  let looks = titleLooks(savedLook(), seat);
  const panel = createLookPanel(element("#title-mirror", HTMLElement), (look) => {
    saveLook(look);
    looks = titleLooks(look, seat);
  });
  const turnTo = (isChoosing: boolean) => {
    title.classList.toggle("choosing", isChoosing);
    lobby.hidden = isChoosing;
    sign.hidden = !isChoosing;
  };
  const close = () => {
    turnTo(false);
    open.focus();
  };
  open.addEventListener("click", () => {
    panel.show(looks[0], {});
    turnTo(true);
    done.focus({ preventScroll: true });
  });
  done.addEventListener("click", close);
  sign.addEventListener("keydown", ({ key }) => {
    if (key === "Escape") close();
  });

  return {
    looks: () => looks,
    /** The glass to draw in, while one is choosing. */
    glass: (): HTMLCanvasElement | null => (sign.hidden ? null : panel.glass),
    /** Back from a farm, where the mirror may have changed the look. */
    refresh(): void {
      looks = titleLooks(savedLook(), seat);
      turnTo(false);
    },
  };
}
