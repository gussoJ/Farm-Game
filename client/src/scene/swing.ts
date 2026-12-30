/** Where a swing has got to. */
export interface SwingPose {
  /** Which way the toy points across the body: 1 is to the right, where it rests, and -1 as far to the left. */
  readonly across: number;
  /** How much of the blow is in it, from 0 to 1: the toy comes down flat, and the body goes with it. */
  readonly force: number;
}

export const RESTING: SwingPose = { across: 1, force: 0 };

/**
 * The moments of a swing, as shares of the wait until the next: at full force, at the end of its stroke, all force gone, and then,
 * past the wait, when it is clear that no other follows and it goes back to rest.
 */
const SWING = { full: 0.06, struck: 0.36, spent: 0.8, home: 1.1, rested: 1.8 } as const;
/** Seconds a cut swing takes to come back to rest. */
const CUT_SECONDS = 0.2;

const ramp = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (t: number): number => t * t * (3 - 2 * t);
/** Fastest as it starts, for what it hits is hit at once. */
const whip = (t: number): number => 1 - (1 - t) ** 2;

/** The pose `t` of a wait into a swing that began at `from` and goes to `to`. */
function swingAt(t: number, from: number, to: number): SwingPose {
  const across = from + (to - from) * whip(ramp(t, 0, SWING.struck));
  return { across: across + (1 - across) * ease(ramp(t, SWING.home, SWING.rested)), force: Math.min(1, t / SWING.full) * (1 - ease(ramp(t, SWING.struck, SWING.spent))) };
}

/** Keeps time for one farmer's swings: each lasts exactly the toy's wait, and one that follows goes back the way the last one came. */
export function createSwing() {
  let [from, to, since, wait] = [1, 1, Infinity, 1];
  let cut = false;
  let pose = RESTING;
  return {
    /** A swing began, and the next may follow `seconds` from now. */
    start(seconds: number): void {
      [from, to, since, wait, cut] = [pose.across, pose.across > 0 ? -1 : 1, 0, seconds, false];
    },
    /** Ends whatever is left of it: the hands are needed. */
    cut(): void {
      if (cut || since === Infinity) return;
      [from, since, cut] = [pose.across, 0, true];
    },
    /** Which side the swing under way came from: 1 for the right, -1 for the left. */
    side: (): 1 | -1 => (to < 0 ? 1 : -1),
    step(seconds: number): SwingPose {
      since += seconds;
      const isOver = since >= (cut ? CUT_SECONDS : wait * SWING.rested);
      if (isOver) since = Infinity;
      pose = isOver ? RESTING : cut ? { across: from + (1 - from) * ease(since / CUT_SECONDS), force: 0 } : swingAt(since / wait, from, to);
      return pose;
    },
  };
}
