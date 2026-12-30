import type { Point, SlugAct, Temper } from "../../../shared/state";
import { INTERPOLATION_TICKS, TICK_HZ } from "../../../shared/tuning";
import { SLUG_ATTACK } from "./attacks";

/** How a slug's body is shaped this frame, on top of its crawl. Sizes are shares of its plain size, turns in radians. */
export interface SlugPose {
  readonly long: number;
  readonly tall: number;
  readonly wide: number;
  /** Head up (above 0) or down. */
  readonly rear: number;
  /** Sideways sway, as when dazed. */
  readonly wobble: number;
  /** From 0 to 1: trembling, about to let go. */
  readonly shiver: number;
  /** From 0 to 1: tipped over onto its side. */
  readonly tip: number;
}

const PLAIN: SlugPose = { long: 1, tall: 1, wide: 1, rear: 0, wobble: 0, shiver: 0, tip: 0 };

/** How much longer and lower a slug at full crawling speed is. Its pulses come from the rules' own pulsing speed. */
const CRAWL_STRETCH = { long: 0.16, tall: 0.1 } as const;
/** Up on its tail before a lunge. */
const REARED = { rear: 0.75, tall: 1.35, long: 0.78 } as const;
/** Out along the ground in a lunge. */
const LUNGED = { long: 1.65, tall: 0.62, rear: -0.18 } as const;
/** Flat and dazed after one. */
const FLAT = { tall: 0.52, wide: 1.3, long: 1.12, sway: 0.32, swaysPerSecond: 1.6 } as const;
/** Stunned: over on its side, a little flat, rocking. */
const STUNNED = { tall: 0.85, wide: 1.1, sway: 0.3, swaysPerSecond: 1.3, into: 0.18 } as const;
/** Dazed after a throw: head down and shaking, and the seconds it takes to come to. */
const DAZED = { rear: -0.12, tall: 0.62, wide: 1.25, shake: 1.5, shakesPerSecond: 2.6, outOf: 0.2 } as const;
/** Seconds to get into a pose from the plain crawl. */
const INTO = 0.12;

/** Size and width of each temper: greedy is round, bold long and lean, shy small. */
export const TEMPER_LOOKS: Readonly<Record<Temper, { readonly size: number; readonly wide: number; readonly long: number }>> = {
  greedy: { size: 1, wide: 1.14, long: 0.94 },
  bold: { size: 1.06, wide: 0.92, long: 1.1 },
  shy: { size: 0.76, wide: 1, long: 1 },
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => clamp(t) * clamp(t) * (3 - 2 * clamp(t));
const toward = (to: Partial<SlugPose>, share: number): SlugPose => ({
  long: PLAIN.long + ((to.long ?? 1) - 1) * share,
  tall: PLAIN.tall + ((to.tall ?? 1) - 1) * share,
  wide: PLAIN.wide + ((to.wide ?? 1) - 1) * share,
  rear: (to.rear ?? 0) * share,
  wobble: (to.wobble ?? 0) * share,
  shiver: (to.shiver ?? 0) * share,
  tip: (to.tip ?? 0) * share,
});

/** A thief thrown off its crop flies to its new place: for how long, how high in meters, and the wait until that place is drawn, which is later than the word of the throw. */
export const THROW = { seconds: 0.34, height: 0.75, wait: INTERPOLATION_TICKS / TICK_HZ } as const;

/** Where a thrown slug is drawn `age` seconds after the word of its throw: on an arc from where it ate to where the rules put it, turning over once. */
export function thrownArc(from: Point, to: Point, age: number): Point & { readonly up: number; readonly flip: number } {
  const done = clamp(age / THROW.seconds);
  return { x: from.x + (to.x - from.x) * done, z: from.z + (to.z - from.z) * done, up: Math.sin(Math.PI * done) * THROW.height, flip: done * Math.PI * 2 };
}

/** A staggered slug, whatever it was doing: `since` is seconds into the stagger. */
export function stunnedPose(since: number): SlugPose {
  const sway = Math.sin(since * Math.PI * 2 * STUNNED.swaysPerSecond) * STUNNED.sway;
  return toward({ tip: 1, tall: STUNNED.tall, wide: STUNNED.wide, wobble: sway }, smooth(since / STUNNED.into));
}

/** Thrown off its crop and down again: low, shaking its head, until it crawls on. `since` is seconds into its "hurt", from below 0. */
export function dazedPose(since: number): SlugPose {
  const left = SLUG_ATTACK.hurt - since;
  const shake = Math.sin(left * Math.PI * 2 * DAZED.shakesPerSecond) * DAZED.shake;
  return toward({ rear: DAZED.rear, tall: DAZED.tall, wide: DAZED.wide, wobble: shake }, smooth(left / DAZED.outOf));
}

/** `since` is seconds into the act, `pace` how fast it crawls from 0 to 1. */
export function slugPose(act: SlugAct, since: number, pace: number): SlugPose {
  const into = smooth(since / INTO);
  switch (act) {
    case "windup": {
      const shiver = since > SLUG_ATTACK.lock ? 0.4 + 0.6 * clamp((since - SLUG_ATTACK.lock) / (SLUG_ATTACK.windup - SLUG_ATTACK.lock)) : 0;
      return toward({ ...REARED, shiver }, smooth(since / SLUG_ATTACK.lock));
    }
    case "lunge":
      // Snaps out at once and gathers itself again toward the end.
      return toward(LUNGED, 1 - 0.5 * smooth(since / SLUG_ATTACK.lunge));
    case "recover": {
      const sway = Math.sin(since * Math.PI * 2 * FLAT.swaysPerSecond) * FLAT.sway;
      const rising = 1 - smooth((since - SLUG_ATTACK.recover * 0.75) / (SLUG_ATTACK.recover * 0.25));
      return toward({ tall: FLAT.tall, wide: FLAT.wide, long: FLAT.long, wobble: sway }, smooth(since / 0.08) * rising);
    }
    case "hurt":
      return toward({ rear: -0.35, tall: 0.8, wide: 1.15 }, into * (1 - smooth(since / SLUG_ATTACK.hurt)));
    case "retreat":
      return toward({ tall: 0.82, long: 1 + CRAWL_STRETCH.long * pace, wobble: Math.sin(since * 22) * 0.08 }, into);
    default:
      return toward({ long: 1 + CRAWL_STRETCH.long * pace, tall: 1 - CRAWL_STRETCH.tall * pace }, act === "crawl" || act === "leave" ? 1 : into);
  }
}
