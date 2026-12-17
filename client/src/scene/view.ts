// Where the camera wants to be. Pure, so the stage only has to ease toward it.
import type { Phase, Point } from "../../../shared/state";
import { FENCE_LINE } from "../../../shared/world";

/** Camera position relative to what it looks at at zoom 1: down at about 50 degrees, 12% further back than before phase 1. */
export const CAMERA_OFFSET = { y: 10.7 * 1.12, z: 9 * 1.12 } as const;
/** Further out at night, to see what comes. */
const NIGHT_ZOOM = 1.1;
/** Further out while the partner is between these distances, in meters, up to `most` more. Never so far that farmers get small. */
const APART = { from: 10, to: 20, most: 0.15 } as const;
/** How far the view leans toward the pointer, as a share of the distance to it, and at most how many meters. */
const LOOK_AHEAD = { share: 0.14, most: 3 } as const;
/** The camera looks this far in front (south) of the player, in meters at zoom 1, so the player stands above the middle and the tool bar hides nothing ahead. */
const LIFT = 0.45;
/** The view's middle stays within this many meters of the fence, so the land beyond is seen but never the end of the world. */
const EDGE = { side: 4, back: 3, front: 5 } as const;

export interface Goal {
  readonly focus: Point;
  readonly zoom: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function zoomFor(phase: Phase, player: Point, partner: Point | null): number {
  const apart = partner ? clamp((Math.hypot(partner.x - player.x, partner.z - player.z) - APART.from) / (APART.to - APART.from), 0, 1) : 0;
  return (phase === "night" ? NIGHT_ZOOM : 1) * (1 + APART.most * apart);
}

/** What the camera should look at and how far out it should be, for one player. */
export function cameraGoal(phase: Phase, player: Point, aim: Point | null, partner: Point | null): Goal {
  const zoom = zoomFor(phase, player, partner);
  const lean = aim ? { x: (aim.x - player.x) * LOOK_AHEAD.share, z: (aim.z - player.z) * LOOK_AHEAD.share } : { x: 0, z: 0 };
  const length = Math.hypot(lean.x, lean.z);
  const cap = length > LOOK_AHEAD.most ? LOOK_AHEAD.most / length : 1;
  return {
    zoom,
    focus: {
      x: clamp(player.x + lean.x * cap, FENCE_LINE.west - EDGE.side, FENCE_LINE.east + EDGE.side),
      z: clamp(player.z + lean.z * cap + LIFT * zoom, FENCE_LINE.north - EDGE.back, FENCE_LINE.south + EDGE.front),
    },
  };
}
