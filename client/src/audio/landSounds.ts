import type { Sound } from "./sounds";
import type { Layer } from "./synth";

const note = (pitch: number, at: number, fall = 0.3, gain = 1): readonly Layer[] => [
  { wave: "triangle", pitch, at, gain, fall, attack: 0.004 },
  { wave: "sine", pitch: pitch * 4, at, gain: gain * 0.12, fall: 0.05 },
];
const bell = (pitch: number, at: number, fall = 0.5, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch, at, gain, fall },
  { wave: "sine", pitch: pitch * 2.76, at, gain: gain * 0.3, fall: fall * 0.4 },
];
const knock = (pitch: number, at: number, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch: [pitch * 1.3, pitch], at, gain, fall: 0.07 },
  { wave: "noise", at, gain: gain * 0.5, fall: 0.03, filter: { type: "band", at: pitch * 6, q: 1 } },
];
/** Paper or cloth: a short bright rustle. */
const rustle = (at: number, gain: number, over = 0.18): Layer => ({ wave: "noise", at, gain, fall: 0.03, filter: { type: "band", at: 3200, q: 0.8 }, scatter: { count: 6, over, spread: 0.4 } });

const named = <Name extends string>(table: Readonly<Record<Name, Sound>>) => table;

/** The sounds of land, gear, blueprints and what they do in a fight, special orders and what enemies leave. */
export const LAND_SOUNDS = named({
  boughtLand: {
    note: "Land bought: a gate swings wide and a rising fanfare of three bright notes.",
    level: -22,
    carries: true,
    source: [{ wave: "saw", pitch: [140, 210, 170], fall: 0.35, gain: 0.2, filter: { type: "band", at: 800, q: 3 } }, ...note(523, 0.2, 0.3, 0.7), ...note(659, 0.32, 0.3, 0.7), ...note(784, 0.44, 0.7, 0.8), ...bell(1568, 0.44, 0.8, 0.3)],
  },
  clearedTile: {
    note: "The last weeds of a tile torn out: a swish and a thump of earth.",
    level: -28,
    source: [{ wave: "noise", attack: 0.03, fall: 0.12, gain: 0.7, filter: { type: "band", at: [1200, 3800], q: 0.8 } }, { wave: "sine", pitch: [160, 70], at: 0.1, fall: 0.12, gain: 0.8 }, rustle(0.12, 0.35)],
  },
  clearedSeeds: {
    note: "Weeds out and seeds turn up in the soil: the swish, then a small glad two-note chime.",
    level: -26,
    source: [{ wave: "noise", attack: 0.03, fall: 0.12, gain: 0.6, filter: { type: "band", at: [1200, 3800], q: 0.8 } }, ...bell(1319, 0.14, 0.3, 0.6), ...bell(1760, 0.22, 0.45, 0.6)],
  },
  boughtBlueprint: {
    note: "A blueprint bought: paper unrolled with a crisp rustle, then a confident low-high note.",
    level: -27,
    source: [rustle(0, 0.5, 0.25), ...note(392, 0.22, 0.25, 0.7), ...note(587, 0.32, 0.4, 0.7)],
  },
  boughtGear: {
    note: "New gear: leather creaks and a buckle clicks shut.",
    level: -28,
    source: [{ wave: "saw", pitch: [110, 150, 120], fall: 0.25, gain: 0.25, filter: { type: "band", at: 700, q: 4 } }, ...knock(1800, 0.24, 0.5), ...note(880, 0.3, 0.3, 0.4)],
  },
  fitted: {
    note: "A blueprint fitted to a weapon or a thing: a ratchet of three clicks and a snap.",
    level: -29,
    source: [...[0, 0.05, 0.1].flatMap((at) => knock(1400, at, 0.5)), ...knock(900, 0.18, 0.8)],
  },
  wore: {
    note: "Gear put on: a soft cloth rustle and one click.",
    level: -30,
    source: [rustle(0, 0.4), ...knock(1600, 0.14, 0.5)],
  },
  madeKit: {
    note: "A glue trap or shell wall made at the bench: a gloopy squelch, or a hollow clack of shell.",
    level: -28,
    source: [{ wave: "sine", pitch: [220, 420, 180], fall: 0.18, gain: 0.6, vibrato: { hertz: 18, depth: 0.08 } }, ...knock(340, 0.16, 0.9), ...knock(260, 0.26, 0.7)],
  },
  chosenOrder: {
    note: "An order chosen for the day: a pen tick on paper.",
    level: -31,
    source: [{ wave: "noise", fall: 0.06, gain: 0.5, filter: { type: "band", at: [2500, 5000], q: 1.2 } }, ...note(660, 0.06, 0.15, 0.4)],
  },
  gifted: {
    note: "A customer's gift: a ribbon pulled and a sparkle of four little bells.",
    level: -25,
    carries: true,
    source: [rustle(0, 0.4, 0.12), ...[1047, 1319, 1568, 2093].flatMap((pitch, index) => bell(pitch, 0.12 + index * 0.08, 0.6, 0.55))],
  },
  glued: {
    note: "Something steps in a glue trap: a long sticky squelch, bending down.",
    level: -27,
    source: [{ wave: "sine", pitch: [300, 120], fall: 0.3, gain: 0.7, vibrato: { hertz: 24, depth: 0.1 } }, { wave: "noise", attack: 0.04, fall: 0.2, gain: 0.35, filter: { type: "low", at: 900 } }],
  },
  gainedSlime: {
    note: "Slime earned: a bright wet bloop up and over to the hands, and a shine.",
    level: -25,
    carries: true,
    source: [{ wave: "sine", pitch: [260, 720], fall: 0.12, gain: 0.8, vibrato: { hertz: 30, depth: 0.05 } }, ...bell(1760, 0.5, 0.4, 0.5)],
  },
  gainedFeathers: {
    note: "Feathers earned: a soft flutter and a shine.",
    level: -26,
    carries: true,
    source: [{ wave: "noise", attack: 0.02, fall: 0.06, gain: 0.5, filter: { type: "band", at: 2200, q: 1.5 }, scatter: { count: 5, over: 0.3, spread: 0.3 } }, ...bell(1976, 0.5, 0.4, 0.5)],
  },
  bleeding: {
    note: "A barbed bolt bites and holds: a short tearing rasp, then two drips.",
    level: -28,
    source: [{ wave: "noise", attack: 0.01, fall: 0.1, gain: 0.7, filter: { type: "band", at: [2600, 900], q: 2 } }, ...[0.14, 0.26].map((at): Layer => ({ wave: "sine", pitch: [1400, 600], at, fall: 0.06, gain: 0.45 }))],
  },
  tagged: {
    note: "An enemy marked for the partner: a quick rising whistle and a clear ding, like a target lit.",
    level: -28,
    source: [{ wave: "sine", pitch: [900, 1600], fall: 0.08, gain: 0.5 }, ...bell(1976, 0.07, 0.35, 0.7)],
  },
  stuck: {
    note: "A sticky shell clings on: a wet slap, then a fuse fizzing until it bursts.",
    level: -27,
    source: [{ wave: "sine", pitch: [420, 140], fall: 0.12, gain: 0.8, vibrato: { hertz: 22, depth: 0.08 } }, { wave: "noise", at: 0.08, attack: 0.05, hold: 0.35, fall: 0.2, gain: 0.25, filter: { type: "high", at: 4200 } }],
  },
  thrown: {
    note: "A spring stock kicks its farmer back: the boing of a big coiled spring and a scuff of boots.",
    level: -27,
    source: [{ wave: "sine", pitch: [160, 480, 240], fall: 0.3, gain: 0.7, vibrato: { hertz: 14, depth: 0.18 } }, { wave: "noise", at: 0.05, fall: 0.15, gain: 0.4, filter: { type: "low", at: 700 } }],
  },
  gainedShell: {
    note: "Shell earned: a hollow clack like a nutshell, and a shine.",
    level: -25,
    carries: true,
    source: [...knock(520, 0, 1), ...knock(700, 0.06, 0.6), ...bell(1568, 0.5, 0.4, 0.5)],
  },
});
