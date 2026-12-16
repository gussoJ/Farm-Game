import type { Player } from "../../../shared/state";
import type { Pixel } from "../scene/stage";
import { element, setText } from "./elements";

/** How far the arrow stays from the window's edge, in pixels. Keeps it clear of the corner signs. */
const MARGIN = 56;

export interface Pointer extends Pixel {
  /** Degrees clockwise from pointing right. */
  readonly turn: number;
}

/** Where to put an arrow for something outside the window, or null if it is in view. */
export function edgePointer(at: Pixel, width: number, height: number): Pointer | null {
  if (at.x >= 0 && at.x <= width && at.y >= 0 && at.y <= height) return null;
  const dx = at.x - width / 2;
  const dy = at.y - height / 2;
  // Slides back along the line to the middle until it is inside the margin.
  const reach = Math.min((width / 2 - MARGIN) / Math.abs(dx), (height / 2 - MARGIN) / Math.abs(dy));
  return { x: width / 2 + dx * reach, y: height / 2 + dy * reach, turn: (Math.atan2(dy, dx) * 180) / Math.PI };
}

export function createPartnerArrow() {
  const arrow = element("#partner-arrow", HTMLElement);
  const name = element("#partner-arrow span", HTMLElement);
  const shape = arrow.querySelector("svg");
  return (partner: Player | undefined, at: Pixel | null): void => {
    const pointer = partner && at ? edgePointer(at, window.innerWidth, window.innerHeight) : null;
    arrow.hidden = pointer === null;
    if (!pointer || !partner) return;
    setText(name, partner.name);
    arrow.dataset["slot"] = String(partner.slot);
    arrow.classList.toggle("down", partner.hp === 0);
    arrow.style.transform = `translate(${pointer.x.toFixed(0)}px, ${pointer.y.toFixed(0)}px) translate(-50%, -50%)`;
    if (shape) shape.style.transform = `rotate(${pointer.turn.toFixed(0)}deg)`;
  };
}
