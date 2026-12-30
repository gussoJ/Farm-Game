import { Color, Matrix4, Quaternion, Vector3 } from "three";
import type { DropKind } from "../../../shared/state";
import type { Drop } from "../../../shared/rare";
import { hash } from "../art/noise";
import { SLUG_COLORS } from "../art/palette";
import { createGroundMark } from "./groundMark";
import type { Items } from "./items";
import { drawToy } from "./toy";
import { createWobble, type Wobble } from "./wobble";

/** It jumps out of the pest this high, in meters, turning, over this many seconds, and lands on its foot. */
const POP = { height: 1.7, seconds: 0.62, turns: 1.5 } as const;
/** Every so many seconds it hops this high by itself, over this many seconds, so it is never overlooked. */
const HOP = { every: 1.9, height: 0.28, seconds: 0.34 } as const;
/** How hard a landing sets it shivering. */
const LANDING = { pop: 26, hop: 15 } as const;
/** Larger than in the hand, as everything that lies about is. */
const SIZE = 1.3;
/** Brighter than what lies around it, by day and much more so in the blue of the night. */
const SHINE = new Color(1.75, 1.6, 1.75);
const RINGS = { size: 1.5, strength: 0.95, color: new Color(SLUG_COLORS.foot).multiplyScalar(1.5) } as const;
const UP = new Vector3(0, 1, 0);
/** The models point along +z; what stands on the ground points up. */
const UPRIGHT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

/** How high something is `t` of the way through a jump. */
const arc = (t: number): number => (t < 0 || t > 1 ? 0 : 4 * t * (1 - t));

interface Lying {
  age: number;
  /** Seconds until it hops again. */
  hop: number;
  readonly wobble: Wobble;
}

/** The crate's pale boards need less of it, or they blaze in the first light. */
const GLEAM = new Color(1.3, 1.2, 1.3);
/** A crate is stiff: of the shiver that bends the rod it only rocks this much, in shares of the bend. */
const ROCK = 0.22;
/** Turns what stands upright by itself, as a crate does, up again. */
const STANDING = new Matrix4().makeRotationX(Math.PI / 2);
const rocked = new Matrix4();

/** How each kind of drop is drawn, from a matrix that points it up. */
const DRAWN: Readonly<Record<DropKind, (items: Items, foot: Matrix4, bend: number) => void>> = {
  wobbler: (items, foot, bend) => {
    drawToy(items, foot, bend, 0, SHINE);
  },
  ribbonCrate: (items, foot, bend) => {
    items.draw("RibbonCrate", foot.multiply(STANDING).multiply(rocked.makeRotationZ(bend * ROCK)), GLEAM);
  },
};

/** What pests dropped, until somebody walks over it: it pops up, lands, shivers, and hops now and then, with rings running out around it. */
export function createLying() {
  // One set of rings: two drops in one night are one night in eight hundred, and the newer one is the news.
  const rings = createGroundMark("ripple", 1.7);
  const known = new Map<number, Lying>();
  const foot = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();

  function draw(items: Items, { id, kind, x, z }: Drop, lying: Lying, seconds: number, calm: boolean): void {
    const before = lying.age;
    lying.age += seconds;
    const pop = lying.age / POP.seconds;
    if (before < POP.seconds && pop >= 1) lying.wobble.flick(LANDING.pop);
    if (pop >= 1) lying.hop -= seconds;
    const hopping = calm ? -1 : 1 + lying.hop / HOP.seconds;
    if (lying.hop <= -HOP.seconds) {
      lying.hop = HOP.every;
      if (!calm) lying.wobble.flick(LANDING.hop * (hash(Math.floor(lying.age), id) > 0.5 ? 1 : -1));
    }
    const jump = pop < 1 ? arc(pop) * POP.height : hopping <= 1 && hopping >= 0 ? arc(1 - hopping) * HOP.height : 0;
    const spin = hash(id, 31) * Math.PI * 2 + (1 - Math.min(1, pop)) * POP.turns * Math.PI * 2;
    const grown = SIZE * Math.min(1, 0.35 + pop);
    turn.setFromAxisAngle(UP, spin).multiply(UPRIGHT);
    DRAWN[kind](items, foot.compose(at.set(x, jump, z), turn, size.setScalar(grown)), lying.wobble.step(0, seconds));
  }

  return {
    mesh: rings.mesh,
    /** Call between the items' `begin` and the frame's end, once a frame. With `calm` it neither hops nor pops over and over. */
    update(items: Items, drops: readonly Drop[], seconds: number, calm: boolean): void {
      for (const id of known.keys()) if (!drops.some((drop) => drop.id === id)) known.delete(id);
      for (const drop of drops) {
        const lying = known.get(drop.id) ?? { age: 0, hop: HOP.every, wobble: createWobble() };
        known.set(drop.id, lying);
        draw(items, drop, lying, seconds, calm);
      }
      const newest = drops.at(-1);
      rings.update(newest ? { x: newest.x, z: newest.z, ...RINGS } : null, seconds);
    },
    reset(): void {
      known.clear();
      rings.hide();
    },
  };
}
