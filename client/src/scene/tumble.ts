import { ROLL } from "../../../shared/tuning";

/** The part of the Roll clip that is the somersault itself, in seconds of the clip. Before it the farmer only leans, and after it they get up. */
const CLIP = { from: 0.1, to: 1.1 } as const;
/** The flag for a partner's roll arrives before the smoothed movement does, so wait until they really go, but never longer than this, in seconds. */
const PATIENCE = 0.15;
/** Half of a roll's speed is faster than anyone walks. In meters per second. */
const ROLLING_PACE = ROLL.speed / 2;

/** Streaks of light a safe roll leaves each second. Counted in time, or a fast screen would leave more and push other sparks out of their pool. */
const TRAILS = 60;

/** Says in which frames a safe roll leaves a streak: never more than one a frame, since they would lie on top of each other. */
export function createTrail() {
  let owed = 0;
  return (safe: boolean, seconds: number): boolean => {
    owed = safe ? owed + seconds * TRAILS : 0;
    if (owed < 1) return false;
    owed %= 1;
    return true;
  };
}

/** Fits the roll animation to the rules' roll, however many frames that takes. */
export function createTumble(rollSeconds: number) {
  let age: number | null = null;
  let waited = 0;
  let isSpent = false;

  return {
    /** `pace` is the speed of this very frame, in meters per second. Says when the roll starts and ends. */
    update(rolling: boolean, pace: number, seconds: number): { readonly started: boolean; readonly ended: boolean } {
      if (age !== null) {
        age += seconds;
        const ended = age >= rollSeconds;
        if (ended) age = null;
        return { started: false, ended };
      }
      if (!rolling) {
        waited = 0;
        isSpent = false;
        return { started: false, ended: false };
      }
      waited += seconds;
      const started = !isSpent && (pace > ROLLING_PACE || waited > PATIENCE);
      if (started) {
        age = 0;
        isSpent = true;
      }
      return { started, ended: false };
    },
    /** Where in the clip to be, and how much of the roll is done, or null when not rolling. */
    stage(): { readonly clipTime: number; readonly share: number } | null {
      if (age === null) return null;
      const share = Math.min(1, age / rollSeconds);
      return { clipTime: CLIP.from + (CLIP.to - CLIP.from) * share, share };
    },
    reset(): void {
      age = null;
      waited = 0;
      isSpent = false;
    },
  };
}
