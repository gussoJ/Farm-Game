import type { Quality } from "../settings";

/*
 * Picks how sharp the picture is drawn, so a slow graphics card lowers its own load
 * and gets the sharpness back when there is room. Pure: the stage feeds it frame times.
 */

/** Sharpness steps, from sharpest. Only those at or under the screen's own ratio are used. */
const STEPS = [2, 1.5, 1.25, 1, 0.8, 0.65];
const MAX_RATIO = 2;
/** The picture is never drawn shorter than this many pixels, so lines and edges stay readable. */
const MIN_HEIGHT = 540;

/** Frames longer than this count as this long, so one hitch moves the average only a little. */
const MAX_FRAME = 0.1;
/** A gap this long is a hidden tab or a stall, not a slow game, and is ignored. */
const PAUSE = 1;
/** How slowly the average forgets, in seconds. */
const AVERAGE_TIME = 1;
/** Slower than this on average (under 50 fps) counts as slow. */
const SLOW_FRAME = 0.02;
/** Slow for this long in a row lowers the picture one step. */
const SLOW_SECONDS = 1.5;
/** Frames right after a change are ignored: the screen has just been rebuilt. */
const HOLD_SECONDS = 2.5;
/** Calm for this long before trying a sharper picture. */
export const START_WAIT = 15;
/** A failed try doubles the wait, up to this. */
const MAX_WAIT = 240;
/** A sharper picture that stays quiet for this long is kept. */
const TRIAL_SECONDS = 6;

export interface Scaler {
  /** Index into the ladder. 0 is the sharpest. */
  readonly rung: number;
  /** Smoothed frame time, or null while there is nothing to go on yet. */
  readonly average: number | null;
  readonly slow: number;
  readonly calm: number;
  readonly hold: number;
  readonly wait: number;
  /** Seconds left of the try at a sharper picture, or 0. */
  readonly trial: number;
}

export const newScaler = (): Scaler => ({ rung: 0, average: null, slow: 0, calm: 0, hold: 0, wait: START_WAIT, trial: 0 });

/** The ratios this screen and window may use, sharpest first. */
export function ladderFor(devicePixelRatio: number, height: number): readonly number[] {
  const top = Math.min(Math.max(devicePixelRatio, 1), MAX_RATIO);
  const all = [top, ...STEPS.filter((step) => step < top)];
  const readable = all.filter((ratio) => ratio * height >= MIN_HEIGHT);
  return readable.length > 0 ? readable : [top];
}

const changed = (from: Scaler, rung: number, more: Partial<Scaler>): Scaler => ({
  ...from,
  ...{ rung, average: null, slow: 0, calm: 0, hold: HOLD_SECONDS },
  ...more,
});

/** Takes one frame's time in seconds, and says what the ladder position is now. */
export function scalerStep(from: Scaler, seconds: number, rungs: number): Scaler {
  const state = { ...from, rung: Math.min(from.rung, rungs - 1) };
  if (!(seconds > 0) || seconds > PAUSE) return state;
  if (state.hold > 0) return { ...state, hold: Math.max(0, state.hold - seconds) };

  const frame = Math.min(seconds, MAX_FRAME);
  const average = state.average === null ? frame : state.average + (frame - state.average) * (1 - Math.exp(-seconds / AVERAGE_TIME));
  const isSlow = average > SLOW_FRAME;
  const trial = Math.max(0, state.trial - seconds);
  const next = {
    ...state,
    ...{ average, trial, slow: isSlow ? state.slow + seconds : 0, calm: isSlow ? 0 : state.calm + seconds },
    // A try that got through its trial earns the normal wait back.
    wait: state.trial > 0 && trial === 0 ? START_WAIT : state.wait,
  };
  if (next.slow >= SLOW_SECONDS && state.rung < rungs - 1) {
    const failedTry = state.trial > 0;
    return changed(next, state.rung + 1, { trial: 0, wait: failedTry ? Math.min(state.wait * 2, MAX_WAIT) : next.wait });
  }
  if (next.calm >= next.wait && state.rung > 0) return changed(next, state.rung - 1, { trial: TRIAL_SECONDS });
  return next;
}

/** Edge smoothing samples: with a sharp picture, edges are already fine, and each sample costs a lot of memory traffic. */
const SAMPLES: Readonly<Record<Quality, { readonly normal: number; readonly sharp: number }>> = {
  high: { normal: 4, sharp: 2 },
  medium: { normal: 2, sharp: 0 },
  low: { normal: 2, sharp: 0 },
};
/** From this ratio up, the picture counts as sharp. */
const SHARP_RATIO = 1.5;

export function samplesFor(quality: Quality, ratio: number): number {
  return ratio >= SHARP_RATIO ? SAMPLES[quality].sharp : SAMPLES[quality].normal;
}

/** Drawn by the processor instead of a graphics card. */
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;
/** Graphics built into older laptop processors and phones: fine at medium, slow at high. */
const BUILT_IN = /intel(?!.*(iris|arc))|mali|adreno|powervr|videocore/i;

/** A first graphics setting for this graphics card, or null when high is fine. Only used until the player chooses one. */
export function qualityFor(renderer: string): Quality | null {
  if (SOFTWARE.test(renderer)) return "low";
  return BUILT_IN.test(renderer) ? "medium" : null;
}
