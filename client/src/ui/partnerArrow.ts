import type { Player } from "../../../shared/state";
import type { Pixel } from "../scene/stage";
import { setText, element } from "./elements";
import { frameNow } from "./frame";
import { placePointer } from "./pointers";

/** How far an arrow stays from the window's edge, in pixels. */
const MARGIN = 56;
/** How far an arrow stays from the signs, in pixels. About half its own size. */
const CLEARANCE = 36;
/** How finely an arrow looks for a free spot, along each line it can take. */
const STEPS = 40;
/** Signs move rarely, and measuring them is slow. In milliseconds. */
const MEASURE_EVERY = 250;
const SIGNS = "#farm, #sky, #news.shown, #purse, #order, #settled, #signs > .shown, #meeting.shown, #lesson.shown, #body, #tray, #menu, #debug";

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
  /** Room kept free for signs that may not be up right now. Things in it can be seen, but arrows stay out. */
  readonly reserved?: boolean;
}

const isUnder = ({ x, y }: Pixel, signs: readonly Covered[], gap: number): boolean =>
  signs.some(({ left, top, right, bottom }) => x > left - gap && x < right + gap && y > top - gap && y < bottom + gap);

/** Spots all along the window's edge. */
function edgeSpots(width: number, height: number, margin: number): readonly Pixel[] {
  return Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS).flatMap((share) => {
    const x = margin + share * (width - 2 * margin);
    const y = margin + share * (height - 2 * margin);
    return [{ x, y: margin }, { x, y: height - margin }, { x: margin, y }, { x: width - margin, y }];
  });
}

/**
 * Where to put an arrow to something that cannot be seen, because it is outside the window or under a sign. Null if it is in view.
 * `room` is how many pixels the arrow and its words need on every side.
 */
export function pointTo(at: Pixel, width: number, height: number, signs: readonly Covered[] = [], room = CLEARANCE): Pointer | null {
  const isInWindow = at.x >= 0 && at.x <= width && at.y >= 0 && at.y <= height;
  if (isInWindow && !isUnder(at, signs.filter(({ reserved }) => !reserved), 0)) return null;
  const dx = at.x - width / 2;
  const dy = at.y - height / 2;
  const spot = (share: number): Pixel => ({ x: width / 2 + dx * share, y: height / 2 + dy * share });
  // As far out as the window allows. With a sign in the way, the closest free spot toward the middle or along the edge.
  const margin = Math.max(MARGIN, room);
  const edge = Math.min(1, (width / 2 - margin) / Math.abs(dx), (height / 2 - margin) / Math.abs(dy));
  const best = spot(edge);
  const turn = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (!isUnder(best, signs, room)) return { ...best, turn };
  const inward = Array.from({ length: STEPS }, (_, step) => spot(edge * (1 - step / STEPS)));
  const free = [...inward, ...edgeSpots(width, height, margin)].filter((each) => !isUnder(each, signs, room));
  const gap = ({ x, y }: Pixel) => Math.hypot(x - best.x, y - best.y);
  return { ...free.reduce((closest, each) => (gap(each) < gap(closest) ? each : closest), free[0] ?? best), turn };
}

/** Where the signs are right now. `more` adds signs that only some arrows have to avoid. */
export function createSignMap(more = ""): () => readonly Covered[] {
  let measuredAt = -Infinity;
  let signs: readonly Covered[] = [];
  return () => {
    const now = performance.now();
    if (now - measuredAt < MEASURE_EVERY) return signs;
    measuredAt = now;
    const up = [...document.querySelectorAll(SIGNS + more)].map((sign) => sign.getBoundingClientRect()).filter(({ width }) => width > 0);
    // The bands at the top and bottom change with the hour and the E sign, so arrows keep out of them whole.
    const frame = frameNow();
    const width = window.innerWidth;
    const bands: readonly Covered[] = [
      { left: 0, top: 0, right: width, bottom: frame.top, reserved: true },
      { left: 0, top: frame.bottom, right: width, bottom: window.innerHeight, reserved: true },
    ];
    signs = [...up, ...bands];
    return signs;
  };
}

export function createPartnerArrow() {
  const arrow = element("#partner-arrow", HTMLElement);
  const name = element("#partner-arrow span", HTMLElement);
  const shape = element("#partner-arrow svg", SVGElement);
  return (partner: Player | undefined, pointer: Pointer | null): void => {
    arrow.hidden = pointer === null;
    if (!pointer || !partner) return;
    setText(name, partner.name);
    arrow.dataset["slot"] = String(partner.slot);
    arrow.classList.toggle("down", partner.hp === 0);
    placePointer(arrow, shape, pointer);
  };
}
