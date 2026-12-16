import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import type { Point } from "../../../shared/state";
import { SHOOTER } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import type { Pose } from "../net/interpolation";

const MAX_SEEDS = 64;
/** Seeds settle to this height, in the middle of a slug. */
const HEIGHT = 0.6;
/** Seconds a seed takes to glide from the barrel onto the path the server has it on. */
const SETTLE_SECONDS = 0.16;
/** Bright enough to glow. */
const GLOW = 3;
const SHAPE = new Vector3(2.6, 0.8, 0.8);
/** Longest a trail gets, in meters. */
const TRAIL = 1.5;
const UP = new Vector3(0, 1, 0);

interface Seed {
  x: number;
  z: number;
  angle: number;
  /** Where it was drawn leaving the barrel, compared to where the server started it. */
  readonly offset: Vector3;
  flown: number;
  /** Meters left. Nothing left means this one is free. */
  range: number;
}

/** A streak that starts at 0 and thins out toward -x, see-through at its tail. */
function trail(): BufferGeometry {
  const cone = new ConeGeometry(0.06, 1, 5, 1, true).rotateZ(Math.PI / 2).translate(-0.5, 0, 0);
  const position = cone.getAttribute("position");
  const colors = Array.from({ length: position.count }, (_, index) => [1, 1, 1, 0.75 * (1 + position.getX(index))]).flat();
  return cone.setAttribute("color", new Float32BufferAttribute(colors, 4));
}

/** Flying seeds. The server decides what they hit; these are only the picture. */
export function createSeeds() {
  const many = (geometry: BufferGeometry, material: Material) => {
    const mesh = new InstancedMesh(geometry, material, MAX_SEEDS);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  };
  const color = new Color(PALETTE.gold).multiplyScalar(GLOW);
  const bodies = many(new IcosahedronGeometry(0.075, 1), new MeshBasicMaterial({ color }));
  const trails = many(trail(), new MeshBasicMaterial({ color, vertexColors: true, transparent: true, depthWrite: false }));
  const group = new Group();
  group.add(bodies, trails);

  const pool = Array.from({ length: MAX_SEEDS }, (): Seed => ({ x: 0, z: 0, angle: 0, offset: new Vector3(), flown: 0, range: 0 }));
  let next = 0;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const stretch = new Vector3();

  function place(seed: Seed, index: number): void {
    const unsettled = Math.max(0, 1 - seed.flown / (SHOOTER.speed * SETTLE_SECONDS));
    at.set(seed.x, HEIGHT, seed.z).addScaledVector(seed.offset, unsettled);
    turn.setFromAxisAngle(UP, -seed.angle);
    bodies.setMatrixAt(index, matrix.compose(at, turn, SHAPE));
    trails.setMatrixAt(index, matrix.compose(at, turn, stretch.set(Math.min(TRAIL, seed.flown + 0.1), 1, 1)));
  }

  return {
    group,
    /** Sends a seed along the server's path. It is drawn leaving the barrel at `muzzle`. */
    add({ x, z, angle }: Pose, muzzle: Vector3): void {
      const seed = pool[next];
      next = (next + 1) % MAX_SEEDS;
      if (!seed) return;
      const ahead = Math.hypot(muzzle.x - x, muzzle.z - z);
      Object.assign(seed, { x: x + Math.cos(angle) * ahead, z: z + Math.sin(angle) * ahead, angle, flown: 0, range: SHOOTER.range - ahead });
      seed.offset.set(muzzle.x - seed.x, muzzle.y - HEIGHT, muzzle.z - seed.z);
    },
    /** Removes the seed that just hit something at `at`. */
    stop(at: Point): void {
      let closest: Seed | undefined;
      let gap = Infinity;
      for (const seed of pool) {
        const distance = seed.range > 0 ? Math.hypot(seed.x - at.x, seed.z - at.z) : Infinity;
        if (distance < gap) [closest, gap] = [seed, distance];
      }
      if (closest) closest.range = 0;
    },
    update(seconds: number): void {
      const step = SHOOTER.speed * seconds;
      let drawn = 0;
      for (const seed of pool) {
        if (seed.range <= 0) continue;
        seed.x += Math.cos(seed.angle) * step;
        seed.z += Math.sin(seed.angle) * step;
        seed.flown += step;
        seed.range -= step;
        if (seed.range <= 0) continue;
        place(seed, drawn);
        drawn += 1;
      }
      bodies.count = drawn;
      trails.count = drawn;
      bodies.instanceMatrix.needsUpdate = true;
      trails.instanceMatrix.needsUpdate = true;
    },
  };
}
