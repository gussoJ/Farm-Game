import { type BlueprintId, type Farm, type Holder, NO_OUTFIT, NOTHING_FITTED, PHASE_16_START, type Tool, type Weapon, type WeaponHolder } from "../../../shared/state";
import { SHOOTER } from "../../../shared/tuning";
import { gunOf } from "../../../shared/weapons";

/** What a weapon and the hands on it do between one shot and the next. Every number is a share, from 0 to 1. */
export interface Pose {
  /** How far the shot has thrown the weapon. */
  readonly thrown: number;
  /** The part that works: the slide forward, the string drawn, the barrel shut. 0 is all the way back, flat, or wide open. */
  readonly shut: number;
  /** How far the left hand has gone from its grip to where the work is, and to the belt or quiver the next shot is kept in. */
  readonly atWork: number;
  readonly atBelt: number;
  /** The next shot: how much of it has come out of the belt, and how far it has gone from the hand into its place. */
  readonly round: number;
  readonly seated: number;
  /** The left hand pushing on what it loaded. */
  readonly press: number;
  /** The body put into it: bent forward over the weapon at 1, thrown back at -1. */
  readonly bend: number;
  /** Smoke still coming out of the mouth. */
  readonly smoke: number;
  /** A shake left over from a snap, from -1 to 1. Only for show. */
  readonly wobble: number;
}

export const READY: Pose = { thrown: 0, shut: 1, atWork: 0, atBelt: 0, round: 1, seated: 1, press: 0, bend: 0, smoke: 0, wobble: 0 };

/** Seconds a pose that was cut short takes to end. */
const CUT_SECONDS = 0.12;
/** When each weapon is thrown furthest and when it is back, as shares of its wait. */
const KICK: Readonly<Record<WeaponHolder, { readonly peak: number; readonly back: number }>> = {
  shooter: { peak: 0.12, back: 0.6 },
  crossbow: { peak: 0.06, back: 0.3 },
  mortar: { peak: 0.05, back: 0.3 },
  blunderbuss: { peak: 0.06, back: 0.34 },
};

/** What a shot does to the body of whoever fired it: how far it rocks back while the weapon is thrown, in radians, and how far it sinks, as a share of a hard blow. */
interface Blow {
  readonly rock: number;
  readonly sink: number;
}
/** The mortar is heavy, so it drives down more than back. */
const BLOWS: Readonly<Record<WeaponHolder, Blow>> = {
  shooter: { rock: 0.3, sink: 0.4 },
  crossbow: { rock: 0.3, sink: 0.4 },
  mortar: { rock: 0.12, sink: 0.75 },
  blunderbuss: { rock: 0.34, sink: 1.1 },
};

/** The blow of a shot when the next may follow in `wait` seconds. One that fires quicker than the plain Seed Shooter strikes less, or held down it would tremble. */
export function blowOf(weapon: WeaponHolder, wait: number): Blow {
  const { rock, sink } = BLOWS[weapon];
  const share = Math.min(1, wait / SHOOTER.cooldown);
  return { rock: rock * share, sink: sink * share };
}

const ramp = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (t: number): number => t * t * (3 - 2 * t);
/** Goes there between `from` and `to`, stays, and comes back between `leave` and `gone`. */
const there = (t: number, from: number, to: number, leave: number, gone: number): number => ease(ramp(t, from, to)) * (1 - ease(ramp(t, leave, gone)));
/** One swing of what is left of a snap, dying out between `from` and `to`. */
const shake = (t: number, from: number, to: number, swings: number, size: number): number => {
  const share = ramp(t, from, to);
  return Math.sin(Math.PI * swings * share) * (1 - share) * size;
};

/** The firing pose: how far a shot has thrown the weapon, `t` of its wait after it left. */
export function firing(weapon: WeaponHolder, t: number): number {
  const { peak, back } = KICK[weapon];
  return t <= 0 ? 0 : t < peak ? t / peak : 1 - ease(ramp(t, peak, back));
}

/** The slide runs back and forward. */
const shooter = (t: number): Pose => ({ ...READY, shut: 1 - there(t, 0, 0.3, 0.45, 0.9) });

/** The string snaps flat and hums, a hand draws it with the whole body behind it, fetches a bolt, holds it up and lays it on. */
const crossbow = (t: number): Pose => ({
  ...READY,
  shut: ease(ramp(t, 0.18, 0.38)),
  atWork: there(t, 0.08, 0.18, 0.4, 0.5) + there(t, 0.7, 0.84, 0.9, 1),
  atBelt: there(t, 0.4, 0.5, 0.7, 0.84),
  round: ease(ramp(t, 0.42, 0.5)),
  seated: ease(ramp(t, 0.72, 0.86)),
  bend: there(t, 0.06, 0.18, 0.2, 0.3) - there(t, 0.26, 0.38, 0.42, 0.56) + 0.6 * there(t, 0.7, 0.82, 0.86, 1),
  wobble: shake(t, 0, 0.18, 3, 0.5),
});

/** The tube smokes, a hand fetches a tomato, drops it in the mouth and tamps it twice. */
const mortar = (t: number): Pose => ({
  ...READY,
  atBelt: there(t, 0.1, 0.24, 0.3, 0.5),
  atWork: there(t, 0.3, 0.5, 0.9, 1),
  round: ease(ramp(t, 0.2, 0.3)),
  // Dropped, so it falls faster and faster.
  seated: ramp(t, 0.52, 0.62) ** 2,
  press: Math.sin(2 * Math.PI * ramp(t, 0.66, 0.9)) ** 2,
  smoke: 1 - ramp(t, 0.05, 0.45),
});

/** It breaks open, a hand fetches seeds and tips them in, takes the barrel again and snaps it shut. */
const blunderbuss = (t: number): Pose => ({
  ...READY,
  shut: 1 - ease(ramp(t, 0.2, 0.34)) * (1 - ramp(t, 0.8, 0.87) ** 2),
  atBelt: there(t, 0.2, 0.36, 0.42, 0.58),
  atWork: there(t, 0.42, 0.58, 0.72, 0.8),
  round: ease(ramp(t, 0.34, 0.42)),
  seated: ease(ramp(t, 0.58, 0.7)),
  wobble: shake(t, 0.87, 1, 2, 0.6),
});

const LOADING: Readonly<Record<WeaponHolder, (t: number) => Pose>> = { shooter, crossbow, mortar, blunderbuss };

/** The reloading pose, `t` of the weapon's wait after its shot, without the throw. With `calm`, what only shakes for show stays still. */
export function reloading(weapon: WeaponHolder, t: number, calm = false): Pose {
  if (t >= 1) return READY;
  const pose = LOADING[weapon](t);
  return calm ? { ...pose, wobble: 0 } : pose;
}

/** Everything a weapon shows `t` of its wait after a shot. */
export function poseOf(weapon: WeaponHolder, t: number, calm = false): Pose {
  return t >= 1 ? READY : { ...reloading(weapon, t, calm), thrown: firing(weapon, t) };
}

/** A pose on its way back to ready after being cut short. `left` is how much of it remains, from 1 to 0. */
export function cutShort(pose: Pose, left: number): Pose {
  if (left >= 1) return pose;
  const fields = Object.keys(READY) as (keyof Pose)[];
  return Object.fromEntries(fields.map((field) => [field, READY[field] + (pose[field] - READY[field]) * left])) as unknown as Pose;
}

/** What decides how fast a seat's weapons shoot: their levels, the blueprints fitted to them, and the seat's own skills, first of the two. */
export interface Kit {
  readonly weapons: Farm["weapons"];
  readonly fits?: Partial<Record<Holder, BlueprintId | null>>;
  readonly skills?: Farm["skills"];
}

/** Seconds between two shots of a weapon, as the rules have it for this kit. Read here and never written down, so a quicker weapon is seen to be quicker. */
export function waitOf(weapon: Weapon, { weapons, fits, skills = PHASE_16_START.skills }: Kit): number {
  const outfit = { ...NO_OUTFIT, fitted: { ...NO_OUTFIT.fitted, ...fits } };
  return gunOf(weapon, { weapons, fitted: NOTHING_FITTED, outfit, skills })?.cooldown ?? 0;
}

/** Keeps time for one farmer's reload: it lasts exactly the wait of the weapon that fired. */
export function createReload() {
  let weapon: WeaponHolder = "shooter";
  let wait = 0;
  let since = Infinity;
  /** How much of the pose remains: all of it, until it is cut. */
  let left = 1;
  let isCut = false;

  return {
    /** A shot just left, and the next may leave `seconds` from now. */
    start(fired: WeaponHolder, seconds: number): void {
      [weapon, wait, since, left, isCut] = [fired, seconds, 0, 1, false];
    },
    /** Ends whatever is left of it over a few frames, without a jump. */
    cut(): void {
      isCut = true;
    },
    /** One frame on. Returns what the weapon in hand shows now. */
    step(seconds: number, held: Tool, calm: boolean): Pose {
      since += seconds;
      if (isCut) left -= seconds / CUT_SECONDS;
      if (held !== weapon || left <= 0 || since >= wait) {
        since = Infinity;
        return READY;
      }
      return cutShort(poseOf(weapon, since / wait, calm), left);
    },
  };
}

export type Reload = ReturnType<typeof createReload>;
