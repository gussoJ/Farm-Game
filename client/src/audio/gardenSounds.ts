import type { Sound } from "./sounds";
import type { Layer } from "./synth";

/** A soft round note, like a wooden marimba bar. */
const note = (pitch: number, at: number, fall = 0.3, gain = 1): readonly Layer[] => [
  { wave: "triangle", pitch, at, gain, fall, attack: 0.004 },
  { wave: "sine", pitch: pitch * 4, at, gain: gain * 0.12, fall: 0.05 },
];

/** A small bell: clean tones, the higher ones dying first. */
const bell = (pitch: number, at: number, fall = 0.5, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch, at, gain, fall },
  { wave: "sine", pitch: pitch * 2.76, at, gain: gain * 0.3, fall: fall * 0.4 },
];

const knock = (pitch: number, at: number, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch: [pitch * 1.3, pitch], at, gain, fall: 0.07 },
  { wave: "noise", at, gain: gain * 0.5, fall: 0.03, filter: { type: "band", at: pitch * 6, q: 1 } },
];

const rustle = (at: number, gain: number): Layer => ({ wave: "noise", at, gain, fall: 0.03, filter: { type: "band", at: 2600, q: 0.9 }, scatter: { count: 6, over: 0.18, spread: 0.4 } });

/** The sounds of soil, compost, defensive plants, finds and surprises at picking. */
const named = <Name extends string>(table: Readonly<Record<Name, Sound>>) => table;

export const GARDEN_SOUNDS = named({
  composted: {
    note: "An armful dropped on the heap: a soft wet thump and some rustling.",
    level: -28,
    source: [
      { wave: "sine", pitch: [180, 70], fall: 0.18, gain: 0.9 },
      { wave: "noise", fall: 0.16, gain: 0.8, filter: { type: "low", at: 600 } },
      rustle(0.03, 0.4),
    ],
  },
  fed: {
    note: "Compost tipped onto a tile: crumbs pattering down.",
    level: -29,
    source: [
      { wave: "noise", fall: 0.1, gain: 0.6, filter: { type: "low", at: 900 } },
      { wave: "noise", at: 0.02, fall: 0.025, gain: 0.5, filter: { type: "band", at: 1500, q: 1 }, scatter: { count: 12, over: 0.3, spread: 0.5 } },
    ],
  },
  sown: {
    note: "A thorn seed pushed into hard ground: a firm pat.",
    level: -31,
    source: [...knock(150, 0, 0.8), { wave: "noise", at: 0.03, fall: 0.025, gain: 0.4, filter: { type: "band", at: 2000, q: 1 }, scatter: { count: 6, over: 0.12, spread: 0.5 } }],
  },
  uprooted: {
    note: "A plant pulled up whole: a rising tug and loose leaves.",
    level: -31,
    source: [{ wave: "sine", pitch: [120, 380], fall: 0.16, gain: 0.8 }, { wave: "noise", fall: 0.08, gain: 0.5, filter: { type: "low", at: 1100 } }, rustle(0.05, 0.45)],
  },
  pricked: {
    note: "A thorn goes in: a sharp tick, then a squelch.",
    level: -30,
    source: [
      { wave: "noise", fall: 0.012, gain: 0.8, filter: { type: "high", at: 4000 } },
      { wave: "sine", pitch: [1900, 1400], fall: 0.03, gain: 0.4 },
      { wave: "sine", pitch: [300, 160], at: 0.03, fall: 0.09, gain: 0.7, vibrato: { hertz: 30, depth: 0.06 } },
    ],
  },
  puffed: {
    note: "A puffball bursts: a fat soft pop, then a hiss of spores settling.",
    level: -24,
    source: [
      { wave: "sine", pitch: [220, 60], fall: 0.12, gain: 1 },
      { wave: "noise", fall: 0.1, gain: 0.9, filter: { type: "low", at: 700 } },
      { wave: "noise", at: 0.04, attack: 0.05, hold: 0.2, fall: 0.6, gain: 0.35, filter: { type: "band", at: [5000, 2500], q: 0.7 } },
    ],
  },
  foundBranch: {
    note: "A good stick picked up: two knocks of wood.",
    level: -27,
    source: [...knock(320, 0), ...knock(420, 0.09, 0.8)],
  },
  foundMushrooms: {
    note: "Mushrooms eaten: a soft munch and a warm rising chord, health coming back.",
    level: -26,
    source: [{ wave: "noise", fall: 0.05, gain: 0.5, filter: { type: "low", at: 1400 }, scatter: { count: 3, over: 0.2 } }, ...note(392, 0.1, 0.4, 0.6), ...note(494, 0.16, 0.4, 0.6), ...note(587, 0.22, 0.5, 0.6)],
  },
  pocketed: {
    note: "A mushroom slipped into a pocket: a small round pluck and the rub of cloth.",
    level: -30,
    source: [{ wave: "sine", pitch: [260, 520], fall: 0.09, gain: 0.9 }, { wave: "noise", at: 0.05, attack: 0.02, fall: 0.09, gain: 0.35, filter: { type: "band", at: [1800, 900], q: 0.8 } }, ...note(659, 0.08, 0.16, 0.35)],
  },
  tossed: {
    note: "A mushroom thrown underarm: a soft whup of air, and half a second later it plops down in the grass.",
    level: -30,
    source: [
      { wave: "noise", attack: 0.04, hold: 0.03, fall: 0.16, gain: 0.7, filter: { type: "band", at: [420, 1300, 700], q: 1 } },
      { wave: "sine", pitch: [180, 90], at: 0.5, fall: 0.09, gain: 0.8 },
      { wave: "noise", at: 0.5, fall: 0.06, gain: 0.5, filter: { type: "low", at: 1100 } },
    ],
  },
  foundCrate: {
    note: "A lost crate pried open: a creak, a clack, seeds rattling.",
    level: -30,
    source: [
      { wave: "saw", pitch: [180, 260, 210], fall: 0.18, gain: 0.25, filter: { type: "band", at: 900, q: 3 } },
      ...knock(260, 0.17),
      { wave: "noise", at: 0.22, fall: 0.02, gain: 0.4, filter: { type: "band", at: 3500, q: 1 }, scatter: { count: 10, over: 0.25, spread: 0.4 } },
    ],
  },
  pickFine: {
    note: "A good or golden crop picked: a light sparkle over the usual pop.",
    level: -31,
    source: [...bell(1760, 0.05, 0.3, 0.5), ...bell(2350, 0.11, 0.3, 0.4)],
  },
  pickTwin: {
    note: "Two from one plant: the same happy note twice, quickly.",
    level: -27,
    source: [...note(988, 0.12, 0.2, 0.7), ...note(988, 0.24, 0.3, 0.7), ...note(1319, 0.34, 0.4, 0.6)],
  },
  pickGiant: {
    note: "A giant comes out of the ground: a deep, round bwomp.",
    level: -31,
    source: [{ wave: "sine", pitch: [70, 140, 55], fall: 0.4, gain: 1 }, { wave: "noise", fall: 0.2, gain: 0.6, filter: { type: "low", at: 400 } }, ...note(330, 0.2, 0.4, 0.4)],
  },
  pickGolden: {
    note: "A golden one: a run of little bells, climbing.",
    level: -24,
    carries: true,
    source: [1319, 1568, 1976, 2637].flatMap((pitch, index) => bell(pitch, 0.08 + index * 0.07, 0.6, 0.6)),
  },
});
