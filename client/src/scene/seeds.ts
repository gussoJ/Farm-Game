import { Color, DynamicDrawUsage, Euler, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { SHOOTER } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import type { Pose } from "../net/interpolation";

const MAX_SEEDS = 64;
const HEIGHT = 1.05;
/** Where the barrel ends, ahead of the player, in meters. */
const MUZZLE = 0.7;
/** Bright enough to glow. */
const GLOW = 3;
const SHAPE = new Vector3(2.6, 0.8, 0.8);

interface Seed extends Pose {
  readonly range: number;
}

/** Flying seeds. The server decides what they hit; these are only the picture. */
export function createSeeds() {
  const mesh = new InstancedMesh(
    new IcosahedronGeometry(0.075, 1),
    new MeshBasicMaterial({ color: new Color(PALETTE.gold).multiplyScalar(GLOW) }),
    MAX_SEEDS,
  );
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  let seeds: readonly Seed[] = [];
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const position = new Vector3();

  return {
    mesh,
    add({ x, z, angle }: Pose): void {
      const start = { x: x + Math.cos(angle) * MUZZLE, z: z + Math.sin(angle) * MUZZLE, angle };
      seeds = [...seeds, { ...start, range: SHOOTER.range - MUZZLE }].slice(-MAX_SEEDS);
    },
    /** Removes the seed that just hit something at `at`. */
    stop(at: Point): void {
      const gap = (seed: Seed) => Math.hypot(seed.x - at.x, seed.z - at.z);
      const closest = [...seeds].sort((a, b) => gap(a) - gap(b))[0];
      seeds = seeds.filter((seed) => seed !== closest);
    },
    update(seconds: number): void {
      const step = SHOOTER.speed * seconds;
      seeds = seeds
        .map((seed) => ({
          ...seed,
          x: seed.x + Math.cos(seed.angle) * step,
          z: seed.z + Math.sin(seed.angle) * step,
          range: seed.range - step,
        }))
        .filter((seed) => seed.range > 0);
      mesh.count = seeds.length;
      seeds.forEach((seed, index) => {
        turn.setFromEuler(euler.set(0, -seed.angle, 0));
        mesh.setMatrixAt(index, matrix.compose(position.set(seed.x, HEIGHT, seed.z), turn, SHAPE));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
