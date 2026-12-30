import type { Sound } from "./sounds";
import type { Layer } from "./synth";

// What the hands do between two shots. Each is made for its weapon's wait at level 1 and played faster
// for a quicker one, so it always ends as the next shot may leave. All of them stay far under the shot itself,
// because they are heard after every shot of a whole night.

/** A small hard part meeting another: a tick with a little body. */
const click = (pitch: number, at: number, gain = 1): readonly Layer[] => [
  { wave: "triangle", pitch: [pitch * 1.5, pitch], at, gain, fall: 0.03 },
  { wave: "noise", at, gain: gain * 0.7, fall: 0.015, filter: { type: "band", at: pitch * 3.2, q: 1.2 } },
];

/** Something dull pushed home: wood on wood, or a palm on a tomato. */
const thump = (pitch: number, at: number, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch: [pitch * 1.6, pitch], at, gain, fall: 0.09 },
  { wave: "noise", at, gain: gain * 0.5, fall: 0.05, filter: { type: "low", at: pitch * 5 } },
];

/** Checks a table without losing the names in it. */
const named = <Name extends string>(table: Readonly<Record<Name, Sound>>) => table;

export const RELOAD_SOUNDS = named({
  reloadShooter: {
    note: "The slide going back and home again: two tiny ticks, the second a little higher. Barely there, because it is heard three times a second.",
    level: -41,
    voices: 2,
    source: [...click(900, 0.07, 0.8), ...click(1250, 0.2)],
  },
  reloadCrossbow: {
    note: "The string creaking back until it catches, then a carrot laid on the wood.",
    level: -37,
    voices: 2,
    source: [
      { wave: "saw", pitch: [150, 260], at: 0.15, attack: 0.03, hold: 0.1, fall: 0.05, gain: 0.5, filter: { type: "band", at: [500, 1100], q: 3 }, vibrato: { hertz: 38, depth: 0.08 } },
      ...click(700, 0.325, 0.9),
      ...thump(230, 0.55, 0.9),
    ],
  },
  reloadMortar: {
    note: "A tomato dropped down a hollow tube, and two soft pushes to seat it.",
    level: -35,
    voices: 2,
    source: [
      { wave: "sine", pitch: [340, 150], at: 0.84, fall: 0.12, gain: 0.9 },
      { wave: "noise", at: 0.84, fall: 0.06, gain: 0.5, filter: { type: "band", at: [900, 400], q: 2 } },
      ...thump(120, 1, 0.8),
      ...thump(110, 1.17),
    ],
  },
  reloadBlunderbuss: {
    note: "The gun breaking open with a clunk, seeds rattling in, and a hard snap shut.",
    level: -34,
    voices: 2,
    source: [
      ...thump(170, 0.27, 0.8),
      ...click(520, 0.3, 0.5),
      { wave: "noise", at: 0.64, fall: 0.02, gain: 0.45, filter: { type: "band", at: 3200, q: 1.6 }, scatter: { count: 9, over: 0.14, spread: 0.5 } },
      ...click(640, 0.95, 1.2),
      ...thump(200, 0.955, 0.9),
    ],
  },
});
