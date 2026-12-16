import { BufferAttribute, Color, DynamicDrawUsage, InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, Quaternion, Euler, Vector2, Vector3 } from "three";
import { hash, noise } from "../art/noise";

const ROOM = 48;
/** Yellow at the heart and red at the tip. Bright enough to glow, and more red than it looks, because the tone curve pales it. */
const HEART = new Color(3.1, 1.25, 0.1);
const TIP = new Color(2.3, 0.32, 0.03);
/** A tongue of fire one meter tall: how wide it is at each height. */
const OUTLINE = [
  [0.08, 0],
  [0.2, 0.14],
  [0.19, 0.34],
  [0.1, 0.66],
  [0.001, 1],
] as const;
/** How fast a flame licks. */
const SPEED = 5.5;

function tongue(): LatheGeometry {
  const geometry = new LatheGeometry(OUTLINE.map(([width, height]) => new Vector2(width, height)), 6);
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let index = 0; index < position.count; index += 1) {
    const height = position.getY(index);
    // The tip leans over, so the flame is never a plain cone.
    position.setX(index, position.getX(index) + height * height * 0.16);
    color.lerpColors(HEART, TIP, Math.min(1, height * 1.3)).toArray(colors, index * 3);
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
    /** One flame of about this height, flickering in its own rhythm. `width` 1 is a slim tongue. */
    draw(x: number, y: number, z: number, height: number, width = 1): void {
      if (mesh.count === ROOM || height < 0.02) return;
      const own = hash(mesh.count, 17) * 100;
      const lick = noise(clock * SPEED + own, own);
      const sway = noise(clock * SPEED * 0.6, own + 40) - 0.5;
      turn.setFromEuler(euler.set(sway * 0.35, own + clock * 0.9, (lick - 0.5) * 0.4));
      const across = height * width * (1.1 - lick * 0.3);
      size.set(across, height * (0.7 + lick * 0.55), across);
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
