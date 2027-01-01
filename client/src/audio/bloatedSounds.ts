import type { Sound } from "./sounds";

// The bloated slug: its swell, as long as BLOATED.swellSeconds, and its burst.

/** Checks a table without losing the names in it. */
const named = <Name extends string>(table: Readonly<Record<Name, Sound>>) => table;

/** Seconds into the swell of each tick of its skin: they come quicker and quicker. */
const TICKS = [0, 0.27, 0.49, 0.66, 0.79, 0.89, 0.97, 1.04, 1.1] as const;

export const BLOATED_SOUNDS = named({
  bloating: {
    note: "A rubber skin stretched too far: a groan that climbs for a good second, with ticks that come quicker and quicker. Get away from it.",
    level: -25,
    voices: 3,
    source: [
      { wave: "saw", pitch: [95, 130, 210, 380], attack: 0.15, hold: 0.9, fall: 0.12, gain: 0.7, filter: { type: "band", at: [420, 1500], q: 2.4 }, vibrato: { hertz: 13, depth: 0.07 } },
      { wave: "sine", pitch: [170, 240, 420, 760], attack: 0.2, hold: 0.85, fall: 0.12, gain: 0.6 },
      ...TICKS.map((at, index) => ({ wave: "triangle" as const, pitch: [700 + index * 90, 520 + index * 70], at, fall: 0.05, gain: 0.45 + index * 0.06 })),
    ],
  },
  popped: {
    note: "A fat wet pop and a splat all around, with drops pattering down after it.",
    level: -25,
    voices: 3,
    source: [
      { wave: "sine", pitch: [420, 70], fall: 0.22, gain: 1 },
      { wave: "noise", fall: 0.05, gain: 1, filter: { type: "high", at: 1600 } },
      { wave: "noise", at: 0.02, fall: 0.3, gain: 1.1, filter: { type: "band", at: [1500, 320], q: 0.8 } },
      { wave: "noise", at: 0.16, fall: 0.03, gain: 0.4, filter: { type: "band", at: 1300, q: 1.6 }, scatter: { count: 11, over: 0.45, spread: 0.6 } },
    ],
  },
});
