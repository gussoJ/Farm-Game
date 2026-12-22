// Long grass and old wheat on the tiles of the east field that are still overgrown. They go down when a tile is cleared.
import { BufferAttribute, type BufferGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tileCenter } from "../../../shared/field";
import type { Models } from "../art/models";
import { hash } from "../art/noise";
import { toonMaterial } from "../art/toon";
import { withNight } from "./seeThrough";
import { swayingBaked } from "./wind";

/** The tufts on one tile: which model, where from its middle in meters, how big. Spread to the edges, so the tile reads as gone wild. */
const TUFTS: readonly (readonly [model: string, x: number, z: number, size: number])[] = [
  ["Grass", -0.38, -0.32, 1.05],
  ["Grass_Short", 0.36, -0.34, 1.4],
  ["Grass", 0.1, 0.38, 0.9],
  ["Plant_1", -0.4, 0.36, 0.8],
  ["Grass_Short", 0.42, 0.3, 1.25],
  ["Wheat_4", -0.02, -0.02, 0.85],
];
/** How quickly tufts go down once a tile is cleared, per second. */
const CLEAR_RATE = 6;
const UP = new Vector3(0, 1, 0);

/** One tile's tufts as a single shape, with `lift` for the wind. */
function tuft(models: Models): BufferGeometry {
  const pieces = TUFTS.map(([model, x, z, size], index) => {
    const piece = models.prop(model).clone();
    for (const name of Object.keys(piece.attributes)) if (!["position", "normal", "color"].includes(name)) piece.deleteAttribute(name);
    return piece.applyMatrix4(new Matrix4().compose(new Vector3(x, 0, z), new Quaternion().setFromAxisAngle(UP, hash(index, 21) * Math.PI * 2), new Vector3(size, size, size)));
  });
  const merged = mergeGeometries(pieces.map((piece) => (piece.index ? piece.toNonIndexed() : piece)));
  const position = merged.getAttribute("position");
  const lift = new Float32Array(position.count);
  for (let index = 0; index < lift.length; index += 1) lift[index] = Math.max(0, position.getY(index));
  return merged.setAttribute("lift", new BufferAttribute(lift, 1));
}

export function createWilds(models: Models, count: number) {
  const mesh = new InstancedMesh(tuft(models), withNight(swayingBaked(toonMaterial())), count);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  const height = new Float32Array(count).fill(-1);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const size = new Vector3();
  let moved = false;
  return {
    mesh,
    /** Whether a tile is overgrown on land that is owned. On land not owned, the wild field itself stands there. */
    set(tile: number, isWild: boolean, seconds: number): void {
      const goal = Number(isWild);
      const before = height[tile] ?? 0;
      const now = before < 0 ? goal : Math.abs(goal - before) < 0.01 ? goal : before + (goal - before) * (1 - Math.exp(-CLEAR_RATE * seconds));
      if (now === before) return;
      height[tile] = now;
      const { x, z } = tileCenter(tile);
      turn.setFromAxisAngle(UP, Math.floor(hash(tile, 23) * 4) * (Math.PI / 2));
      mesh.setMatrixAt(tile, matrix.compose(at.set(x, 0, z), turn, size.set(now > 0 ? 1 : 0, now, now > 0 ? 1 : 0)));
      moved = true;
    },
    update(): void {
      if (!moved) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      moved = false;
    },
  };
}
