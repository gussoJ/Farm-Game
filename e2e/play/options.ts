// What a play run is told, from environment variables, so `npm run play` needs no arguments.

export type SkillLevel = "good" | "average" | "clumsy";

export interface Skill {
  /** Seconds from seeing something to doing something about it. */
  readonly reaction: readonly [number, number];
  /** Spread of where the mouse lands around what it meant, in meters. */
  readonly aimError: number;
  /** Share of attacks it notices in time to step out of. */
  readonly notices: number;
  /** Share of dodges it rolls instead of walking out. */
  readonly rolls: number;
  /** Keeps walking round what hunts it while it shoots. Without it, it stands still to shoot. */
  readonly strafes: boolean;
}

/** Seconds a player who keeps moving holds the trigger on one enemy before looking again for the most urgent. */
export const SWEEP_SECONDS = 1;
/** Share of those sweeps before which it turns and goes round the other way. */
export const TURNS = 0.5;

export const SKILLS: Readonly<Record<SkillLevel, Skill>> = {
  good: { reaction: [0.25, 0.32], aimError: 0.25, notices: 0.95, rolls: 0.7, strafes: true },
  average: { reaction: [0.3, 0.42], aimError: 0.5, notices: 0.8, rolls: 0.5, strafes: true },
  clumsy: { reaction: [0.4, 0.5], aimError: 0.9, notices: 0.55, rolls: 0.3, strafes: false },
};

export interface Options {
  /** Nights to play through. */
  readonly days: number;
  /** The day the farm starts on, with the gear an average pair would have by then. */
  readonly startDay: number;
  readonly seed: number;
  /** How many times faster the clock runs by day, at dusk and at night. Enemies always move at their real speed. */
  readonly daySpeed: number;
  readonly duskSpeed: number;
  readonly nightSpeed: number;
  /** A picture every this many seconds. 0 for none. */
  readonly pictureEvery: number;
  readonly skill: SkillLevel;
  /** Skill points the farm starts with, which both players then spend each morning from the list in skills.ts. 0: nobody spends any. */
  readonly points: number;
  /** The level at which Ann alone starts with the Pink Wobbler, which she then swings at what comes close. 0 for none. */
  readonly toy: number;
  /** Money the farm starts with, and ten of each material, so the pair can buy the turrets one would own by that day. 0: what the day brings. */
  readonly purse: number;
  /** 1: one page with the game's own bot as partner. 2: two pages, both played by this script. */
  readonly pages: 1 | 2;
  /** Each run writes its pictures and log to a folder of its own under this one. */
  readonly out: string;
  /** Stops after this many seconds and writes the log, however far it got. */
  readonly limit: number;
}

const numberFrom = (name: string, fallback: number): number => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value)) throw new Error(`${name} must be a number`);
  return value;
};

const skillFrom = (value: string | undefined): SkillLevel => {
  if (value === undefined) return "average";
  if (value === "good" || value === "average" || value === "clumsy") return value;
  throw new Error("PLAY_SKILL must be good, average or clumsy");
};

export function readOptions(): Options {
  return {
    days: numberFrom("PLAY_DAYS", 1),
    startDay: numberFrom("PLAY_START_DAY", 1),
    seed: numberFrom("PLAY_SEED", 1),
    daySpeed: numberFrom("PLAY_DAY_SPEED", 6),
    duskSpeed: numberFrom("PLAY_DUSK_SPEED", 2),
    nightSpeed: numberFrom("PLAY_NIGHT_SPEED", 1.6),
    pictureEvery: numberFrom("PLAY_PICTURES", 20),
    skill: skillFrom(process.env["PLAY_SKILL"]),
    points: numberFrom("PLAY_POINTS", 0),
    toy: numberFrom("PLAY_TOY", 0),
    purse: numberFrom("PLAY_PURSE", 0),
    pages: process.env["PLAY_PAGES"] === "1" ? 1 : 2,
    out: process.env["PLAY_OUT"] ?? "test-results/play",
    limit: numberFrom("PLAY_LIMIT", 900),
  };
}

/** The same numbers every run with the same seed. */
export function createDice(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
