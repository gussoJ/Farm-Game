import type { Sound } from "./sounds";
import type { Layer } from "./synth";

// The sounds of phase 2: beetles, spitters, the two elites, the blunderbuss and the new moves.

/** A hard shell knocked: a short low tone and a click. */
const shellKnock = (pitch: number, at: number, gain = 1): readonly Layer[] => [
  { wave: "triangle", pitch: [pitch * 1.4, pitch], at, gain, fall: 0.09 },
  { wave: "noise", at, gain: gain * 0.6, fall: 0.03, filter: { type: "band", at: pitch * 8, q: 1.4 } },
];

/** A small bright bell, for anything that glints. */
const chime = (pitch: number, at: number, fall: number, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch, at, gain, fall },
  { wave: "sine", pitch: pitch * 2.76, at, gain: gain * 0.3, fall: fall * 0.5 },
];

/** One scrape of a foot on dry soil. */
const paw = (at: number, gain: number): Layer => ({ wave: "noise", at, attack: 0.03, fall: 0.12, gain, filter: { type: "band", at: [1800, 700], q: 1.1 } });

/** One "chak" of a magpie: a dry rattle through a hard beak. */
const chak = (at: number, gain = 1): readonly Layer[] => [
  { wave: "saw", pitch: [1250, 1050], at, attack: 0.005, fall: 0.07, gain, filter: { type: "band", at: 2300, q: 2 }, vibrato: { hertz: 90, depth: 0.12 } },
  { wave: "noise", at, fall: 0.05, gain: gain * 0.8, filter: { type: "band", at: 3200, q: 1.5 } },
];

/** Checks a table without losing the names in it. */
const named = <Name extends string>(table: Readonly<Record<Name, Sound>>) => table;

export const COMBAT_SOUNDS = named({
  // --- The beetle ---
  scrape: {
    note: "A bull pawing the ground: three dry scrapes and a low snort. It is about to charge, and it is aiming at you.",
    level: -27,
    voices: 2,
    source: [paw(0, 1), paw(0.22, 0.9), paw(0.44, 1.1), { wave: "noise", at: 0.58, attack: 0.04, fall: 0.22, gain: 0.8, filter: { type: "low", at: [500, 220] } }, { wave: "saw", pitch: [90, 70], at: 0.58, attack: 0.03, fall: 0.2, gain: 0.25, filter: { type: "low", at: 400 } }],
  },
  charge: {
    note: "A heavy rumble rushing by, like a runaway wheelbarrow full of rocks.",
    level: -25,
    voices: 2,
    source: [
      { wave: "noise", attack: 0.08, hold: 0.5, fall: 0.3, gain: 1, filter: { type: "low", at: [300, 700], q: 0.8 } },
      { wave: "sine", pitch: [60, 75], attack: 0.08, hold: 0.5, fall: 0.3, gain: 0.6, vibrato: { hertz: 11, depth: 0.15 } },
    ],
  },
  crashed: {
    note: "A big wooden whump, then a silly wobbling boing: it ran into the fence and sees stars.",
    level: -26.5,
    voices: 2,
    source: [
      { wave: "sine", pitch: [140, 50], fall: 0.25, gain: 1 },
      { wave: "noise", fall: 0.2, gain: 0.9, filter: { type: "band", at: [900, 300], q: 0.8 } },
      { wave: "triangle", pitch: [330, 520, 300, 480, 320], at: 0.12, attack: 0.01, fall: 0.6, gain: 0.45, vibrato: { hertz: 9, depth: 0.06 } },
    ],
  },
  flipped: {
    note: "A hollow bonk as it lands on its back, then a quick busy chitter of legs waving in the air.",
    level: -30.5,
    voices: 2,
    source: [...shellKnock(180, 0, 1), { wave: "noise", at: 0.12, fall: 0.03, gain: 0.5, filter: { type: "band", at: 2600, q: 2 }, scatter: { count: 14, over: 0.7, spread: 0.3 } }],
  },
  raise: {
    note: "A slow creak like an old cellar door, rising: the shell is going up. Get out of the ring.",
    level: -27,
    voices: 2,
    source: [
      { wave: "saw", pitch: [80, 120, 190], attack: 0.2, hold: 0.4, fall: 0.15, filter: { type: "band", at: [450, 1100], q: 3 }, vibrato: { hertz: 17, depth: 0.1 } },
      { wave: "noise", attack: 0.3, hold: 0.3, fall: 0.15, gain: 0.25, filter: { type: "band", at: [500, 1200], q: 2 } },
    ],
  },
  slammed: {
    note: "A deep earth-shaking thump with soil pattering down after it.",
    level: -30,
    voices: 2,
    source: [
      { wave: "sine", pitch: [110, 38], fall: 0.45, gain: 0.7 },
      { wave: "noise", fall: 0.3, gain: 0.9, filter: { type: "low", at: [800, 200] } },
      { wave: "noise", at: 0.1, fall: 0.03, gain: 0.35, filter: { type: "band", at: 1600, q: 1.3 }, scatter: { count: 10, over: 0.4, spread: 0.6 } },
    ],
  },
  opened: {
    note: "A soft squishy pop and a little rising note: its soft back is open. Hit it now.",
    level: -29,
    voices: 2,
    source: [{ wave: "sine", pitch: [300, 700], fall: 0.1, gain: 0.8 }, ...chime(880, 0.08, 0.25, 0.6), ...chime(1175, 0.16, 0.3, 0.5)],
  },
  clink: {
    note: "A tiny tink off a hard shell. It did nothing, aim somewhere else.",
    level: -31,
    voices: 4,
    source: [...chime(2350, 0, 0.12, 1), { wave: "noise", fall: 0.02, gain: 0.5, filter: { type: "high", at: 4000 } }],
  },
  crossed: {
    note: "Two weapons at once on one pest: tick-tock on two wooden bars, a fifth apart, quick as a high five. On top of the hit.",
    level: -27,
    voices: 1,
    source: [...chime(784, 0, 0.1, 0.8), ...chime(1175, 0.07, 0.22, 1), { wave: "noise", at: 0.07, fall: 0.02, gain: 0.35, filter: { type: "high", at: 3500 } }],
  },
  weakHit: {
    note: "A juicy crunch with a bright bell on top: right in the weak spot.",
    level: -24,
    voices: 3,
    source: [
      { wave: "noise", fall: 0.12, gain: 1.1, filter: { type: "band", at: [2200, 700], q: 0.9 } },
      { wave: "sine", pitch: [300, 140], fall: 0.12, gain: 0.5 },
      ...chime(1319, 0.02, 0.35, 0.7),
      ...chime(1760, 0.06, 0.3, 0.45),
    ],
  },
  staggered: {
    note: "One squeak like a stepped-on rubber toy, then a dizzy downward warble, like a cartoon bird circling a sore head. It is wide open.",
    level: -26,
    voices: 2,
    source: [
      { wave: "sine", pitch: [1300, 2500, 1700], attack: 0.006, hold: 0.03, fall: 0.07, gain: 1 },
      { wave: "triangle", pitch: [2600, 5000, 3400], attack: 0.006, hold: 0.03, fall: 0.05, gain: 0.2 },
      { wave: "triangle", pitch: [880, 660, 820, 600, 760, 520], at: 0.1, attack: 0.01, hold: 0.4, fall: 0.3, gain: 0.7, vibrato: { hertz: 7, depth: 0.04 } },
      ...chime(1568, 0.1, 0.2, 0.25),
    ],
  },
  beetleKilled: {
    note: "A crunchy crack of shell and a clatter of pieces landing. The big one is down.",
    level: -27,
    voices: 2,
    source: [
      { wave: "noise", fall: 0.2, gain: 1.2, filter: { type: "band", at: [2600, 600], q: 0.8 } },
      { wave: "sine", pitch: [200, 60], fall: 0.3, gain: 0.9 },
      ...shellKnock(260, 0.12, 0.6),
      { wave: "noise", at: 0.15, fall: 0.03, gain: 0.5, filter: { type: "band", at: 2000, q: 1.6 }, scatter: { count: 10, over: 0.4, spread: 0.6 } },
    ],
  },

  // --- The spitter ---
  swell: {
    note: "A rising gulp, like someone blowing up a balloon with their cheeks: a spit is coming.",
    level: -27,
    voices: 3,
    source: [
      { wave: "sine", pitch: [180, 420], attack: 0.3, hold: 0.35, fall: 0.12, gain: 1, vibrato: { hertz: 9, depth: 0.05 } },
      { wave: "noise", attack: 0.3, hold: 0.3, fall: 0.1, gain: 0.3, filter: { type: "band", at: [400, 1100], q: 2 } },
    ],
  },
  spat: {
    note: "A wet ptoo, and something flying off with a little whistle.",
    level: -26,
    voices: 3,
    source: [
      { wave: "noise", fall: 0.08, gain: 1.1, filter: { type: "band", at: [800, 2400], q: 1 } },
      { wave: "sine", pitch: [500, 220], fall: 0.08, gain: 0.6 },
      { wave: "sine", pitch: [1300, 900], at: 0.05, attack: 0.05, fall: 0.3, gain: 0.2 },
    ],
  },
  splashed: {
    note: "A thick green splat and a soft fizz on the ground. Don't stand in it.",
    level: -28,
    voices: 3,
    source: [
      { wave: "noise", fall: 0.18, gain: 1.2, filter: { type: "band", at: [1300, 400], q: 0.9 } },
      { wave: "sine", pitch: [260, 120], fall: 0.12, gain: 0.5 },
      { wave: "noise", at: 0.12, attack: 0.1, fall: 0.5, gain: 0.25, filter: { type: "band", at: 4200, q: 0.8 } },
    ],
  },
  spitterKilled: {
    note: "A squeaky balloon pop and a splash: its throat went first.",
    level: -27,
    voices: 2,
    source: [
      { wave: "sine", pitch: [700, 1400], fall: 0.08, gain: 0.8 },
      { wave: "noise", fall: 0.05, gain: 1, filter: { type: "high", at: 1800 } },
      { wave: "noise", at: 0.05, fall: 0.25, gain: 1, filter: { type: "band", at: [1200, 400], q: 0.9 } },
    ],
  },

  // --- Elites ---
  queenCall: {
    note: "A quick proud chatter, chak-chak-chak-chak: the Magpie Queen is here and has her eye on your crops.",
    level: -24,
    carries: true,
    source: [...chak(0), ...chak(0.11), ...chak(0.22), ...chak(0.33, 1.2)],
  },
  clods: {
    note: "Five dull lobs leaving the ground one after another, like clumps of soil kicked high.",
    level: -27,
    source: [0, 0.07, 0.14, 0.21, 0.28].map((at): Layer => ({ wave: "noise", at, fall: 0.1, gain: 1, filter: { type: "band", at: [700, 300], q: 1 } })),
  },

  // --- The farmer ---
  blunderbuss: {
    note: "A big fat boom from a hollow pumpkin, with seeds rattling out after it. Much bigger than everything else you hold.",
    level: -27,
    voices: 2,
    source: [
      { wave: "sine", pitch: [160, 45], fall: 0.4, gain: 1.1 },
      { wave: "noise", attack: 0.004, fall: 0.3, gain: 1.2, filter: { type: "band", at: [1600, 350], q: 0.7 } },
      { wave: "triangle", pitch: [420, 180], fall: 0.12, gain: 0.5 },
      { wave: "noise", at: 0.06, fall: 0.025, gain: 0.35, filter: { type: "band", at: 3000, q: 1.6 }, scatter: { count: 12, over: 0.3, spread: 0.5 } },
    ],
  },
  reloaded: {
    note: "A slow handful of seeds poured in and a wooden clack: ready again.",
    level: -30,
    source: [
      { wave: "noise", fall: 0.02, gain: 0.5, filter: { type: "band", at: 2600, q: 1.5 }, scatter: { count: 10, over: 0.4, spread: 0.4 } },
      ...shellKnock(240, 0.55, 0.9),
    ],
  },
  ricochet: {
    note: "A zing off a hard shell and away, like a stone skipping off a tin roof.",
    level: -28,
    voices: 3,
    source: [{ wave: "sine", pitch: [2600, 1700], fall: 0.25, gain: 0.8, vibrato: { hertz: 30, depth: 0.03 } }, ...chime(3100, 0, 0.08, 0.4)],
  },
  finish: {
    note: "A big boot whump and a springy cartoon boing. Funny, and it hits hard.",
    level: -27,
    voices: 2,
    source: [
      { wave: "sine", pitch: [180, 55], fall: 0.22, gain: 1.1 },
      { wave: "noise", fall: 0.12, gain: 0.9, filter: { type: "band", at: [1200, 400], q: 0.8 } },
      { wave: "triangle", pitch: [220, 660, 440, 600, 500], at: 0.06, attack: 0.01, fall: 0.5, gain: 0.5, vibrato: { hertz: 12, depth: 0.04 } },
    ],
  },
  perfectDodge: {
    note: "Time catches its breath: a soft reversed whoosh and a high shimmer. Your next shot is charged.",
    level: -24,
    voices: 1,
    source: [
      { wave: "noise", attack: 0.12, fall: 0.06, gain: 0.8, filter: { type: "band", at: [600, 3000], q: 1.2 } },
      ...chime(1568, 0.1, 0.6, 0.6),
      ...chime(2093, 0.14, 0.6, 0.45),
      ...chime(2637, 0.18, 0.6, 0.35),
    ],
  },
  chargedShot: {
    note: "The charged shot: the usual shot with a bright ring through it.",
    level: -24,
    voices: 2,
    source: [{ wave: "triangle", pitch: [700, 200], fall: 0.16 }, { wave: "noise", fall: 0.12, gain: 0.9, filter: { type: "band", at: [3000, 800], q: 0.8 } }, ...chime(1760, 0, 0.4, 0.6), ...chime(2637, 0.02, 0.3, 0.4)],
  },
});
