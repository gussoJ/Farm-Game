import type { Camera } from "three";

/** How far a shake of strength 1 moves the view, in meters: about seven pixels of a screen 720 high. */
const SHAKE_REACH = 0.13;
/** No shake is stronger than this. It moves the view by a little under 2% of the screen's height. */
export const STRONGEST = 1.5;
/** A shake given as a bare strength lasts this long for a full one, in seconds, swings this often a second, and this much of it is up and down. */
const PLAIN = { seconds: 0.42, rate: 11, bob: 0.4 } as const;
/** How long a kill holds the slugs and particles still, in seconds. */
const HIT_STOP_SECONDS = 0.06;
/** Seconds between blows while something keeps biting. */
const PAIN_SECONDS = 0.4;
const POP_SECONDS = 0.42;

/** Sideways and upward, in meters. */
export interface Offset {
  readonly x: number;
  readonly y: number;
}

/** One shake of the view. */
export interface Shake {
  /** From 0 to STRONGEST. Twice as strong moves the view four times as far. */
  readonly strength: number;
  /** Seconds until it has died away. */
  readonly seconds: number;
  /** Swings a second. */
  readonly rate: number;
  /** How much of it goes up and down instead of sideways, from 0 to 1. */
  readonly bob: number;
}

const NO_SHAKE: Shake = { strength: 0, seconds: 1, rate: 0, bob: 0 };
/** A weaker plain shake is also a shorter one. */
const plain = (strength: number): Shake => ({ ...PLAIN, strength, seconds: PLAIN.seconds * strength });

/** Small, capped screen shake. `isOn` is asked every frame, so the setting works at once. */
export function createShake(isOn: () => boolean) {
  let shake = NO_SHAKE;
  let age = 0;
  const offset = { x: 0, y: 0 };
  /** How strong it still is, as it dies away evenly. */
  const level = (): number => shake.strength * Math.max(0, 1 - age / shake.seconds);
  return {
    /** A shake, or a bare strength. The strongest one wins, so many at once cannot add up. */
    add(wanted: Shake | number): void {
      const next = typeof wanted === "number" ? plain(wanted) : wanted;
      const strength = Math.min(STRONGEST, next.strength);
      if (strength <= 0 || strength < level()) return;
      shake = { ...next, strength };
      age = 0;
    },
    update(seconds: number): void {
      if (!isOn()) shake = NO_SHAKE;
      age += seconds;
      const reach = SHAKE_REACH * level() ** 2;
      const turn = age * Math.PI * 2 * shake.rate;
      offset.x = reach && reach * Math.cos((shake.bob * Math.PI) / 2) * Math.sin(turn);
      // A little slower than sideways and out of step with it, so the view never runs along one line.
      offset.y = reach && reach * Math.sin((shake.bob * Math.PI) / 2) * Math.sin(turn * 0.74 + 1);
    },
    offset: (): Offset => offset,
  };
}

/** Freezes pictures for a moment. Only drawing asks it for time, so input, movement and the network never wait. */
export function createHitStop(isOn: () => boolean) {
  let left = 0;
  return {
    start(seconds = HIT_STOP_SECONDS): void {
      if (isOn()) left = Math.max(left, seconds);
    },
    /** How much of `seconds` the frozen things get to see. */
    pass(seconds: number): number {
      const held = Math.min(left, seconds);
      left -= held;
      return seconds - held;
    },
  };
}

/** Turns health that drains a little every tick into separate blows. Says true when one should show. */
export function createPain(): (hp: number, seconds: number) => boolean {
  let before = 0;
  let quiet = 0;
  return (hp, seconds) => {
    const hurt = hp < before;
    before = hp;
    quiet -= seconds;
    if (!hurt || quiet > 0) return false;
    quiet = PAIN_SECONDS;
    return true;
  };
}

const SETTLED = { wide: 1, tall: 1 } as const;

/** Squash and stretch for something that just appeared: shoots up thin, lands wide, settles. */
export function popScale(age: number): { readonly wide: number; readonly tall: number } {
  if (age >= POP_SECONDS) return SETTLED;
  const t = age / POP_SECONDS;
  const swing = Math.exp(-5 * t) * Math.cos(t * Math.PI * 2.6) * (1 - t * t);
  return { wide: 1 - swing * 0.55, tall: 1 - swing };
}

/** Draws from a nudged camera and puts it back, so a spot on the screen always means the same spot on the ground. */
export function drawNudged(camera: Camera, { x, y }: Offset, draw: () => void): void {
  const { position } = camera;
  const [homeX, homeY] = [position.x, position.y];
  position.set(homeX + x, homeY + y, position.z);
  draw();
  position.set(homeX, homeY, position.z);
  camera.updateMatrixWorld();
}
