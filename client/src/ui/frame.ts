/** How far signs and arrows stay from the bands at the top and bottom, in pixels. */
const GAP = 8;
/** The bands move rarely, and measuring them is slow. In milliseconds. */
const MEASURE_EVERY = 250;
// The stove dials hang under the clock by day, and a sign over the head would hide their words.
const TOP_BAND = "#sky, #night-note.shown, #stoves.shown";
const BOTTOM_BAND = "#bottom, #tray";

/** The part of the window between the clock and wave line at the top and the tool bar at the bottom, in pixels from the top. */
export interface Frame {
  readonly top: number;
  readonly bottom: number;
}

function measure(): Frame {
  const rects = (selector: string) => [...document.querySelectorAll(selector)].map((each) => each.getBoundingClientRect()).filter(({ height }) => height > 0);
  const top = Math.max(0, ...rects(TOP_BAND).map(({ bottom }) => bottom));
  const bottom = Math.min(window.innerHeight, ...rects(BOTTOM_BAND).map(({ top: edge }) => edge));
  return { top: top + GAP, bottom: bottom - GAP };
}

let measuredAt = -Infinity;
let frame: Frame = { top: 0, bottom: 0 };

/** Where world signs and arrows may go, so they never sit on the clock, the wave line or the tool bar. */
export function frameNow(): Frame {
  const now = performance.now();
  if (now - measuredAt >= MEASURE_EVERY) {
    measuredAt = now;
    frame = measure();
  }
  return frame;
}
