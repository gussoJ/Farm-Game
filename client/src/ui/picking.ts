import { tileCenter } from "../../../shared/field";
import type { CropId, GameEvent, Point, Slot, Surprise } from "../../../shared/state";
import type { Pixel } from "../scene/stage";
import { BYPRODUCT_NAMES } from "../names";
import { play, prefersCalm } from "./draw";
import { element, setText } from "./elements";
import { placeAbove } from "./worldSigns";

/** How long the count stays after the last pick, in milliseconds. */
const SHOWN_MS = 1400;
/** How high over the picked tile the count floats, as a share of the window's height. */
const OVER_PICK = 0.1;
const JOY: Readonly<Record<Surprise, string>> = { twin: "Twins!", giant: "A giant one!", golden: "A golden one!" };

export interface Picking {
  readonly count: number;
  /** Tops, vines or seeds the streak earned on top. */
  readonly extra: number;
  readonly crop: CropId;
  readonly tile: number;
  /** The last surprise in this streak. */
  readonly surprise: Surprise | null;
}

export const NO_PICKING: Picking = { count: 0, extra: 0, crop: "carrot", tile: 0, surprise: null };

/** Adds one of one's own picks. The first pick of a streak starts the count again. */
export function picked(state: Picking, event: GameEvent, self: Slot): Picking {
  if (event.type !== "harvested" || event.slot !== self) return state;
  const before = event.note === 0 ? NO_PICKING : state;
  return {
    count: before.count + event.count,
    extra: before.extra + event.extra,
    crop: event.crop,
    tile: event.tile,
    surprise: event.surprise ?? before.surprise,
  };
}

export function pickWords({ count, extra, crop, surprise }: Picking): { readonly count: string; readonly bonus: string; readonly joy: string } {
  const name = BYPRODUCT_NAMES[crop];
  return { count: `x${count}`, bonus: extra > 0 ? `+${extra} ${extra === 1 ? name.replace(/s$/, "") : name}` : "", joy: surprise ? JOY[surprise] : "" };
}

/** A small running count over the crops being picked while E is held, with the bonus and a cheer for a surprise. */
export function createPickCount() {
  const sign = element("#pick-count", HTMLElement);
  const count = element("#pick-count .count", HTMLElement);
  const bonus = element("#pick-count .bonus", HTMLElement);
  const joy = element("#pick-count .joy", HTMLElement);
  let state = NO_PICKING;
  let shownUntil = 0;
  return {
    react(event: GameEvent, self: Slot): void {
      const next = picked(state, event, self);
      if (next === state) return;
      const words = pickWords(next);
      if (words.joy && words.joy !== joy.textContent && !prefersCalm()) play(joy, [{ transform: "scale(0.6)" }, { transform: "scale(1.15)", offset: 0.6 }, { transform: "none" }], 320);
      setText(count, words.count);
      setText(bonus, words.bonus);
      setText(joy, words.joy);
      state = next;
      shownUntil = performance.now() + SHOWN_MS;
    },
    /** Returns whether the count is on screen. */
    update(screenAt: (spot: Point) => Pixel): boolean {
      const isShown = performance.now() < shownUntil;
      sign.classList.toggle("shown", isShown);
      if (isShown) placeAbove(sign, screenAt(tileCenter(state.tile)), OVER_PICK);
      return isShown;
    },
  };
}
