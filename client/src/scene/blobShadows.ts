import { CircleGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial } from "three";
import type { Point } from "../../../shared/state";
import { NIGHT_MAX_CROWS, NIGHT_MAX_SLUGS, PLAYER_SLOTS } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import { isOnField } from "./ground";
import { roomFor } from "./room";

/** Room at first: crows have two each, and some are still on their way out. The rest is for tomatoes in the air. A pool that is full doubles. */
const CAPACITY = NIGHT_MAX_SLUGS + PLAYER_SLOTS.length + NIGHT_MAX_CROWS * 4 + 12;
const DARKNESS = 0.5;
/** Just above the grass, and above the furrows on the field, in meters. */
const ON_GRASS = 0.03;
const ON_SOIL = 0.16;

/**
 * Soft round patches. Everything that flies always has one, right below it, to show where it is.
 * Everyone who walks gets one only when real shadows are switched off. Nobody should seem to float.
 */
export function createBlobShadows() {
  const disc = new CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const ink = new Color(PALETTE.mud).multiplyScalar(0.3);
  // The first point is the middle, and the rest are the rim.
  const colors = Array.from({ length: disc.getAttribute("position").count }, (_, index) => [...ink.toArray(), index === 0 ? DARKNESS : 0]).flat();
  disc.setAttribute("color", new Float32BufferAttribute(colors, 4));
  const mesh = new InstancedMesh(disc, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), CAPACITY);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  const matrix = new Matrix4();

  return {
    mesh,
    /** Must run first each frame. */
    clear(): void {
      mesh.count = 0;
    },
    put(spot: Point, size: number): void {
      roomFor(mesh, mesh.count);
      matrix.makeScale(size, 1, size).setPosition(spot.x, isOnField(spot, 0) ? ON_SOIL : ON_GRASS, spot.z);
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
