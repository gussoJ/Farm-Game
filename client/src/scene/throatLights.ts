import { AdditiveBlending, CircleGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial } from "three";
import type { Point } from "../../../shared/state";
import { MOST_SPITTERS } from "../../../shared/tuning";
import { isOnField } from "./layout";
import { nightShade } from "./seeThrough";

/** Twice what the rules allow at once, so one that is leaving never takes the place of one that came. */
const CAPACITY = MOST_SPITTERS * 2;
/** Half the pool's size in meters while the throat only smolders, and what a full windup adds. */
const REACH = { rest: 1.5, windup: 1.2 } as const;
/** The middle at full windup, as a share of the throat's own light. The ground is wide, so it stays short of what blooms. */
const BRIGHTNESS = 0.6;
/** Just above the patches of shadow, on grass and on the field's furrows, in meters. */
const ON_GRASS = 0.04;
const ON_SOIL = 0.17;

/**
 * A soft pool of the throat's own light on the ground below every spitter, so one that stands back in the dark
 * can be found, and its windup read from far off. Only at night. One draw for all.
 */
export function createThroatLights(color: Color) {
  const disc = new CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  // The first point is the middle. The light is added to the ground, so a black rim fades to nothing.
  const shares = Array.from({ length: disc.getAttribute("position").count }, (_, index) => (index === 0 ? [1, 1, 1] : [0, 0, 0])).flat();
  disc.setAttribute("color", new Float32BufferAttribute(shares, 3));
  const mesh = new InstancedMesh(disc, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }), CAPACITY);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const matrix = new Matrix4();
  const tint = new Color(0, 0, 0);
  // Made now, so the first spitter of a night does not ask for a new shader.
  mesh.setColorAt(0, tint);

  return {
    mesh,
    /** Must run first each frame. */
    clear(): void {
      mesh.count = 0;
    },
    /** `glow` is how brightly the throat is lit, from 0 to 1. */
    put(spot: Point, glow: number): void {
      if (mesh.count >= CAPACITY) return;
      const size = REACH.rest + REACH.windup * glow;
      matrix.makeScale(size, 1, size).setPosition(spot.x, isOnField(spot, 0) ? ON_SOIL : ON_GRASS, spot.z);
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count, tint.copy(color).multiplyScalar(glow * BRIGHTNESS * nightShade.value));
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
