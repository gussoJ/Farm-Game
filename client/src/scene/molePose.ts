import { MOLE } from "../../../shared/tuning";
import type { MoleState } from "./phase2";

/** How a mole is held this frame. Turns in radians, places in meters. */
export interface MolePose {
  /** How far out of its hole: 0 under the ground, 1 sitting in it. */
  readonly up: number;
  /** Nose up (above 0) or down. */
  readonly pitch: number;
  /** Meters forward, over what it bites. */
  readonly reach: number;
  readonly tall: number;
  readonly wobble: number;
  /** From 0 to 1: trembling, about to bite. */
  readonly shiver: number;
  /** From 0 to 1: over on its side. */
  readonly tip: number;
  /** How far its eyes are shut, and how brightly they shine, from 0 to 1. */
  readonly shut: number;
  readonly glow: number;
}

const SITTING: MolePose = { up: 1, pitch: 0, reach: 0, tall: 1, wobble: 0, shiver: 0, tip: 0, shut: 0, glow: 0 };
const UNDER: MolePose = { ...SITTING, up: 0 };
/** When each blink begins, in seconds after it sat up, and how long its eyes are shut. */
const BLINKS = [0.1, 0.42, 0.74] as const;
const SHUT_SECONDS = 0.14;
/** The last part of its blinking, in seconds: it leans back and trembles, and then it bites. */
const WINDUP_SECONDS = 0.3;
/** Seconds of the bite until its teeth are in it. */
const SNAP_SECONDS = 0.09;
const TIP_SECONDS = 0.18;

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (t: number): number => clamp(t) * clamp(t) * (3 - 2 * clamp(t));

/** `since` is seconds into the act. */
export function molePose(act: MoleState["act"], since: number): MolePose {
  switch (act) {
    case "tunnel":
      return UNDER;
    case "rise": {
      // Shoots up past its place, and settles back.
      const t = clamp(since / MOLE.riseSeconds);
      return { ...SITTING, up: smooth(t * 1.5) + 0.22 * Math.sin(Math.PI * t), tall: 1 + 0.2 * Math.sin(Math.PI * t), shut: 1 - smooth((t - 0.6) / 0.4) };
    }
    case "blink": {
      const windup = smooth((since - MOLE.blinkSeconds + WINDUP_SECONDS) / WINDUP_SECONDS);
      const isShut = BLINKS.some((from) => since >= from && since < from + SHUT_SECONDS);
      return { ...SITTING, pitch: 0.12 + 0.4 * windup, reach: -0.12 * windup, wobble: Math.sin(since * 9) * 0.06 * (1 - windup), shiver: windup, shut: Number(isShut), glow: 1 };
    }
    case "bite": {
      const snap = smooth(since / SNAP_SECONDS);
      const chew = Math.sin(Math.max(0, since - SNAP_SECONDS) * 38) * 0.1;
      return { ...SITTING, pitch: -0.55 * snap + chew, reach: 0.42 * snap, tall: 1 - 0.1 * snap, shut: snap };
    }
    case "dive": {
      const down = smooth(since / MOLE.diveSeconds);
      return { ...SITTING, up: 1 - down, pitch: -0.7 * smooth(down * 2), wobble: Math.sin(since * 34) * 0.12, shut: 1 };
    }
    case "hurt":
      return { ...SITTING, pitch: 0.25, tall: 0.88, wobble: Math.sin(since * 13) * 0.16, shut: 1 };
    case "staggered":
      return { ...SITTING, tip: smooth(since / TIP_SECONDS), tall: 0.92, wobble: Math.sin(since * Math.PI * 2.6) * 0.2, shut: 1 };
  }
}
