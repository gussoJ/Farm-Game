import { BLOATED_SOUNDS } from "./bloatedSounds";
import { COMBAT_SOUNDS } from "./combatSounds";
import { GARDEN_SOUNDS } from "./gardenSounds";
import { LAND_SOUNDS } from "./landSounds";
import { MOLE_LOOPS, MOLE_SOUNDS } from "./moleSounds";
import { RELOAD_SOUNDS } from "./reloadSounds";
import type { Layer } from "./synth";
import { THIEF_SOUNDS } from "./thiefSounds";
import { TOY_SOUNDS } from "./toySounds";

// Every sound in the game. To replace one with a recording, such as a Kenney file, put the file in
// client/public/assets/sounds and change that entry's `source` to its address, for example
//   source: "/assets/sounds/handleCoins.ogg",
// Its volume is matched to `level` by itself, so nothing else needs to change.

export interface Sound {
  /** How it should feel. Shown on the sound board. */
  readonly note: string;
  /** Loudness in decibels, as the ear hears it. 0 is the loudest there is, and 10 less sounds about half as loud. */
  readonly level: number;
  /** Most copies that may sound at once. */
  readonly voices?: number;
  /** Heard at full volume from anywhere on the farm, for things nobody may miss. */
  readonly carries?: boolean;
  /** Layers to generate it from, or the address of a file. */
  readonly source: readonly Layer[] | string;
}

export interface Loop extends Sound {
  /** Length of one round. Only for generated loops: a file loops at its own length. */
  readonly seconds: number;
}

/** Checks a table without losing the names in it. */
const named = <Name extends string, Entry extends Sound>(table: Readonly<Record<Name, Entry>>) => table;

/** Something struck that rings: a few clean tones, the higher ones dying first. */
const ring = (pitch: number, fall: number, at = 0, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch, at, gain, fall },
  { wave: "sine", pitch: pitch * 2, at, gain: gain * 0.35, fall: fall * 0.6 },
  { wave: "sine", pitch: pitch * 3.01, at, gain: gain * 0.14, fall: fall * 0.35 },
];

/** A soft round note, like a wooden marimba bar. */
const note = (pitch: number, at: number, fall = 0.3, gain = 1): readonly Layer[] => [
  { wave: "triangle", pitch, at, gain, fall, attack: 0.004 },
  { wave: "sine", pitch: pitch * 4, at, gain: gain * 0.12, fall: 0.05 },
];

/** A knuckle or tool on wood. */
const knock = (pitch: number, at: number, gain = 1): readonly Layer[] => [
  { wave: "sine", pitch: [pitch * 1.3, pitch], at, gain, fall: 0.07 },
  { wave: "triangle", pitch: pitch * 2.7, at, gain: gain * 0.3, fall: 0.04 },
  { wave: "noise", at, gain: gain * 0.5, fall: 0.025, filter: { type: "band", at: pitch * 6, q: 1 } },
];

/** One syllable of a rooster: a reedy voice through a small beak. */
const crow = (at: number, hold: number, fall: number, pitch: readonly number[]): readonly Layer[] => [
  { wave: "saw", pitch, at, attack: 0.025, hold, fall, filter: { type: "band", at: 1350, q: 1.4 }, vibrato: { hertz: 21, depth: 0.02 } },
  { wave: "saw", pitch, at, attack: 0.025, hold, fall, gain: 0.35, filter: { type: "band", at: 2600, q: 2 }, vibrato: { hertz: 21, depth: 0.02 } },
  { wave: "triangle", pitch, at, attack: 0.02, hold, fall, gain: 0.3, vibrato: { hertz: 21, depth: 0.02 } },
];

/** Two horn notes a third apart, as on an old delivery van. */
const toot = (at: number, hold: number): readonly Layer[] =>
  [349, 440].flatMap((pitch): readonly Layer[] => [
    { wave: "saw", pitch: [pitch * 0.97, pitch, pitch, pitch, pitch], at, attack: 0.02, hold, fall: 0.12, filter: { type: "low", at: 1500, q: 0.9 } },
    { wave: "triangle", pitch, at, attack: 0.02, hold, fall: 0.12, gain: 0.5 },
  ]);

/** One swell of hot fat. Several at uneven moments make the sizzle breathe. */
const hiss = (at: number, center: number, gain: number): Layer => ({
  wave: "noise",
  at,
  gain,
  attack: 0.5,
  hold: 0.5,
  fall: 1.6,
  filter: { type: "band", at: center, q: 0.6 },
});

/** One rough caw: a torn voice through a hard beak, falling at the end. */
const caw = (at: number, pitch: number, hold: number, gain = 1): readonly Layer[] => [
  { wave: "saw", pitch: [pitch * 0.86, pitch, pitch * 0.94, pitch * 0.72], at, attack: 0.02, hold, fall: 0.14, gain, filter: { type: "band", at: 1500, q: 1.3 }, vibrato: { hertz: 58, depth: 0.09 } },
  { wave: "noise", at, attack: 0.02, hold, fall: 0.12, gain: gain * 0.7, filter: { type: "band", at: [2100, 1500], q: 1.6 } },
];

/** One beat of a wing: a soft push of air. */
const flap = (at: number, gain: number): readonly Layer[] => [
  { wave: "noise", at, attack: 0.035, fall: 0.11, gain, filter: { type: "band", at: [900, 420], q: 0.8 } },
  { wave: "noise", at: at + 0.01, attack: 0.02, fall: 0.05, gain: gain * 0.3, filter: { type: "band", at: 2600, q: 0.7 } },
];

const chopStroke = (at: number, pitch: number, gain: number): readonly Layer[] => [
  ...knock(pitch, at, gain),
  { wave: "noise", at: at - 0.012, gain: gain * 0.35, fall: 0.03, filter: { type: "band", at: 3400, q: 0.8 } },
];

export const SOUNDS = named({
  ...COMBAT_SOUNDS,
  ...GARDEN_SOUNDS,
  ...LAND_SOUNDS,
  ...RELOAD_SOUNDS,
  ...THIEF_SOUNDS,
  ...TOY_SOUNDS,
  ...BLOATED_SOUNDS,
  ...MOLE_SOUNDS,
  // --- Farming ---
  planted: {
    note: "A seed pressed into loose soil: a soft pat, then crumbs.",
    level: -29,
    source: [
      { wave: "sine", pitch: [260, 120], fall: 0.13, gain: 0.7 },
      { wave: "noise", fall: 0.12, gain: 0.9, filter: { type: "low", at: 1200 } },
      { wave: "noise", at: 0.04, fall: 0.025, gain: 0.5, filter: { type: "band", at: 2000, q: 1 }, scatter: { count: 8, over: 0.14, spread: 0.5 } },
    ],
  },
  watered: {
    note: "A tip of the can: a light shower on soil with a few drops.",
    level: -28,
    source: [
      { wave: "noise", attack: 0.05, hold: 0.14, fall: 0.35, gain: 0.5, filter: { type: "band", at: [3000, 1700], q: 0.6 } },
      { wave: "noise", attack: 0.06, hold: 0.1, fall: 0.25, gain: 0.35, filter: { type: "low", at: 700 } },
      { wave: "sine", pitch: [620, 1250], at: 0.06, fall: 0.06, gain: 0.3, scatter: { count: 10, over: 0.4, spread: 0.6 } },
    ],
  },
  harvested: {
    note: "The best sound on the farm: a pop out of the ground and two happy notes.",
    level: -24,
    source: [
      { wave: "sine", pitch: [150, 620], fall: 0.13, gain: 1.1 },
      { wave: "noise", fall: 0.09, gain: 0.6, filter: { type: "low", at: 1300 } },
      { wave: "noise", at: 0.02, fall: 0.03, gain: 0.35, filter: { type: "band", at: 3200, q: 0.8 }, scatter: { count: 7, over: 0.12, spread: 0.4 } },
      ...note(659, 0.07, 0.22, 0.5),
      ...note(880, 0.15, 0.4, 0.55),
    ],
  },
  refilled: {
    note: "Well water glugging into the can, higher as it fills.",
    level: -26,
    source: [
      { wave: "noise", attack: 0.08, hold: 0.45, fall: 0.3, gain: 0.5, filter: { type: "band", at: [600, 1700], q: 1 } },
      ...[0, 1, 2, 3].map((part): Layer => {
        const pitch = 240 * 1.28 ** part;
        return { wave: "sine", pitch: [pitch, pitch * 1.9], at: part * 0.16, fall: 0.1, gain: 0.6, scatter: { count: 3, over: 0.16, spread: 0.2 } };
      }),
      { wave: "sine", pitch: [880, 1500], at: 0.78, fall: 0.1, gain: 0.45 },
    ],
  },
  eaten: {
    note: "Crunch, crunch, gone. A slug finished a crop, and it should sting a little.",
    level: -25,
    source: [
      ...[0, 0.17].map((at): Layer => ({ wave: "noise", at, fall: 0.035, filter: { type: "band", at: 1500, q: 1.2 }, scatter: { count: 9, over: 0.09, spread: 0.6 } })),
      { wave: "sine", pitch: [330, 110], at: 0.33, fall: 0.16, gain: 0.8 },
      { wave: "triangle", pitch: [392, 311], at: 0.36, attack: 0.02, fall: 0.4, gain: 0.45 },
    ],
  },

  // --- Fighting ---
  shot: {
    note: "A springy wooden thunk with a puff of air. A toy with a kick, not a gun.",
    level: -26,
    voices: 4,
    source: [
      { wave: "triangle", pitch: [640, 170], fall: 0.16 },
      { wave: "sine", pitch: [260, 95], fall: 0.12, gain: 0.5 },
      { wave: "noise", fall: 0.12, gain: 1.1, filter: { type: "band", at: [2800, 700], q: 0.8 } },
      { wave: "triangle", pitch: [980, 820], at: 0.004, fall: 0.06, gain: 0.3 },
    ],
  },
  empty: {
    note: "Two dry clicks. Nothing left to shoot.",
    level: -31,
    source: [
      { wave: "noise", fall: 0.03, filter: { type: "band", at: 1900, q: 2.5 } },
      { wave: "triangle", pitch: 260, fall: 0.04, gain: 0.5 },
      { wave: "noise", at: 0.075, fall: 0.04, filter: { type: "band", at: 1250, q: 2.5 } },
      { wave: "triangle", pitch: 190, at: 0.075, fall: 0.05, gain: 0.5 },
    ],
  },
  hit: {
    note: "A wet slap. It landed, and there is more slug to go.",
    level: -29,
    source: [
      { wave: "noise", fall: 0.12, gain: 1.2, filter: { type: "band", at: [1700, 600], q: 1 } },
      { wave: "sine", pitch: [330, 150], fall: 0.1, gain: 0.45 },
      { wave: "sine", pitch: [520, 980], at: 0.02, fall: 0.08, gain: 0.45 },
    ],
  },
  killed: {
    note: "A fat, squelchy pop with a few drips. Worth the ammo.",
    level: -24,
    source: [
      { wave: "sine", pitch: [260, 980], fall: 0.2 },
      { wave: "sine", pitch: [180, 80], fall: 0.16, gain: 0.35 },
      { wave: "noise", attack: 0.008, fall: 0.26, gain: 1.1, filter: { type: "band", at: [700, 2600], q: 1.2 } },
      { wave: "sine", pitch: [520, 1150], at: 0.09, fall: 0.07, gain: 0.5, scatter: { count: 8, over: 0.24, spread: 0.5 } },
    ],
  },
  downed: {
    note: "A thud and three sinking notes. Somebody needs help now.",
    level: -20,
    carries: true,
    source: [
      { wave: "sine", pitch: [150, 45], fall: 0.3, gain: 1.2 },
      { wave: "noise", fall: 0.18, gain: 0.6, filter: { type: "low", at: 600 } },
      ...note(440, 0.12, 0.35, 0.8),
      ...note(392, 0.3, 0.35, 0.8),
      { wave: "triangle", pitch: [311, 311, 294], at: 0.48, attack: 0.01, hold: 0.15, fall: 0.7, gain: 0.9, vibrato: { hertz: 5, depth: 0.02 } },
    ],
  },
  revived: {
    note: "Back on your feet: a warm run upward.",
    level: -21,
    carries: true,
    source: [
      { wave: "noise", attack: 0.2, fall: 0.3, gain: 0.12, filter: { type: "band", at: [700, 2600], q: 0.8 } },
      ...note(392, 0, 0.3, 0.8),
      ...note(523, 0.1, 0.3, 0.8),
      ...note(659, 0.2, 0.35, 0.8),
      ...note(784, 0.3, 0.8, 0.9),
      { wave: "triangle", pitch: 392, at: 0.3, attack: 0.02, fall: 0.8, gain: 0.5 },
    ],
  },

  // --- Weapons and buildings ---
  shotCrossbow: {
    note: "A string let go and a carrot whistling off. Sharper than the Seed Shooter.",
    level: -28,
    voices: 4,
    source: [
      { wave: "triangle", pitch: [196, 147], fall: 0.22, vibrato: { hertz: 34, depth: 0.05 } },
      { wave: "saw", pitch: [392, 294], fall: 0.09, gain: 0.35, filter: { type: "low", at: 2200 } },
      ...knock(260, 0, 0.45),
      { wave: "noise", at: 0.012, attack: 0.01, fall: 0.16, gain: 0.9, filter: { type: "band", at: [3400, 1500], q: 1.4 } },
    ],
  },
  shotMortar: {
    note: "A deep, hollow thoomp. Something heavy is on its way up.",
    level: -27,
    voices: 2,
    source: [
      { wave: "sine", pitch: [230, 85], fall: 0.34, gain: 0.5 },
      { wave: "triangle", pitch: [310, 130], fall: 0.16, gain: 0.7 },
      { wave: "noise", attack: 0.006, fall: 0.22, gain: 0.9, filter: { type: "band", at: [900, 300], q: 0.8 } },
      { wave: "sine", pitch: [420, 760], at: 0.07, attack: 0.05, fall: 0.3, gain: 0.16 },
    ],
  },
  burst: {
    note: "A ripe tomato hitting the ground from high up: splat, and bits raining down.",
    level: -27,
    source: [
      { wave: "sine", pitch: [230, 80], fall: 0.26, gain: 0.35 },
      { wave: "noise", fall: 0.24, gain: 1.2, filter: { type: "band", at: [1500, 420], q: 0.8 } },
      { wave: "sine", pitch: [300, 760], at: 0.015, fall: 0.12, gain: 0.5 },
      { wave: "noise", at: 0.06, fall: 0.03, gain: 0.6, filter: { type: "band", at: 1500, q: 1.6 }, scatter: { count: 12, over: 0.36, spread: 0.7 } },
    ],
  },
  // A farm may have dozens of turrets. Each of their sounds keeps so few copies that ten at once stay under one shot of a player's own.
  turretShot: {
    note: "A small dry pop from the scarecrow. It goes on all night, so it stays in the background.",
    level: -33,
    voices: 2,
    source: [
      { wave: "triangle", pitch: [880, 330], fall: 0.07 },
      { wave: "noise", fall: 0.05, gain: 0.7, filter: { type: "band", at: [2400, 1100], q: 1 } },
    ],
  },
  turretMortar: {
    note: "A short hollow thump from a barrel on a post. The players' mortar, smaller and further off.",
    level: -31,
    voices: 1,
    source: [
      { wave: "sine", pitch: [270, 115], fall: 0.2, gain: 0.5 },
      { wave: "triangle", pitch: [350, 160], fall: 0.1, gain: 0.6 },
      { wave: "noise", attack: 0.005, fall: 0.12, gain: 0.7, filter: { type: "band", at: [1000, 420], q: 0.8 } },
    ],
  },
  turretBolt: {
    note: "A string let go on a post: one short, dry twang. Sharper than the scarecrow's pop, softer than a crossbow in the hands.",
    level: -32,
    voices: 1,
    source: [
      { wave: "triangle", pitch: [262, 196], fall: 0.12, vibrato: { hertz: 34, depth: 0.05 } },
      ...knock(330, 0, 0.4),
      { wave: "noise", at: 0.01, attack: 0.008, fall: 0.08, gain: 0.6, filter: { type: "band", at: [3000, 1600], q: 1.4 } },
    ],
  },
  rattled: {
    note: "A wooden clapper swung hard: three dry clacks that send a crow off. Clear over a fight, never harsh.",
    level: -29,
    voices: 1,
    source: [...knock(620, 0), ...knock(700, 0.07, 0.9), ...knock(660, 0.14, 0.8)],
  },
  crafted: {
    note: "Three taps of a hammer, and it is ready: a bright step up.",
    level: -22,
    source: [
      ...knock(260, 0),
      ...knock(285, 0.13),
      ...knock(320, 0.26, 1.1),
      ...note(523, 0.4, 0.3, 0.7),
      ...note(784, 0.5, 0.3, 0.7),
      ...note(1047, 0.6, 0.8, 0.8),
      ...ring(2093, 0.5, 0.6, 0.12),
    ],
  },
  placed: {
    note: "Something solid set down in the grass, and pressed in once.",
    level: -28,
    source: [...knock(215, 0, 0.9), { wave: "noise", fall: 0.14, gain: 0.7, filter: { type: "low", at: 900 } }, ...knock(250, 0.12, 0.5), ...note(392, 0.1, 0.2, 0.3)],
  },
  pickedUp: {
    note: "The same thing pulled back out, with a little pop at the end.",
    level: -28,
    source: [
      { wave: "noise", attack: 0.05, fall: 0.1, gain: 0.7, filter: { type: "band", at: [700, 1700], q: 0.9 } },
      ...knock(190, 0.05, 0.7),
      { wave: "sine", pitch: [240, 560], at: 0.1, fall: 0.1, gain: 0.8 },
    ],
  },
  repaired: {
    note: "One seed knocked into a crack. Comes twice a second, so it is short and soft.",
    level: -31,
    source: [...knock(330, 0, 0.8), ...note(587, 0.03, 0.12, 0.4)],
  },
  broken: {
    note: "A wall gives way: a crack, a hollow crunch, and pieces rolling off. Look over there.",
    level: -23,
    carries: true,
    source: [
      { wave: "noise", fall: 0.05, gain: 1.2, filter: { type: "band", at: 2200, q: 0.8 } },
      { wave: "sine", pitch: [210, 85], at: 0.02, fall: 0.3, gain: 0.45 },
      { wave: "noise", at: 0.03, fall: 0.035, gain: 1, filter: { type: "band", at: 1000, q: 1.2 }, scatter: { count: 14, over: 0.3, spread: 0.8 } },
      ...knock(210, 0.3, 0.5),
      ...knock(180, 0.44, 0.35),
      ...knock(160, 0.55, 0.2),
    ],
  },
  sprinkled: {
    note: "The sprinkler wakes up: tick, tick, tick, with a fan of water behind it.",
    level: -30,
    voices: 2,
    source: [
      ...[0, 0.16, 0.32, 0.48].flatMap((at): readonly Layer[] => [
        { wave: "noise", at, fall: 0.02, gain: 0.7, filter: { type: "band", at: 2700, q: 2 } },
        { wave: "noise", at: at + 0.01, attack: 0.03, fall: 0.14, gain: 0.6, filter: { type: "band", at: [3600, 2200], q: 0.7 } },
      ]),
      { wave: "noise", at: 0.55, attack: 0.1, hold: 0.2, fall: 0.6, gain: 0.35, filter: { type: "band", at: [3000, 1800], q: 0.6 } },
      { wave: "sine", pitch: [700, 1300], at: 0.5, fall: 0.05, gain: 0.25, scatter: { count: 9, over: 0.7, spread: 0.6 } },
    ],
  },

  // --- Crows ---
  crowCall: {
    note: "Caw, caw. One is coming in over the fence, and this is the side it comes from.",
    level: -25,
    voices: 2,
    source: [...caw(0, 560, 0.13), ...caw(0.3, 520, 0.18)],
  },
  crowHit: {
    note: "A ruffle of feathers and one offended squawk. It will be back.",
    level: -26,
    source: [
      ...caw(0, 840, 0.03),
      { wave: "noise", fall: 0.05, gain: 0.8, filter: { type: "band", at: 1300, q: 0.9 }, scatter: { count: 7, over: 0.2, spread: 0.5 } },
    ],
  },
  crowKilled: {
    note: "A puff of feathers and a caw that runs out of air.",
    level: -24,
    source: [
      { wave: "sine", pitch: [240, 760], fall: 0.14, gain: 0.7 },
      { wave: "saw", pitch: [700, 620, 300], attack: 0.015, hold: 0.06, fall: 0.3, gain: 0.8, filter: { type: "band", at: [1500, 900], q: 1.3 }, vibrato: { hertz: 46, depth: 0.1 } },
      { wave: "noise", attack: 0.02, fall: 0.35, gain: 0.7, filter: { type: "band", at: [1800, 700], q: 0.7 } },
    ],
  },

  // --- Moving and pointing ---
  rolled: {
    note: "A tumble through grass: cloth, air, and feet landing.",
    level: -30,
    source: [
      { wave: "noise", attack: 0.07, hold: 0.04, fall: 0.18, gain: 0.9, filter: { type: "band", at: [600, 1500, 700], q: 0.7 } },
      { wave: "sine", pitch: [150, 80], at: 0.24, fall: 0.09, gain: 0.6 },
      { wave: "noise", at: 0.24, fall: 0.07, gain: 0.5, filter: { type: "low", at: 900 } },
    ],
  },
  pinged: {
    note: "Two clear drops, going up: look here.",
    level: -24,
    carries: true,
    voices: 2,
    source: [...ring(880, 0.25, 0, 0.8), ...ring(1175, 0.5, 0.11)],
  },
  pingedDanger: {
    note: "Three quick hard notes: I need you now. Lower than the stove alarm, so nobody mixes them up.",
    level: -20,
    carries: true,
    voices: 2,
    source: [0, 0.11, 0.22].flatMap((at, index): readonly Layer[] => [
      { wave: "triangle", pitch: index === 2 ? 740 : 587, at, attack: 0.004, hold: 0.04, fall: index === 2 ? 0.35 : 0.07 },
      { wave: "saw", pitch: index === 2 ? 370 : 294, at, attack: 0.004, hold: 0.04, fall: index === 2 ? 0.25 : 0.06, gain: 0.4, filter: { type: "low", at: 1600 } },
    ]),
  },

  // --- Walking ---
  stepGrass: {
    note: "A soft brush through grass. Felt more than heard.",
    level: -42,
    source: [
      { wave: "noise", attack: 0.02, fall: 0.13, gain: 0.8, filter: { type: "band", at: [1400, 2400], q: 0.5 } },
      { wave: "sine", pitch: [140, 75], fall: 0.07, gain: 0.3 },
    ],
  },
  stepSoil: {
    note: "A dull press into tilled soil.",
    level: -42,
    source: [
      { wave: "sine", pitch: [150, 70], fall: 0.09, gain: 0.5 },
      { wave: "noise", attack: 0.006, fall: 0.1, gain: 0.8, filter: { type: "low", at: 650 } },
      { wave: "noise", at: 0.02, fall: 0.02, gain: 0.3, filter: { type: "band", at: 1400, q: 1 }, scatter: { count: 5, over: 0.07, spread: 0.5 } },
    ],
  },
  stepPath: {
    note: "A firmer tap on packed dirt, with a little grit.",
    level: -41,
    source: [
      { wave: "sine", pitch: [230, 110], fall: 0.06, gain: 0.55 },
      { wave: "noise", fall: 0.045, gain: 0.8, filter: { type: "band", at: 1300, q: 0.8 } },
      { wave: "noise", at: 0.015, fall: 0.014, gain: 0.45, filter: { type: "band", at: 3000, q: 1 }, scatter: { count: 7, over: 0.07, spread: 0.4 } },
    ],
  },

  // --- Buttons and company ---
  hover: {
    note: "Barely there: a fingertip on wood.",
    level: -44,
    voices: 2,
    source: [
      { wave: "triangle", pitch: 740, fall: 0.04 },
      { wave: "noise", fall: 0.012, gain: 0.4, filter: { type: "band", at: 2200, q: 1 } },
    ],
  },
  press: {
    note: "A wooden key going down.",
    level: -33,
    voices: 2,
    source: [...knock(330, 0), { wave: "triangle", pitch: [620, 520], fall: 0.07, gain: 0.35 }],
  },
  ready: {
    note: "Two sure notes: I am in.",
    level: -27,
    source: [...note(523, 0, 0.25), ...note(784, 0.11, 0.5), ...ring(1568, 0.4, 0.11, 0.12)],
  },
  partnerJoined: {
    note: "Two knocks at the gate and a bright hello.",
    level: -26,
    source: [...knock(210, 0), ...knock(225, 0.14), ...note(587, 0.34, 0.3, 0.8), ...note(880, 0.46, 0.6, 0.8)],
  },
  partnerLeft: {
    note: "The gate latch, and the same two notes going down.",
    level: -28,
    source: [...note(880, 0, 0.3, 0.7), ...note(587, 0.13, 0.5, 0.8), ...knock(170, 0.4, 0.9)],
  },

  // --- Time of day. The names match the phases. ---
  morning: {
    note: "A rooster somewhere behind the barn.",
    level: -26,
    voices: 1,
    source: [
      ...crow(0, 0.05, 0.1, [520, 720, 640]),
      ...crow(0.19, 0.02, 0.08, [600, 660]),
      ...crow(0.32, 0.09, 0.14, [680, 900, 800]),
      ...crow(0.6, 0.42, 0.55, [760, 1010, 1000, 960, 820, 600, 480]),
    ],
  },
  dusk: {
    note: "One soft bell across the fields, and its echo. Time to head back.",
    level: -26,
    voices: 1,
    source: [1, 0.35].flatMap((gain, strike): readonly Layer[] => [
      ...ring(392, 2.6, strike * 1.3, gain),
      { wave: "sine", pitch: 196, at: strike * 1.3, attack: 0.02, fall: 3, gain: gain * 0.5 },
      { wave: "sine", pitch: 466, at: strike * 1.3, fall: 1.6, gain: gain * 0.3 },
      { wave: "noise", at: strike * 1.3, fall: 0.03, gain: gain * 0.2, filter: { type: "band", at: 1200, q: 1 } },
    ]),
  },
  bellRung: {
    note: "A small iron bell on the well, struck twice. The evening starts now.",
    level: -21,
    voices: 1,
    carries: true,
    // Iron rings out of tune with itself: partials at odd ratios, the clang dying first.
    source: [0, 0.32].flatMap((at, strike): readonly Layer[] => [
      ...ring(880, 1.4, at, strike ? 0.8 : 1),
      { wave: "sine", pitch: 880 * 2.76, at, fall: 0.5, gain: 0.22 },
      { wave: "sine", pitch: 880 * 5.4, at, fall: 0.18, gain: 0.1 },
      { wave: "noise", at, fall: 0.02, gain: 0.35, filter: { type: "band", at: 3200, q: 1.2 } },
    ]),
  },
  night: {
    note: "Two low notes rubbing against each other. Something is in the grass.",
    level: -24,
    voices: 1,
    source: [
      { wave: "sine", pitch: [110, 42], fall: 0.7, gain: 1 },
      ...[98, 103.8, 196, 207.7].map((pitch): Layer => ({
        wave: "saw", pitch: [pitch, pitch, pitch * 0.94], attack: 0.5, hold: 0.3, fall: 2, gain: 0.4, filter: { type: "low", at: [350, 1300, 300], q: 1 },
      })),
      ...[622, 659].map((pitch): Layer => ({
        wave: "triangle", pitch: [pitch, pitch, pitch * 0.94], at: 0.35, attack: 0.5, hold: 0.1, fall: 1.4, gain: 0.16, vibrato: { hertz: 6, depth: 0.02 },
      })),
    ],
  },

  // --- Kitchen and money ---
  done: {
    note: "The bell on a kitchen counter. Come and get it.",
    level: -22,
    carries: true,
    source: [...ring(1319, 1.1), ...ring(1323, 1.1, 0, 0.5), { wave: "noise", fall: 0.012, gain: 0.3, filter: { type: "band", at: 2600, q: 1 } }],
  },
  burnt: {
    note: "A sad poof of smoke, and a note that gives up.",
    level: -23,
    carries: true,
    source: [
      { wave: "noise", attack: 0.025, hold: 0.05, fall: 0.6, filter: { type: "low", at: [2200, 900, 250], q: 0.8 } },
      { wave: "sine", pitch: [210, 55], fall: 0.3, gain: 0.9 },
      { wave: "triangle", pitch: [370, 349, 233], at: 0.12, attack: 0.02, hold: 0.1, fall: 0.5, gain: 0.45 },
    ],
  },
  delivered: {
    note: "A dish set down in the crate: wood, china, done.",
    level: -25,
    source: [
      ...knock(150, 0, 1.2),
      ...ring(1480, 0.16, 0.03, 0.3),
      ...note(523, 0.09, 0.25, 0.6),
      ...note(659, 0.18, 0.45, 0.7),
    ],
  },
  vanArrived: {
    note: "Toot, toot: a friendly old van at the gate.",
    level: -20,
    carries: true,
    voices: 1,
    source: [...toot(0, 0.07), ...toot(0.24, 0.3)],
  },
  coins: {
    note: "A short run of coins into the till, climbing with the number.",
    level: -27,
    source: [1047, 1175, 1319, 1397, 1568, 1760, 1976, 2093].flatMap((pitch, index) =>
      ring(pitch, index === 7 ? 0.4 : 0.14, index * 0.075 + (index % 2) * 0.012, 0.7 + (index % 3) * 0.12),
    ),
  },
  chopped: {
    note: "One last firm chop, and everything scraped into the bowl.",
    level: -28,
    source: [
      ...chopStroke(0.015, 290, 0.8),
      { wave: "noise", at: 0.12, attack: 0.08, fall: 0.16, gain: 0.35, filter: { type: "band", at: [1800, 3000], q: 1 } },
      ...knock(420, 0.3, 0.4),
    ],
  },
  cooking: {
    note: "The pan lands on the stove and the fat wakes up.",
    level: -25,
    source: [
      ...knock(190, 0, 0.9),
      ...ring(740, 0.2, 0.004, 0.35),
      { wave: "noise", at: 0.05, attack: 0.04, hold: 0.05, fall: 0.9, gain: 0.8, filter: { type: "band", at: [4200, 3200], q: 0.7 } },
      { wave: "noise", at: 0.1, fall: 0.012, gain: 0.9, filter: { type: "band", at: 2800, q: 1.5 }, scatter: { count: 14, over: 0.6, spread: 0.6 } },
    ],
  },
  taken: {
    note: "A warm dish lifted off in time. Relief.",
    level: -27,
    source: [...ring(988, 0.22, 0, 0.5), ...knock(240, 0.01, 0.5), ...note(659, 0.07, 0.25, 0.6), ...note(784, 0.16, 0.4, 0.6)],
  },
  vanLeft: {
    note: "The van coughs, pulls away and is gone down the lane.",
    level: -27,
    voices: 1,
    source: [
      { wave: "saw", pitch: [88, 104, 128, 100, 118, 134], attack: 0.1, hold: 0.5, fall: 1.4, filter: { type: "band", at: [420, 620, 300], q: 0.8 }, vibrato: { hertz: 13, depth: 0.04 } },
      { wave: "noise", attack: 0.15, hold: 0.4, fall: 1.3, gain: 0.35, filter: { type: "band", at: [500, 700, 350], q: 0.7 } },
    ],
  },
  celebration: {
    note: "The tip or the streak came in: a quick run up, a chord, and glitter.",
    level: -21,
    voices: 1,
    source: [
      ...note(523, 0, 0.25, 0.7),
      ...note(659, 0.08, 0.25, 0.7),
      ...note(784, 0.16, 0.25, 0.7),
      ...[523, 659, 784, 1047].flatMap((pitch) => note(pitch, 0.26, 1, 0.55)),
      { wave: "sine", pitch: 2093, at: 0.28, fall: 0.14, gain: 0.14, scatter: { count: 14, over: 0.7, spread: 0.6 } },
    ],
  },
  bought: {
    note: "A paper packet shaken once, and a coin on the counter.",
    level: -28,
    source: [
      { wave: "noise", fall: 0.03, gain: 0.8, filter: { type: "band", at: 3000, q: 0.9 }, scatter: { count: 16, over: 0.2, spread: 0.5 } },
      ...ring(1175, 0.25, 0.2, 0.5),
      ...ring(1568, 0.4, 0.27, 0.5),
    ],
  },
  boughtTech: {
    note: "Something big for the farm: coins on the counter, and a proud chord.",
    level: -23,
    voices: 2,
    source: [
      ...ring(1175, 0.2, 0, 0.5),
      ...ring(1568, 0.25, 0.08, 0.5),
      ...knock(180, 0.16, 0.7),
      ...[392, 523, 659].flatMap((pitch, index) => note(pitch, 0.22 + index * 0.05, 0.7, 0.6)),
      ...note(1047, 0.42, 0.8, 0.5),
    ],
  },
  switched: {
    note: "Something wooden taken off its hook.",
    level: -36,
    voices: 2,
    source: [...knock(440, 0, 0.6), ...knock(262, 0.045, 0.5)],
  },
  bitten: {
    note: "A dull bump and a short drop. Ouch, but nobody is hurt.",
    level: -30,
    voices: 1,
    source: [...knock(147, 0), { wave: "triangle", pitch: [392, 208], fall: 0.16, gain: 0.8 }, ...note(156, 0.03, 0.18, 0.5)],
  },

  // --- Attacks, waves and running ---
  windup: {
    note: "A slow wet creak, rising: something is gathering itself. Leave its lane now.",
    level: -27,
    voices: 3,
    source: [
      { wave: "saw", pitch: [70, 95, 150], attack: 0.15, hold: 0.35, fall: 0.15, filter: { type: "band", at: [500, 900], q: 2.5 }, vibrato: { hertz: 13, depth: 0.08 } },
      { wave: "noise", attack: 0.2, hold: 0.3, fall: 0.12, gain: 0.35, filter: { type: "band", at: [600, 1300], q: 1.5 } },
    ],
  },
  lunged: {
    note: "A wet whoosh forward that ends in a slap on the soil.",
    level: -29,
    voices: 3,
    source: [
      { wave: "noise", attack: 0.06, fall: 0.18, filter: { type: "band", at: [500, 1800], q: 0.9 } },
      { wave: "noise", at: 0.28, fall: 0.1, gain: 1.1, filter: { type: "band", at: [1400, 500], q: 1 } },
      { wave: "sine", pitch: [220, 90], at: 0.28, fall: 0.1, gain: 0.5 },
    ],
  },
  interrupted: {
    note: "A soft bonk and a squelch: knocked clean out of its windup.",
    level: -28,
    source: [...knock(196, 0, 0.8), { wave: "noise", at: 0.04, fall: 0.12, gain: 0.8, filter: { type: "band", at: [1200, 500], q: 1.1 } }],
  },
  thrownOff: {
    note: "A cork out of a bottle and a puff of air: the ring over a crop bursts, and the thief is off it.",
    level: -25,
    voices: 3,
    source: [
      { wave: "sine", pitch: [1150, 300], fall: 0.09, gain: 1 },
      { wave: "noise", fall: 0.03, gain: 0.6, filter: { type: "band", at: 2600, q: 1.2 } },
      { wave: "noise", at: 0.05, attack: 0.02, fall: 0.2, gain: 0.5, filter: { type: "band", at: [1000, 400], q: 0.8 } },
    ],
  },
  marked: {
    note: "One sharp, high caw from a bird hanging still: that crop is mine.",
    level: -23,
    voices: 2,
    source: caw(0, 760, 0.24),
  },
  dived: {
    note: "A falling whistle of air, fast. Out of the ring.",
    level: -26,
    voices: 2,
    source: [
      { wave: "sine", pitch: [1900, 700], attack: 0.03, hold: 0.12, fall: 0.15, gain: 0.5 },
      { wave: "noise", attack: 0.05, hold: 0.1, fall: 0.15, filter: { type: "band", at: [3000, 900], q: 2 } },
    ],
  },
  stole: {
    note: "A rip of leaves and a pleased little caw. It has one of yours.",
    level: -24,
    voices: 2,
    source: [
      { wave: "noise", fall: 0.1, gain: 1.1, filter: { type: "band", at: [2400, 900], q: 0.9 } },
      ...caw(0.12, 640, 0.08, 0.8),
    ],
  },
  dropped: {
    note: "Got it back: a bump and two bright notes going up.",
    level: -23,
    source: [...knock(220, 0, 0.7), ...note(784, 0.06, 0.2, 0.8), ...note(1175, 0.14, 0.4, 0.9)],
  },
  escaped: {
    note: "A caw, far off and fading. That crop is gone.",
    level: -31,
    source: [...caw(0, 520, 0.16, 0.8), ...note(311, 0.1, 0.5, 0.5)],
  },
  hurt: {
    note: "A hard thump and a sinking note. That one got you.",
    level: -26,
    voices: 1,
    source: [
      { wave: "sine", pitch: [180, 60], fall: 0.18, gain: 1.1 },
      { wave: "noise", fall: 0.1, gain: 0.8, filter: { type: "low", at: 1100 } },
      { wave: "triangle", pitch: [330, 220], at: 0.05, fall: 0.25, gain: 0.6 },
    ],
  },
  nightKind: {
    note: "Three low drum knocks: tonight is a night of its own.",
    level: -28,
    carries: true,
    source: [0, 0.22, 0.44].flatMap((at): readonly Layer[] => [...knock(98, at, 0.6), { wave: "sine", pitch: [90, 60], at, attack: 0.01, hold: 0.06, fall: 0.4 }]),
  },
  waveComing: {
    note: "One long low farm horn, from the side they come from. Get ready.",
    level: -21,
    carries: true,
    source: [
      { wave: "saw", pitch: [110, 131, 131, 123], attack: 0.15, hold: 0.7, fall: 0.4, filter: { type: "low", at: 900, q: 1.2 } },
      { wave: "triangle", pitch: [220, 262, 262, 247], attack: 0.15, hold: 0.7, fall: 0.4, gain: 0.4 },
    ],
  },
  waveCame: {
    note: "Two short horn blasts: they are here.",
    level: -22,
    carries: true,
    source: [0, 0.24].flatMap((at): readonly Layer[] => [
      { wave: "saw", pitch: 147, at, attack: 0.02, hold: 0.12, fall: 0.08, filter: { type: "low", at: 1100, q: 1.2 } },
      { wave: "triangle", pitch: 294, at, attack: 0.02, hold: 0.12, fall: 0.08, gain: 0.4 },
    ]),
  },
  stepSprint: {
    note: "A quick scuff under a running foot, laid over the usual step.",
    level: -38,
    voices: 2,
    source: [{ wave: "noise", attack: 0.01, fall: 0.08, filter: { type: "band", at: [1400, 700], q: 0.8 } }],
  },
  heartbeat: {
    note: "A low, soft heartbeat, lub-dub, felt more than heard: you are badly hurt.",
    level: -33,
    source: [0, 0.2].flatMap((at, beat): readonly Layer[] => [
      { wave: "sine", pitch: [90, 60], at, attack: 0.01, fall: 0.16, gain: beat ? 0.7 : 1 },
      { wave: "noise", at, fall: 0.06, gain: 0.25, filter: { type: "low", at: 180, q: 0.7 } },
    ]),
  },
  winded: {
    note: "A puff of breath out, then nothing: no running or rolling for a moment.",
    level: -30,
    source: [{ wave: "noise", attack: 0.03, hold: 0.08, fall: 0.25, filter: { type: "band", at: [1100, 700], q: 1.2 } }, ...note(220, 0.05, 0.25, 0.3)],
  },
});

export const LOOPS = named({
  ...MOLE_LOOPS,
  chop: {
    note: "A knife working steadily on a board, never quite even.",
    level: -30,
    seconds: 1.16,
    source: [...chopStroke(0.02, 300, 1), ...chopStroke(0.31, 285, 0.8), ...chopStroke(0.59, 310, 0.95), ...chopStroke(0.89, 290, 0.75)],
  },
  sizzle: {
    note: "A pan at work: a low hiss that breathes, with small spits.",
    level: -36,
    seconds: 4,
    source: [
      ...[0, 0.9, 1.7, 2.5, 3.2].map((at, index) => hiss(at, [4200, 3400, 4600, 3700, 4000][index] ?? 4000, 0.6)),
      { wave: "noise", fall: 0.012, gain: 1.2, filter: { type: "band", at: 3000, q: 1.5 }, scatter: { count: 90, over: 4, spread: 0.7 } },
      { wave: "sine", pitch: [240, 420], fall: 0.05, gain: 0.25, scatter: { count: 26, over: 4, spread: 0.5 } },
    ],
  },
  wings: {
    note: "A crow close by: slow, soft wing beats overhead.",
    level: -34,
    seconds: 0.84,
    source: [...flap(0.02, 1), ...flap(0.3, 0.85), ...flap(0.58, 0.95)],
  },
  chew: {
    note: "A slug working through a wall: wet, hollow bites. Go and shoot it.",
    level: -32,
    seconds: 1.3,
    source: [0.02, 0.45, 0.83].flatMap((at, index): readonly Layer[] => [
      { wave: "noise", at, fall: 0.04, gain: 0.9, filter: { type: "band", at: 1100 - index * 120, q: 1.3 }, scatter: { count: 7, over: 0.13, spread: 0.6 } },
      { wave: "sine", pitch: [190, 110], at: at + 0.02, fall: 0.12, gain: 0.45 },
    ]),
  },
  alarm: {
    note: "Beep beep. It cuts through a fight, and stops the moment you get there.",
    level: -19,
    carries: true,
    seconds: 0.72,
    source: [0, 0.16].flatMap((at): readonly Layer[] => [
      { wave: "triangle", pitch: 1047, at, attack: 0.006, hold: 0.07, fall: 0.06 },
      { wave: "sine", pitch: 2093, at, attack: 0.006, hold: 0.07, fall: 0.05, gain: 0.35 },
      { wave: "sine", pitch: 523, at, attack: 0.006, hold: 0.07, fall: 0.06, gain: 0.4 },
    ]),
  },
});

export type SoundName = keyof typeof SOUNDS;
export type LoopName = keyof typeof LOOPS;
