// How a bloated slug looks the closer it is to its end: see shared/bloated.ts.
import { squareCenter } from "../../../shared/field";
import { distance, type Point, type SlugAct, type Structure } from "../../../shared/state";
import { BLOATED, TILE_SIZE } from "../../../shared/tuning";
import { type SlugPose, slugPose } from "./slugPose";

/** Meters from a wall or a player at which its glow begins to quicken, and how far along to its end it is once it stops. */
const QUICKENS_AT = 9;
const AT_REACH = 0.5;
/** Beats of the glow a second, far off and about to burst. */
const BEATS = { calm: 0.8, last: 5 } as const;
/** The glow between two beats and on a beat, far off and about to burst. */
const GLOW = { low: [0.3, 0.6], high: [0.75, 1] } as const;
/** Blown up like a ball at the end of its swell, as shares of its plain size. */
const SWOLLEN = { wide: 1.5, tall: 1.5, long: 1.15, rear: 0.12 } as const;
const ROUND = { calm: 0.5, swollen: 0.95 } as const;
/** The share of the swell after which it trembles. */
const TREMBLES_FROM = 0.45;

/** Its plain size beside other slugs': a fat round bag. */
export const BLOATED_LOOK = { size: 1.16, wide: 1.5, long: 0.92, tall: 1.45 } as const;

/** The ball its body swells toward, in the slug model's own meters: how high and how far along its middle is, its radius, and the heights between which the eyestalks begin to keep their shape. */
export const BALL = { up: 0.85, along: -0.12, radius: 1.12, stalks: [1.55, 2.05] } as const;

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** How far along to its burst it is, from 0 to 1: the first half by how near it is to a player or a wall, the second by its swell. */
export function fuseOf(slug: Point & { readonly act: SlugAct; readonly since: number }, standing: readonly Point[], structures: readonly Structure[]): number {
  if (slug.act === "windup") return AT_REACH + (1 - AT_REACH) * clamp(slug.since / BLOATED.swellSeconds);
  const walls = structures.filter(({ kind }) => kind === "wall").map(({ square }) => distance(squareCenter(square), slug) - TILE_SIZE / 2);
  const gap = Math.min(...standing.map((each) => distance(each, slug)), ...walls);
  return AT_REACH * clamp((QUICKENS_AT - gap) / (QUICKENS_AT - BLOATED.reach));
}

/** Beats of its glow a second. */
export const beatOf = (fuse: number): number => BEATS.calm + (BEATS.last - BEATS.calm) * fuse ** 1.5;

/** How brightly it glows, from 0 to 1, `beats` into its pulse. */
export function glowOf(fuse: number, beats: number): number {
  const [low, high] = [GLOW.low, GLOW.high].map(([far, last]) => far + (last - far) * fuse) as [number, number];
  return low + (high - low) * (0.5 - 0.5 * Math.cos(beats * Math.PI * 2));
}

/** How round its body is drawn, from its tail's own shape at 0 to a ball at 1, by how wide its swell has made it. */
export const ballOf = (wide: number): number => ROUND.calm + (ROUND.swollen - ROUND.calm) * clamp((wide - 1) / (SWOLLEN.wide - 1));

/** As any slug's, but for its windup, in which it swells. */
export function bloatedPose(act: SlugAct, since: number, pace: number): SlugPose {
  if (act !== "windup") return slugPose(act, since, pace);
  const done = clamp(since / BLOATED.swellSeconds);
  const grown = (to: number): number => 1 + (to - 1) * done;
  return { wide: grown(SWOLLEN.wide), tall: grown(SWOLLEN.tall), long: grown(SWOLLEN.long), rear: SWOLLEN.rear * done, wobble: 0, tip: 0, shiver: clamp((done - TREMBLES_FROM) / (1 - TREMBLES_FROM)) };
}
