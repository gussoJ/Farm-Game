import type { Camera } from "three";

/** Furthest the view may move, in meters. About nine pixels on an ordinary screen. */
const SHAKE_REACH = 0.13;
/** How much of a full shake fades each second. */
const SHAKE_FADE = 2.4;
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

/** Small, capped screen shake. `isOn` is asked every frame, so the setting works at once. */
export function createShake(isOn: () => boolean) {
  let strength = 0;
  let time = 0;
  const offset = { x: 0, y: 0 };
  return {
    /** Strength from 0 to 1. The strongest one wins, so many at once cannot add up. */
    add(amount: number): void {
      strength = Math.min(1, Math.max(strength, amount));
    },
    update(seconds: number): void {
      strength = isOn() ? Math.max(0, strength - SHAKE_FADE * seconds) : 0;
      time += seconds;
      const reach = strength === 0 ? 0 : SHAKE_REACH * strength * strength;
      offset.x = reach && reach * Math.sin(time * 71);
      offset.y = reach && reach * Math.sin(time * 53 + 1) * 0.7;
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
