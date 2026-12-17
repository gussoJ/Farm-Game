import { type BufferGeometry, Euler, Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3 } from "three";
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
