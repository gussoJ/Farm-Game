import { HARVESTER } from "../../../shared/tuning";
import type { HarvesterState } from "./phase2";

/** How a harvester pest's body is held this frame, on top of its steps. Turns in radians, sizes as shares. */
export interface ThiefPose {
  /** Nose down (above 0) or up. */
  readonly pitch: number;
  /** Meters off the ground. */
  readonly lift: number;
  readonly tall: number;
  readonly long: number;
  readonly roll: number;
  /** Head and body turned aside, to look about. */
  readonly look: number;
  readonly shiver: number;
  /** From 0 to 1: over on its side. */
  readonly tip: number;
}

const PLAIN: ThiefPose = { pitch: 0, lift: 0, tall: 1, long: 1, roll: 0, look: 0, shiver: 0, tip: 0 };
/** Bounds a second at a run, how high, and how far it rocks and stretches in each. */
const BOUND = { perSecond: 4.2, lift: 0.17, rock: 0.2, stretch: 0.14 } as const;

/** `since` is seconds into the act, `pace` 1 while it runs and 0 while it stands, `clock` its own seconds. */
export function thiefPose(act: HarvesterState["act"], since: number, pace: number, clock: number): ThiefPose {
  switch (act) {
    case "take": {
      const share = Math.min(1, Math.max(0, since / HARVESTER.takeSeconds));
      // Tugs, quicker and harder as the roots give.
      const tug = Math.max(0, Math.sin(since * (9 + 9 * share)));
      return { ...PLAIN, pitch: 0.34 - tug * 0.3 * (0.4 + 0.6 * share), tall: 0.94, long: 1 + tug * 0.12, roll: Math.sin(since * 7) * 0.12, shiver: share };
    }
    case "hurt":
      return { ...PLAIN, pitch: 0.12, tall: 0.72, roll: Math.sin(since * 15) * 0.16, look: Math.sin(since * 11) * 0.35 };
    case "staggered":
      return { ...PLAIN, tip: 1, tall: 0.9, roll: Math.sin(since * 8) * 0.12 };
    default: {
      if (pace === 0) return { ...PLAIN, look: Math.sin(clock * 2.6) * 0.55, tall: 1 + Math.sin(clock * 5.2) * 0.03 };
      const stride = Math.sin(clock * Math.PI * 2 * BOUND.perSecond);
      return { ...PLAIN, lift: Math.max(0, stride) * BOUND.lift, pitch: -Math.cos(clock * Math.PI * 2 * BOUND.perSecond) * BOUND.rock, long: 1 + stride * BOUND.stretch, tall: 1 - stride * BOUND.stretch * 0.5 };
    }
  }
}
