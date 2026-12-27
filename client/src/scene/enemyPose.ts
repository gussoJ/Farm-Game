import { BEETLE_ATTACK, type BeetleAct, SPITTER_ATTACK, type SpitterAct } from "./phase2";

/** How a beetle's or spitter's body is held this frame, on top of its walk. Turns in radians, sizes as shares. */
export interface EnemyPose {
  /** Nose up (above 0) or down. */
  readonly pitch: number;
  /** Meters off the ground. */
  readonly lift: number;
  readonly wide: number;
  readonly tall: number;
  readonly long: number;
  /** Sideways sway, as when dazed or rocking. */
  readonly wobble: number;
  /** From 0 to 1: trembling, about to go. */
  readonly shiver: number;
  /** From 0 to 1: on its back. */
  readonly flip: number;
  /** From 0 to 1: tipped over onto its side. */
  readonly tip: number;
  /** Throat size, from 1, and its glow, from 0 to 1. */
  readonly swell: number;
  readonly glow: number;
}

const PLAIN: EnemyPose = { pitch: 0, lift: 0, wide: 1, tall: 1, long: 1, wobble: 0, shiver: 0, flip: 0, tip: 0, swell: 1, glow: 0 };
/** Seconds to get into a pose from walking, and to tip over when staggered. */
const INTO = 0.12;
const TIP_INTO = 0.18;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => clamp(t) * clamp(t) * (3 - 2 * clamp(t));
const toward = (to: Partial<EnemyPose>, share: number): EnemyPose => {
  const mix = (key: keyof EnemyPose) => PLAIN[key] + ((to[key] ?? PLAIN[key]) - PLAIN[key]) * share;
  return { pitch: mix("pitch"), lift: mix("lift"), wide: mix("wide"), tall: mix("tall"), long: mix("long"), wobble: mix("wobble"), shiver: mix("shiver"), flip: mix("flip"), tip: mix("tip"), swell: mix("swell"), glow: mix("glow") };
};
/** A slow dazed sway, the same for every enemy. */
const sway = (since: number) => Math.sin(since * Math.PI * 2 * 1.3) * 0.3;

/** `since` is seconds into the act. */
export function beetlePose(act: BeetleAct, since: number): EnemyPose {
  const into = smooth(since / INTO);
  switch (act) {
    case "scrape": {
      // Head down, back end up, rocking on its legs; trembling once its aim is fixed.
      const shiver = since > BEETLE_ATTACK.lock ? 0.5 + 0.5 * clamp((since - BEETLE_ATTACK.lock) / (BEETLE_ATTACK.scrape - BEETLE_ATTACK.lock)) : 0;
      return toward({ pitch: -0.3, wobble: Math.sin(since * 26) * 0.08, tall: 0.92, shiver }, into);
    }
    case "charge":
      return toward({ pitch: -0.16, long: 1.14, tall: 0.9 }, into);
    case "flipped":
      return toward({ flip: 1, lift: 0.05, wobble: Math.sin(since * 4) * 0.15 }, smooth(since / 0.25) * (1 - smooth((since - BEETLE_ATTACK.flipped + 0.3) / 0.3)));
    case "raise":
      return toward({ pitch: 0.55, lift: 0.28, tall: 1.12 }, smooth(since / BEETLE_ATTACK.slam));
    case "slam":
      return toward({ pitch: -0.1, wide: 1.25, tall: 0.72 }, 1 - smooth(since / 0.35));
    case "open":
      return toward({ pitch: -0.32, wobble: Math.sin(since * 5) * 0.06 }, into * (1 - smooth((since - BEETLE_ATTACK.open + 0.2) / 0.2)));
    case "staggered":
      return toward({ tip: 1, lift: 0.14, wobble: sway(since), tall: 0.9, pitch: -0.1 }, smooth(since / TIP_INTO));
    case "hurt":
      return toward({ pitch: 0.18, tall: 0.9 }, into * (1 - smooth(since / 0.35)));
    case "dig":
      return toward({ pitch: -0.4, shiver: 0.6, tall: 0.88 }, into);
    case "march":
      return PLAIN;
  }
}

export function spitterPose(act: SpitterAct, since: number): EnemyPose {
  const into = smooth(since / INTO);
  switch (act) {
    case "swell": {
      const grow = smooth(since / SPITTER_ATTACK.swell);
      return { ...toward({ pitch: 0.3, tall: 1.08 }, into), swell: 1 + 1.3 * grow, glow: grow, shiver: grow > 0.7 ? grow : 0 };
    }
    case "spit":
      // Throws its head forward and the sac empties at once.
      return { ...toward({ pitch: -0.35, long: 1.18 }, 1 - smooth(since / 0.35)), swell: 0.8 + 0.2 * smooth(since / 0.4) };
    case "staggered":
      return toward({ tip: 1, lift: 0.1, wobble: sway(since), tall: 0.88 }, smooth(since / TIP_INTO));
    case "hurt":
      return toward({ pitch: 0.22, tall: 0.85 }, into * (1 - smooth(since / 0.35)));
    case "back":
      return toward({ pitch: 0.12 }, into);
    case "creep":
      return toward({ tall: 0.92 }, into);
  }
}
