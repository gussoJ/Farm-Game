import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Mesh, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { KITCHEN } from "../../../shared/tuning";
import { FENCE_LINE } from "../../../shared/world";
import { noise } from "../art/noise";
import { toonMaterial } from "../art/toon";
import { EARTH } from "./ground";

/**
 * Where the van stops: nose up to the gateway in the east fence, the crate just inside. Once the east field is bought this is
 * inside it, so the van keeps to the lane its road way in leaves between the fence and the field's first plot.
 */
const STOP = { x: FENCE_LINE.east + 2, z: KITCHEN.crate.z } as const;
/** Out of the woods to the north-east and along the lane to the gateway. The van backs out the way it came. */
const CURVE = new CatmullRomCurve3(
  (
    [
      [58, -16],
      [41, -11.6],
      [33, -9.7],
      [27, -9.6],
      [STOP.x, STOP.z],
    ] as const
  ).map(([x, z]) => new Vector3(x, 0, z)),
);
const SAMPLES = 400;
/** Half the width of the dirt, in meters. Beyond it, a band of thin grass. */
const HALF_WIDTH = 1.55;
const EDGE_WIDTH = 0.28;
/** Heights of the two layers. Far enough apart not to flicker, low enough to look flat. */
const LAYERS = { edge: 0.012, dirt: 0.02 } as const;

const spots = CURVE.getSpacedPoints(SAMPLES).map(({ x, z }) => ({ x, z }));

/** Meters to the middle of the road. */
export function distanceToRoad({ x, z }: Point): number {
  return Math.min(...spots.map((spot) => Math.hypot(x - spot.x, z - spot.z)));
}

/** The share of the van's trip, from 0 to 1, at which it is parked: halfway, as it goes back out along the same road. */
export const PARKED_AT = 0.5;

/** A place along the road and which way it runs there, from the woods to the gateway. 0 is +z, a quarter turn is +x. */
function along(share: number): Point & { readonly heading: number } {
  const { x, z } = CURVE.getPointAt(share);
  const ahead = CURVE.getTangentAt(share);
  return { x, z, heading: Math.atan2(ahead.x, ahead.z) };
}

/** Where the van is at a share of its trip, and which way it faces: in to the gateway, then backing out facing the same way. */
export function roadAt(share: number): Point & { readonly heading: number } {
  const clamped = Math.min(1, Math.max(0, share));
  return along(clamped <= PARKED_AT ? clamped / PARKED_AT : (1 - clamped) / (1 - PARKED_AT));
}

/** A strip along the road with a rough, hand-drawn edge on both sides. */
function strip(halfWidth: number, height: number, hex: number): { positions: number[]; colors: number[]; indices: number[] } {
  const color = new Color(hex);
  const rim = spots.flatMap((_, index) => {
    const { x, z, heading } = along(index / SAMPLES);
    return [-1, 1].flatMap((side) => {
      const rough = (noise(index * 0.45, side * 9) - 0.5) * 0.5 + (noise(index * 1.7, side * 5) - 0.5) * 0.2;
      const out = (halfWidth + rough) * side;
      return [x + Math.cos(heading) * out, height, z - Math.sin(heading) * out];
    });
  });
  return {
    positions: rim,
    colors: spots.flatMap(() => [...color.toArray(), ...color.toArray()]),
    indices: Array.from({ length: SAMPLES }, (_, index) => index * 2).flatMap((at) => [at, at + 2, at + 1, at + 1, at + 2, at + 3]),
  };
}

/** The dirt track the van uses. */
export function createRoad(): Mesh {
  const layers = [strip(HALF_WIDTH + EDGE_WIDTH, LAYERS.edge, EARTH.edge), strip(HALF_WIDTH, LAYERS.dirt, EARTH.dirt)];
  const geometry = new BufferGeometry();
  const positions = layers.flatMap((layer) => layer.positions);
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(layers.flatMap((layer) => layer.colors)), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(positions.map((_, index) => Number(index % 3 === 1))), 3));
  const offset = spots.length * 2;
  geometry.setIndex(layers.flatMap(({ indices }, layer) => indices.map((index) => index + layer * offset)));
  const road = new Mesh(geometry, toonMaterial());
  road.receiveShadow = true;
  return road;
}
