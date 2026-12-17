import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Mesh, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { KITCHEN } from "../../../shared/tuning";
import { noise } from "../art/noise";
import { toonMaterial } from "../art/toon";
import { EARTH } from "./ground";

/** How far the fence moved out when the farm grew from 24 m to 36 m across. The road was drawn for the small farm. */
const GROWN = 6;
/** Where the van stops: beside the crate, just outside the gateway in the fence. */
const STOP = { x: 14.25 + GROWN, z: KITCHEN.crate.z } as const;
/** Out of the woods, past the gateway, and back into the woods, so the van never has to reverse. */
const CURVE = new CatmullRomCurve3(
  (
    [
      [56, -31],
      [33, -23],
      [19.2, -15.4],
      [STOP.x - GROWN, STOP.z],
      [18.2, 0],
      [31, 5.6],
      [56, 10],
    ] as const
  ).map(([x, z]) => new Vector3(x + GROWN, 0, z)),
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

const toStop = spots.map(({ x, z }) => Math.hypot(x - STOP.x, z - STOP.z));
/** The share of the road, from 0 to 1, at which the van is parked. */
export const PARKED_AT = toStop.indexOf(Math.min(...toStop)) / SAMPLES;

/** A place on the road and which way the road runs there. 0 is +z, a quarter turn is +x. */
export function roadAt(share: number): Point & { readonly heading: number } {
  const { x, z } = CURVE.getPointAt(share);
  const ahead = CURVE.getTangentAt(share);
  return { x, z, heading: Math.atan2(ahead.x, ahead.z) };
}

/** A strip along the road with a rough, hand-drawn edge on both sides. */
function strip(halfWidth: number, height: number, hex: number): { positions: number[]; colors: number[]; indices: number[] } {
  const color = new Color(hex);
  const rim = spots.flatMap((_, index) => {
    const { x, z, heading } = roadAt(index / SAMPLES);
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
