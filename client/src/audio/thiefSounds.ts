import type { Sound } from "./sounds";
import type { Layer } from "./synth";

// The sounds of the harvester pest, the gold sack it may carry, and the golden seed it may leave.

/** A mouse's squeak: thin, high and over at once. */
const squeak = (pitch: number, at: number, fall: number, gain = 1): readonly Layer[] => [
  { wave: "triangle", pitch: [pitch * 0.8, pitch * 1.25, pitch], at, attack: 0.008, fall, gain, vibrato: { hertz: 38, depth: 0.05 } },
  { wave: "sine", pitch: [pitch * 1.6, pitch * 2.5, pitch * 2], at, attack: 0.008, fall: fall * 0.7, gain: gain * 0.35 },
];

/** Small feet drumming over grass, quicker than anything else on the farm runs. */
const patter = (at: number, over: number, gain = 1): Layer => ({ wave: "noise", at, fall: 0.035, gain, filter: { type: "band", at: 1500, q: 1.1 }, scatter: { count: Math.round(over * 26), over, spread: 0.35 } });

/** Coins knocking together in a sack. */
const jingle = (at: number, over: number, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch: 2700, at, fall: 0.13, gain, scatter: { count: Math.round(over * 15), over, spread: 0.3 } },
  { wave: "sine", pitch: 4300, at, fall: 0.07, gain: gain * 0.4, scatter: { count: Math.round(over * 15), over, spread: 0.3 } },
];

const bell = (pitch: number, at: number, fall: number, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch, at, gain, fall },
  { wave: "sine", pitch: pitch * 2.76, at, gain: gain * 0.3, fall: fall * 0.5 },
];

/** Checks a table without losing the names in it. */
const named = <Name extends string>(table: Readonly<Record<Name, Sound>>) => table;

export const THIEF_SOUNDS = named({
  harvesterCame: {
    note: "Two eager squeaks and a rush of tiny feet: something quick is after the best crop you have.",
    level: -21,
    voices: 2,
    carries: true,
    source: [...squeak(1500, 0, 0.12), ...squeak(1900, 0.15, 0.16), patter(0.24, 0.6, 1.1)],
  },
  sackCame: {
    note: "A squeak, and a heavy sack of coins jingling with every step. That one is worth chasing.",
    level: -21,
    voices: 1,
    carries: true,
    source: [...squeak(1350, 0, 0.12, 0.7), ...jingle(0.12, 0.9), patter(0.12, 0.8, 0.6), { wave: "sine", pitch: [170, 110], at: 0.14, fall: 0.12, gain: 0.5 }],
  },
  harvesterStole: {
    note: "Roots tear, and a gleeful run of squeaks goes off with your crop.",
    level: -22,
    voices: 2,
    carries: true,
    source: [{ wave: "noise", fall: 0.14, gain: 1.1, filter: { type: "band", at: [2200, 700], q: 0.9 } }, ...squeak(1500, 0.1, 0.08, 0.9), ...squeak(1750, 0.2, 0.08, 0.9), ...squeak(2050, 0.3, 0.16), patter(0.36, 0.4, 0.7)],
  },
  harvesterKilled: {
    note: "One long squeak that runs downhill, and a soft bump. It is not going anywhere now.",
    level: -23,
    voices: 2,
    source: [
      { wave: "triangle", pitch: [1900, 1500, 520], attack: 0.01, fall: 0.38, gain: 0.9, vibrato: { hertz: 24, depth: 0.07 } },
      { wave: "sine", pitch: [260, 80], at: 0.02, fall: 0.18, gain: 0.9 },
      { wave: "noise", at: 0.02, fall: 0.12, gain: 0.6, filter: { type: "low", at: [1400, 400] } },
    ],
  },
  sackBurst: {
    note: "A long squeak downhill, cloth ripping, and a spill of coins all over the grass.",
    level: -21,
    voices: 1,
    carries: true,
    source: [
      { wave: "triangle", pitch: [1900, 1400, 520], attack: 0.01, fall: 0.3, gain: 0.7, vibrato: { hertz: 24, depth: 0.07 } },
      { wave: "noise", at: 0.05, fall: 0.18, gain: 0.7, filter: { type: "band", at: [2600, 900], q: 0.8 } },
      ...jingle(0.12, 0.8, 1.1),
    ],
  },
  goldenSeed: {
    note: "A tiny tick on the ground, and three clear bells that open like a flower: a golden seed.",
    level: -23,
    voices: 1,
    carries: true,
    source: [{ wave: "triangle", pitch: [900, 700], fall: 0.04, gain: 0.6 }, ...bell(988, 0.12, 0.5, 0.7), ...bell(1319, 0.24, 0.6, 0.8), ...bell(1976, 0.38, 0.9, 0.8)],
  },
});
