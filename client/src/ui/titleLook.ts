import { cleanLook, DEFAULT_LOOKS, type Look, looksAlike, type RareId, wishedLook } from "../../../shared/looks";
import type { Slot } from "../../../shared/state";
import { codeInAddress, lastFarm, readFarmCode } from "../farmCode";
import { foundAt, savedLook, saveLook } from "../identity";
import { element } from "./elements";
import { keptLook } from "./lookChoice";
import { createLookPanel } from "./lookPanel";

/**
 * The two farmers on the title: this player's own, and one who is not to be mistaken for them. `seat` is the one they will likely get,
 * and `found` what they had found on the farm whose code is typed.
 */
export function titleLooks(kept: unknown, seat: Slot, found: readonly RareId[] = []): Readonly<Record<Slot, Look>> {
  // Which firsts a farm has is not known before it opens, so nothing earned by them is shown here.
  const own = cleanLook(kept, seat, { found });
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
  const typed = element("#code", HTMLInputElement);
  // Whoever follows an invitation is the second to come, so an own look starts from the second farmer.
  const seat: Slot = codeInAddress() ? 1 : 0;
  let found = foundAt(codeInAddress() ?? lastFarm());
  let looks = titleLooks(savedLook(), seat, found);
  /** What the browser kept, and what was shown of it, as the mirror was opened. */
  let wished = looks[0];
  let came = looks[0];
  const panel = createLookPanel(element("#title-mirror", HTMLElement), (look) => {
    saveLook(keptLook(wished, came, look));
    looks = titleLooks(look, seat, found);
  });
  const goBy = (code: string | null) => {
    found = foundAt(code);
    looks = titleLooks(savedLook(), seat, found);
  };
  const turnTo = (isChoosing: boolean) => {
    title.classList.toggle("choosing", isChoosing);
    lobby.hidden = isChoosing;
    sign.hidden = !isChoosing;
  };
  const close = () => {
    turnTo(false);
    open.focus();
  };
  typed.addEventListener("input", () => {
    goBy(readFarmCode(typed.value));
  });
  open.addEventListener("click", () => {
    wished = wishedLook(savedLook(), seat);
    came = looks[0];
    panel.show(came, { found });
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
    /** Back from a farm, whose code stands there again, and where the mirror may have changed the look. */
    refresh(farm: string): void {
      goBy(farm);
      turnTo(false);
    },
  };
}
