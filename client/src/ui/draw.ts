import type { Slot } from "../../../shared/state";
import { element } from "./elements";

/** The house curve: quick to start, soft to land. Matches --settle in style.css. */
export const SETTLE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Calls `draw` only when the value differs from last time, so a frame where nothing changed touches nothing. */
export function onChange<T extends string | number | boolean | null>(draw: (value: T, first: boolean) => void): (value: T) => void {
  let drawn: T | undefined;
  return (value) => {
    if (value === drawn) return;
    const first = drawn === undefined;
    drawn = value;
    draw(value, first);
  };
}

/** A fresh copy of what is inside a <template>. */
export function copyOf(template: string): HTMLElement {
  const content = element(template, HTMLTemplateElement).content.cloneNode(true) as DocumentFragment;
  return element("*", HTMLElement, content);
}

let calm: MediaQueryList | undefined;

/** Asked every frame, so the question is put to the browser only once. Its answer stays up to date. */
export function prefersCalm(): boolean {
  calm ??= matchMedia("(prefers-reduced-motion: reduce)");
  return calm.matches;
}

/** Plays a one-off movement, unless the player asked for less motion. */
export function play(target: Element, frames: Keyframe[], duration: number, delay = 0): Animation | null {
  if (prefersCalm()) return null;
  // Eased between each pair of frames, not over the whole run, so a pause in the middle stays a pause.
  return target.animate(frames.map((frame) => ({ easing: SETTLE, ...frame })), { duration, delay, fill: "backwards" });
}

export const iconOf = (name: string): string => `/assets/icons/${name}.png`;

export function icon(name: string, alt = ""): HTMLImageElement {
  return Object.assign(new Image(), { src: iconOf(name), alt });
}

/** A dot in the color of a player's shirt. */
export function shirt(slot: Slot): HTMLElement {
  const dot = document.createElement("span");
  dot.className = "shirt";
  dot.dataset["slot"] = String(slot);
  return dot;
}
