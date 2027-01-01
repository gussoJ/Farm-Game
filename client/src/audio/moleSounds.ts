import type { Loop, Sound } from "./sounds";
import type { Layer } from "./synth";

// The sounds of the mole: earth, claws, and a small nose.

/** Crumbs of soil landing. */
const crumbs = (at: number, count: number, over: number, gain: number): Layer => ({ wave: "noise", at, fall: 0.03, gain, filter: { type: "band", at: 1500, q: 1.3 }, scatter: { count, over, spread: 0.6 } });
/** A short high question through the nose. */
const mip = (at: number, pitch: number): Layer => ({ wave: "triangle", pitch: [pitch, pitch * 1.5], at, attack: 0.01, hold: 0.02, fall: 0.07, gain: 0.55 });
/** One stroke of a claw through soil. */
const claw = (at: number, pitch: number, gain: number): Layer => ({ wave: "noise", at, attack: 0.04, fall: 0.16, gain, filter: { type: "band", at: [pitch, pitch * 0.55], q: 1 } });

const named = <Name extends string, Kind extends Sound>(table: Readonly<Record<Name, Kind>>) => table;

export const MOLE_SOUNDS = named<"surfaced" | "gnawed" | "burrowed" | "moleKilled", Sound>({
  surfaced: {
    note: "The ground coughs up a heap of soil, crumbs patter down, and a small nose asks: mip, mip? It is up, inside the farm. Hit it.",
    level: -25,
    voices: 2,
    carries: true,
    source: [
      { wave: "sine", pitch: [70, 170], fall: 0.16, gain: 0.8 },
      { wave: "noise", attack: 0.01, fall: 0.22, gain: 1.1, filter: { type: "band", at: [400, 1100], q: 0.8 } },
      crumbs(0.1, 9, 0.3, 0.5),
      mip(0.42, 760),
      mip(0.58, 900),
    ],
  },
  gnawed: {
    note: "One big greedy crunch, like a carrot bitten in half. Too late.",
    level: -28,
    voices: 2,
    source: [
      { wave: "noise", fall: 0.05, gain: 1.2, filter: { type: "band", at: [2400, 1300], q: 1.1 } },
      { wave: "noise", at: 0.06, fall: 0.09, gain: 0.9, filter: { type: "band", at: [1500, 600], q: 0.9 } },
      { wave: "sine", pitch: [240, 110], fall: 0.12, gain: 0.6 },
    ],
  },
  burrowed: {
    note: "Four quick scoops and a soft plop of soil closing over it. It is on its way to the next one.",
    level: -29,
    voices: 2,
    source: [claw(0, 1300, 0.7), claw(0.08, 1150, 0.8), claw(0.16, 1000, 0.9), claw(0.24, 850, 1), { wave: "sine", pitch: [170, 70], at: 0.32, fall: 0.16, gain: 0.7 }],
  },
  moleKilled: {
    note: "A long squeak running out of air, and a heap of soil slumping flat.",
    level: -26,
    voices: 2,
    source: [
      { wave: "triangle", pitch: [1250, 900, 420], attack: 0.01, hold: 0.05, fall: 0.26, gain: 0.8, vibrato: { hertz: 14, depth: 0.05 } },
      { wave: "noise", at: 0.12, fall: 0.3, gain: 0.9, filter: { type: "band", at: [900, 300], q: 0.8 } },
      { wave: "sine", pitch: [150, 55], at: 0.14, fall: 0.25, gain: 0.7 },
    ],
  },
});

export const MOLE_LOOPS = named<"digging", Loop>({
  digging: {
    note: "Something under the soil, close by: claws in earth, left, right, left, right.",
    level: -32,
    seconds: 1.2,
    source: [0.02, 0.31, 0.61, 0.9].flatMap((at, index): readonly Layer[] => [
      claw(at, index % 2 ? 620 : 780, index % 2 ? 0.8 : 1),
      { wave: "sine", pitch: [85, 60], at: at + 0.03, attack: 0.02, fall: 0.13, gain: 0.6 },
    ]),
  },
});
