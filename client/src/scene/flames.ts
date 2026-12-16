import { BufferAttribute, Color, DynamicDrawUsage, InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, Quaternion, Euler, Vector2, Vector3 } from "three";
import { hash, noise } from "../art/noise";
import { PALETTE } from "../art/palette";

const ROOM = 48;
/** Bright enough to glow. */
const GLOW = 2.1;
/** A tongue of fire one meter tall: how wide it is at each height. */
const OUTLINE = [
  [0.02, 0],
  [0.24, 0.14],
  [0.27, 0.32],
  [0.17, 0.62],
  [0.001, 1],
] as const;
/** How fast a flame licks. */
const SPEED = 5.5;

function tongue(): LatheGeometry {
  const geometry = new LatheGeometry(OUTLINE.map(([width, height]) => new Vector2(width, height)), 6);
  const position = geometry.getAttribute("position");
  const low = new Color(PALETTE.gold).multiplyScalar(GLOW);
  const high = new Color(PALETTE.carrot).lerp(new Color(PALETTE.red), 0.25).multiplyScalar(GLOW);
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let index = 0; index < position.count; index += 1) {
    const height = position.getY(index);
    // The tip leans over, so the flame is never a plain cone.
    position.setX(index, position.getX(index) + height * height * 0.16);
    color.lerpColors(low, high, Math.min(1, height * 1.25)).toArray(colors, index * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

/** Every fire on the farm in one draw. Filled afresh each frame. */
export function createFlames() {
  const geometry = tongue();
  const material = new MeshBasicMaterial({ vertexColors: true });
  const mesh = new InstancedMesh(geometry, material, ROOM);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const place = new Vector3();
  const size = new Vector3();
  let clock = 0;

  return {
    mesh,
    clear(seconds: number): void {
      clock += seconds;
      mesh.count = 0;
    },
    /** One flame of about this height, flickering in its own rhythm. */
    draw(x: number, y: number, z: number, height: number): void {
      if (mesh.count === ROOM || height < 0.02) return;
      const own = hash(mesh.count, 17) * 100;
      const lick = noise(clock * SPEED + own, own);
      const sway = noise(clock * SPEED * 0.6, own + 40) - 0.5;
      turn.setFromEuler(euler.set(sway * 0.35, own + clock * 0.9, (lick - 0.5) * 0.4));
      size.set(height * (1.05 - lick * 0.25), height * (0.7 + lick * 0.55), height * (1.05 - lick * 0.25));
      mesh.setMatrixAt(mesh.count, matrix.compose(place.set(x, y, z), turn, size));
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

export type Flames = ReturnType<typeof createFlames>;
