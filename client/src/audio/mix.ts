import { distance, type Point } from "../../../shared/state";

/** Most a sound's pitch strays each time it plays, so repeats never sound stamped out. */
const PITCH_SPREAD = 0.05;
/** Meters at which a sound has dropped to half. */
const HALF_VOLUME_METERS = 8;
/** Meters to the side at which a sound has moved as far over as it goes. */
const WIDEST_PAN_METERS = 11;
/** Short of 1, so a sound never sits in one ear alone. */
const WIDEST_PAN = 0.8;

/** Playback speed for a random number from 0 to 1. */
export const varyPitch = (random: number): number => 1 + (random * 2 - 1) * PITCH_SPREAD;

/** A slider at half should sound about half as loud, which takes a quarter of the signal. */
export const volumeCurve = (slider: number): number => slider ** 2;

export interface Placement {
  readonly gain: number;
  /** -1 is left, 1 is right. */
  readonly pan: number;
  /** How much faster to play it, for notes on a scale. Missing means a little random. */
  readonly pitch?: number;
}

/** How something at `source` sounds to a player at `listener`. The camera never turns, so +x is always right. */
export function placeFrom(listener: Point, source: Point, fades: boolean): Placement {
  const side = Math.min(1, Math.max(-1, (source.x - listener.x) / WIDEST_PAN_METERS));
  const gain = fades ? 1 / (1 + (distance(listener, source) / HALF_VOLUME_METERS) ** 2) : 1;
  return { gain, pan: side * WIDEST_PAN };
}

/** Decides whether a sound may play when only `limit` copies of it can, and which one makes way. `gains` is oldest first. */
export function makeRoom(gains: readonly number[], gain: number, limit: number): { play: boolean; stop: number | null } {
  if (gains.length < limit) return { play: true, stop: null };
  const quietest = Math.min(...gains);
  return gain < quietest ? { play: false, stop: null } : { play: true, stop: gains.indexOf(quietest) };
}

/** Sounds this close together, in milliseconds, came from one moment of play, such as one snapshot. */
const ONE_MOMENT_MS = 10;

export interface Turn {
  /** When the run began, in milliseconds. */
  readonly at: number;
  /** This sound's place in the run, from 0. */
  readonly turn: number;
}

/** The place of a sound heard at `now` among others heard at the same moment, so they can be played one after another. */
export function inTurn(last: Turn | null, now: number): Turn {
  return last && now - last.at < ONE_MOMENT_MS ? { at: last.at, turn: last.turn + 1 } : { at: now, turn: 0 };
}

/** Two copies this close together, in seconds, are heard as one. */
const SAME_MOMENT = 0.03;

/**
 * True if a copy that is at least as loud starts at the same moment. A bolt through three slugs hits them all at once,
 * and three copies on top of each other would only be three times as loud.
 */
export function isDoubled(playing: readonly { readonly gain: number; readonly at: number }[], gain: number, at: number): boolean {
  return playing.some((each) => each.gain >= gain && Math.abs(each.at - at) < SAME_MOMENT);
}

/** What to start and stop so that the loops heard match the loops wanted. Nothing loops while the game is not `audible`. */
export function loopChanges<Name>(playing: ReadonlySet<Name>, wanted: ReadonlySet<Name>, audible: boolean) {
  return {
    start: [...wanted].filter((name) => audible && !playing.has(name)),
    stop: [...playing].filter((name) => !audible || !wanted.has(name)),
  };
}
