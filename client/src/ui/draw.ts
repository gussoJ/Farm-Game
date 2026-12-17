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

/** A seed packet, for the plants that have no picture yet. */
const packet = (plant: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="9" y="4" width="30" height="40" rx="4" fill="#f6e7c4" stroke="#173a30" stroke-width="3"/>${plant}</svg>`;
const MARIGOLD = '<g transform="translate(24 24)" fill="#f08a24" stroke="#8a4a10" stroke-width="1.5">' + [0, 60, 120, 180, 240, 300].map((turn) => `<ellipse rx="4" ry="7" transform="rotate(${turn}) translate(0 -6)"/>`).join("") + '<circle r="4" fill="#ffd25a"/></g>';
const THORNBUSH = '<g stroke="#173a30" stroke-width="2" stroke-linejoin="round"><circle cx="24" cy="26" r="10" fill="#4f7a3a"/><path d="M14 20 9 17M34 20l5-3M24 15v-6M16 32l-5 3M32 32l5 3" fill="none"/></g>';
const PUFFBALL = '<g stroke="#173a30" stroke-width="2"><ellipse cx="24" cy="27" rx="10" ry="9" fill="#efe4cf"/><circle cx="20" cy="24" r="1.6" fill="#b9a98a" stroke="none"/><circle cx="27" cy="29" r="1.6" fill="#b9a98a" stroke="none"/></g>';

// shortcut: drawn stand-ins until p3-models delivers the real icons; drop each line when its png exists.
const STAND_INS: Readonly<Record<string, string>> = {
  "seeds-marigold": packet(MARIGOLD),
  "seeds-thornbush": packet(THORNBUSH),
  "seeds-puffball": packet(PUFFBALL),
  compost:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M8 20h32l-4 22H12z" fill="#a86a3a" stroke="#173a30" stroke-width="3" stroke-linejoin="round"/><path d="M10 20c2-8 8-10 14-10s12 2 14 10" fill="#5a3a22" stroke="#173a30" stroke-width="3"/><path d="M14 28h20M15 35h18" stroke="#7a4a26" stroke-width="2"/></svg>',
  mushrooms:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" stroke="#173a30" stroke-width="2.5"><path d="M17 26h6v14h-6z" fill="#f6e7c4"/><path d="M6 27a14 11 0 0 1 28 0z" fill="#c8452e"/><circle cx="14" cy="21" r="2" fill="#f6e7c4" stroke="none"/><path d="M31 31h5v9h-5z" fill="#f6e7c4"/><path d="M26 32a10 8 0 0 1 20 0z" fill="#c8452e"/></svg>',
};

export const iconOf = (name: string): string => {
  const stand = STAND_INS[name];
  return stand ? `data:image/svg+xml,${encodeURIComponent(stand)}` : `/assets/icons/${name}.png`;
};

export function icon(name: string, alt = ""): HTMLImageElement {
  return Object.assign(new Image(), { src: iconOf(name), alt });
}
