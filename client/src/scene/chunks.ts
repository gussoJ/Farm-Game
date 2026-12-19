import { BufferAttribute, BufferGeometry, Euler, Group, InstancedMesh, type Material, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FENCE_LINE } from "../../../shared/world";
import type { Placement } from "./layout";

/** Width of one block of copies, in meters. Blocks off screen, or out of the sun's reach, are skipped whole. */
const CHUNK = 20;

const turn = new Quaternion();
const euler = new Euler();
const scale = new Vector3();
const place = new Vector3();

/** Where a copy goes. A copy with a size is stretched to fill it; otherwise it is scaled as a whole. */
export function matrixOf(geometry: BufferGeometry, spot: Placement, target = new Matrix4()): Matrix4 {
  if (spot.size) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const [width, height, depth] = spot.size;
    if (box) scale.set(width / (box.max.x - box.min.x), height / (box.max.y - box.min.y), depth / (box.max.z - box.min.z));
  } else scale.setScalar(spot.scale ?? 1);
  return target.compose(place.set(spot.x, spot.y ?? 0, spot.z), turn.setFromEuler(euler.set(0, spot.turn ?? 0, 0)), scale);
}

export interface Copies {
  readonly castShadow?: boolean;
  /** Drawn in blocks, so most can be skipped. Off for things that are few or always in view. */
  readonly chunked?: boolean;
}

/** Many copies of one model, in as few draws as the blocks they fall in. */
export function copies(geometry: BufferGeometry, spots: readonly Placement[], material: Material, { castShadow = true, chunked = true }: Copies = {}): Group {
  const blocks = new Map<string, Placement[]>();
  for (const spot of spots) {
    const key = chunked ? `${Math.floor(spot.x / CHUNK)},${Math.floor(spot.z / CHUNK)}` : "all";
    const block = blocks.get(key);
    if (block) block.push(spot);
    else blocks.set(key, [spot]);
  }
  const group = new Group();
  const matrix = new Matrix4();
  for (const block of blocks.values()) {
    const mesh = new InstancedMesh(geometry, material, block.length);
    block.forEach((spot, index) => mesh.setMatrixAt(index, matrixOf(geometry, spot, matrix)));
    mesh.computeBoundingSphere();
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Width of one block of baked scenery, in meters. Bigger than CHUNK: one draw each, so fewer is cheaper. */
const BAKED_BLOCK = 30;
/** Things this far outside the fence cast no shadow: the camera never sees their shadows on the farm. */
const SHADOW_MARGIN = 2.5;
const ATTRIBUTES = ["position", "normal", "color"] as const;

export interface Part {
  readonly geometry: BufferGeometry;
  readonly spots: readonly Placement[];
}

const castsShadow = ({ x, z }: Placement) =>
  x > FENCE_LINE.west - SHADOW_MARGIN && x < FENCE_LINE.east + SHADOW_MARGIN && z > FENCE_LINE.north - SHADOW_MARGIN && z < FENCE_LINE.south + SHADOW_MARGIN;

/** One copy turned into world space, with only what the toon material reads, and `lift`: height above its own ground, for wind. */
function bakedCopy(geometry: BufferGeometry, spot: Placement, matrix: Matrix4): BufferGeometry {
  const copy = new BufferGeometry();
  for (const name of ATTRIBUTES) copy.setAttribute(name, geometry.getAttribute(name).clone());
  const position = geometry.getAttribute("position");
  copy.setIndex(geometry.index ? geometry.index.clone() : Array.from({ length: position.count }, (_, index) => index));
  copy.applyMatrix4(matrixOf(geometry, spot, matrix));
  const lift = new Float32Array(position.count);
  const placed = copy.getAttribute("position");
  for (let index = 0; index < lift.length; index += 1) lift[index] = Math.max(0, placed.getY(index) - (spot.y ?? 0));
  return copy.setAttribute("lift", new BufferAttribute(lift, 1));
}

/** Many copies of many models, baked into one mesh per block (and per shadow or none), so a block of scenery is one draw. */
export function baked(parts: readonly Part[], material: Material, { castShadow = true, chunked = true }: Copies = {}): Group {
  const blocks = new Map<string, BufferGeometry[]>();
  const matrix = new Matrix4();
  for (const { geometry, spots } of parts) {
    for (const spot of spots) {
      const shadow = castShadow && castsShadow(spot);
      const key = `${chunked ? `${Math.floor(spot.x / BAKED_BLOCK)},${Math.floor(spot.z / BAKED_BLOCK)}` : "all"},${shadow}`;
      const block = blocks.get(key) ?? [];
      block.push(bakedCopy(geometry, spot, matrix));
      blocks.set(key, block);
    }
  }
  const group = new Group();
  for (const [key, pieces] of blocks) {
    // Every copy carries the same four attributes and an index, which is all merging needs.
    const merged = mergeGeometries(pieces);
    merged.computeBoundingSphere();
    const mesh = new Mesh(merged, material);
    mesh.castShadow = key.endsWith("true");
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
