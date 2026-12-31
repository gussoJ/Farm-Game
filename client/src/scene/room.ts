import { InstancedBufferAttribute, type InstancedMesh } from "three";

/** The same numbers, with room for `room` instances. */
function wider(old: InstancedBufferAttribute, room: number): InstancedBufferAttribute {
  const numbers = new Float32Array(room * old.itemSize);
  numbers.set(old.array);
  return new InstancedBufferAttribute(numbers, old.itemSize).setUsage(old.usage);
}

/**
 * Makes sure instance number `index` fits in the mesh. A full mesh doubles its room and keeps what it holds, so nothing built or
 * fired is ever left out, however much a farm has: what instancesOf in garden.ts does for a batch.
 */
export function roomFor(mesh: InstancedMesh, index: number): void {
  const had = mesh.instanceMatrix.count;
  if (index < had) return;
  let room = Math.max(1, had);
  while (room <= index) room *= 2;
  mesh.instanceMatrix = wider(mesh.instanceMatrix, room);
  if (mesh.instanceColor) mesh.instanceColor = wider(mesh.instanceColor, room);
}
