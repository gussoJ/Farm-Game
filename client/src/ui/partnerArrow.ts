import type { Player } from "../../../shared/state";
import type { Pixel } from "../scene/stage";
import { element, setText } from "./elements";

/** How far an arrow stays from the window's edge, in pixels. */
const MARGIN = 56;
/** How far an arrow stays from the signs, in pixels. About half its own size. */
const CLEARANCE = 36;
/** How finely an arrow looks for a free spot on its way to the middle. */
const STEPS = 40;
/** Signs move rarely, and measuring them is slow. In milliseconds. */
const MEASURE_EVERY = 250;
const SIGNS = "#farm, #guide, #sky, #purse, #order, #settled, #tray, #menu, #debug";

export interface Pointer extends Pixel {
  /** Degrees clockwise from pointing right. */
  readonly turn: number;
}

/** A part of the window covered by a sign. */
export interface Covered {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const isUnder = ({ x, y }: Pixel, signs: readonly Covered[], gap: number): boolean =>
  signs.some(({ left, top, right, bottom }) => x > left - gap && x < right + gap && y > top - gap && y < bottom + gap);

/** Where to put an arrow to something that cannot be seen, because it is outside the window or under a sign. Null if it is in view. */
export function pointTo(at: Pixel, width: number, height: number, signs: readonly Covered[] = []): Pointer | null {
  const isInWindow = at.x >= 0 && at.x <= width && at.y >= 0 && at.y <= height;
  if (isInWindow && !isUnder(at, signs, 0)) return null;
  const dx = at.x - width / 2;
  const dy = at.y - height / 2;
  const spot = (share: number): Pixel => ({ x: width / 2 + dx * share, y: height / 2 + dy * share });
  // Starts as far out as the window allows, then slides toward the middle until no sign is in the way.
  const edge = Math.min(1, (width / 2 - MARGIN) / Math.abs(dx), (height / 2 - MARGIN) / Math.abs(dy));
  const shares = Array.from({ length: STEPS }, (_, step) => edge * (1 - step / STEPS));
  const free = shares.find((share) => !isUnder(spot(share), signs, CLEARANCE)) ?? edge;
  return { ...spot(free), turn: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** Where the signs are right now. */
export function createSignMap(): () => readonly Covered[] {
  let measuredAt = -Infinity;
  let signs: readonly Covered[] = [];
  return () => {
    const now = performance.now();
    if (now - measuredAt < MEASURE_EVERY) return signs;
    measuredAt = now;
    signs = [...document.querySelectorAll(SIGNS)].map((sign) => sign.getBoundingClientRect()).filter(({ width }) => width > 0);
    return signs;
  };
}

export function createPartnerArrow() {
  const arrow = element("#partner-arrow", HTMLElement);
  const name = element("#partner-arrow span", HTMLElement);
  const shape = arrow.querySelector("svg");
  return (partner: Player | undefined, at: Pixel | null, signs: readonly Covered[]): void => {
    const pointer = partner && at ? pointTo(at, window.innerWidth, window.innerHeight, signs) : null;
    arrow.hidden = pointer === null;
    if (!pointer || !partner) return;
    setText(name, partner.name);
    arrow.dataset["slot"] = String(partner.slot);
    arrow.classList.toggle("down", partner.hp === 0);
    arrow.style.transform = `translate(${pointer.x.toFixed(0)}px, ${pointer.y.toFixed(0)}px) translate(-50%, -50%)`;
    if (shape) shape.style.transform = `rotate(${pointer.turn.toFixed(0)}deg)`;
  };
}
