import { copyOf, iconOf, onChange } from "./draw";
import { element, setText } from "./elements";
import type { Pointer } from "./partnerArrow";

export interface PointerLook {
  readonly pointer: Pointer;
  readonly icon?: string;
  readonly text?: string;
  /** Whose color it wears. */
  readonly slot?: number;
  readonly danger?: boolean;
}

/** Moves an arrow and turns its shape. */
export function placePointer(arrow: HTMLElement, shape: SVGElement, { x, y, turn }: Pointer): void {
  arrow.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%)`;
  shape.style.transform = `rotate(${turn.toFixed(0)}deg)`;
}

function createPointer(template: string) {
  const arrow = copyOf(template);
  const shape = element("svg", SVGElement, arrow);
  const picture = arrow.querySelector("img");
  const words = arrow.querySelector<HTMLElement>(".words");
  element("#hud", HTMLElement).append(arrow);
  const drawSlot = onChange<string>((slot) => (arrow.dataset["slot"] = slot));
  const drawIcon = onChange<string>((name) => {
    if (picture) picture.src = iconOf(name);
  });
  return (look: PointerLook | undefined): void => {
    if (arrow.hidden !== !look) arrow.hidden = !look;
    if (!look) return;
    placePointer(arrow, shape, look.pointer);
    if (look.icon) drawIcon(look.icon);
    if (words) setText(words, look.text ?? "");
    drawSlot(String(look.slot ?? ""));
    arrow.classList.toggle("danger", look.danger === true);
  };
}

/** Arrows closer together than this lie on top of each other, in pixels. */
const HEAP = 64;

/** Without the arrows that would lie on an earlier one: two thieves at one field need one arrow. */
export const apart = (looks: readonly PointerLook[]): readonly PointerLook[] =>
  looks.reduce<readonly PointerLook[]>(
    (kept, look) => (kept.some(({ pointer }) => Math.hypot(pointer.x - look.pointer.x, pointer.y - look.pointer.y) < HEAP) ? kept : [...kept, look]),
    [],
  );

/** A fixed set of markers made from one template. Draws the ones asked for and hides the rest. */
export function createPointers(template: string, most: number) {
  const pointers = Array.from({ length: most }, () => createPointer(template));
  return (looks: readonly PointerLook[]): void => {
    pointers.forEach((draw, index) => {
      draw(looks[index]);
    });
  };
}
