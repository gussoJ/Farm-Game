import type { Sound } from "./sounds";
import type { Layer } from "./synth";

// The Pink Wobbler: everything about it is soft rubber full of air.

/** Air pushed out through a rubber hole: a reedy voice that jumps up and slides down. */
const squeak = (pitch: number, at: number, fall: number, gain = 1): readonly Layer[] => [
  { wave: "saw", pitch: [pitch * 0.72, pitch, pitch * 1.06, pitch * 0.8], at, attack: 0.008, hold: fall * 0.35, fall, gain, filter: { type: "band", at: [pitch * 1.4, pitch * 2.2], q: 2.2 } },
  { wave: "triangle", pitch: [pitch * 0.72, pitch, pitch * 1.06, pitch * 0.8], at, attack: 0.008, hold: fall * 0.35, fall, gain: gain * 0.6 },
];

/** A rubber rod let go: a low note that shivers and dies. */
const boing = (pitch: number, at: number, fall: number, gain = 1): Layer => ({ wave: "triangle", pitch: [pitch * 1.25, pitch, pitch * 0.94], at, attack: 0.004, fall, gain, vibrato: { hertz: 19, depth: 0.16 } });

/** A small toy trumpet, two notes at a time. */
const toot = (pitch: number, at: number, hold: number, gain = 1): readonly Layer[] =>
  [1, 1.26].flatMap((part): readonly Layer[] => [
    { wave: "saw", pitch: [pitch * part * 0.97, pitch * part, pitch * part], at, attack: 0.012, hold, fall: 0.14, gain, filter: { type: "low", at: 2400, q: 0.9 } },
    { wave: "triangle", pitch: pitch * part, at, attack: 0.012, hold, fall: 0.18, gain: gain * 0.5 },
  ]);

/** A rubber chicken squeezed: a nasal voice that is pushed up, cracks, and sags as the air runs out. */
const squawk = (pitch: number, at: number, hold: number, fall: number, gain = 1): readonly Layer[] =>
  [{ at: 1250, q: 2.4, share: 1 }, { at: 2300, q: 3, share: 0.45 }].map(({ at: center, q, share }): Layer => ({
    ...{ wave: "saw", pitch: [pitch * 0.55, pitch, pitch * 1.12, pitch * 0.96, pitch * 0.7, pitch * 0.42], at, attack: 0.02, hold, fall },
    ...{ gain: gain * share, filter: { type: "band", at: center, q }, vibrato: { hertz: 27, depth: 0.045 } },
  }));

/** Checks a table without losing the names in it. */
const named = <Name extends string>(table: Readonly<Record<Name, Sound>>) => table;

export const TOY_SOUNDS = named({
  swung: {
    note: "A fat rubber rod whipped through the air: a soft whoosh with a wobble in it. Heard twice a second, so it stays under the hits.",
    level: -32,
    voices: 3,
    source: [
      { wave: "noise", attack: 0.05, hold: 0.03, fall: 0.15, gain: 1, filter: { type: "band", at: [500, 1500, 700], q: 1.1 } },
      { wave: "triangle", pitch: [120, 190, 105], attack: 0.03, hold: 0.04, fall: 0.2, gain: 0.55, vibrato: { hertz: 24, depth: 0.14 } },
    ],
  },
  squeak: {
    note: "A dog's toy stepped on. It plays on top of the slap of the hit, never instead of it.",
    level: -30,
    voices: 2,
    source: squeak(1050, 0.012, 0.11),
  },
  rareDropped: {
    note: "Ta-ta-taaa on a toy trumpet, and then the thing lands and boings: something ridiculous just fell out of a pest.",
    level: -22,
    voices: 1,
    carries: true,
    source: [
      ...toot(523, 0, 0.07, 0.8),
      ...toot(523, 0.14, 0.05, 0.8),
      ...toot(698, 0.27, 0.34),
      boing(165, 0.74, 0.7, 1.5),
      ...squeak(1250, 0.78, 0.09, 0.5),
    ],
  },
  crateDropped: {
    note: "A rubber chicken stepped on, twice: a short bwak and a long one that runs out of air, and a box lands on the grass.",
    level: -22,
    voices: 1,
    carries: true,
    source: [
      ...squawk(560, 0, 0.03, 0.08, 0.8),
      ...squawk(720, 0.17, 0.22, 0.5),
      { wave: "noise", at: 0.17, attack: 0.05, hold: 0.25, fall: 0.35, gain: 0.12, filter: { type: "high", at: 3200, q: 0.7 } },
      { wave: "sine", pitch: [150, 90], at: 0.62, fall: 0.1, gain: 0.3 },
      { wave: "noise", at: 0.62, fall: 0.05, gain: 0.2, filter: { type: "band", at: 900, q: 1 } },
    ],
  },
  whoopee: {
    note: "A whoopee cushion rolled over: a low fluttering raspberry that sags as the air runs out. Under the dodge, not over it.",
    level: -34,
    voices: 1,
    source: [
      { wave: "saw", pitch: [118, 142, 104, 92, 78, 60], attack: 0.012, hold: 0.2, fall: 0.3, gain: 1, filter: { type: "low", at: [1150, 760, 420], q: 1.6 }, vibrato: { hertz: 31, depth: 0.2 } },
      { wave: "saw", pitch: [178, 208, 160, 136, 118, 88], attack: 0.012, hold: 0.16, fall: 0.24, gain: 0.45, filter: { type: "band", at: [620, 480], q: 1.8 }, vibrato: { hertz: 26, depth: 0.24 } },
      { wave: "noise", attack: 0.02, hold: 0.16, fall: 0.2, gain: 0.12, filter: { type: "band", at: [900, 520], q: 0.9 } },
    ],
  },
  rareFound: {
    note: "Squeezed twice to see what it does: squeak, squeak, and a bright sparkle. It is yours.",
    level: -24,
    voices: 1,
    carries: true,
    source: [
      ...squeak(880, 0, 0.09),
      ...squeak(1320, 0.17, 0.14),
      { wave: "sine", pitch: 1568, at: 0.34, fall: 0.5, gain: 0.7 },
      { wave: "sine", pitch: 2093, at: 0.42, fall: 0.7, gain: 0.6 },
    ],
  },
});
