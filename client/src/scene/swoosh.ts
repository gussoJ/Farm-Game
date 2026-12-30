import { Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Point, Slot } from "../../../shared/state";
import { PLAYER_SLOTS, WOBBLER } from "../../../shared/tuning";
import { PALETTE, SLUG_COLORS } from "../art/palette";

/** Seconds a swoosh is seen, and the share of them in which its front crosses the arc. */
const SEEN = { seconds: 0.24, sweep: 0.5 } as const;
/** Meters above the ground, about where the toy passes. */
const HEIGHT = 0.95;

const vertexShader = /* glsl */ `
  varying vec2 spot;
  void main() {
    spot = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/** A piece of a ring exactly as wide and as deep as a swing hits, filled from the side it came from, thin at its tail and brightest at its front. */
const fragmentShader = /* glsl */ `
  uniform float age;
  uniform float side;
  uniform vec3 pink;
  uniform vec3 light;
  varying vec2 spot;
  const float REACH = ${WOBBLER.reach.toFixed(3)};
  const float HALF = ${(WOBBLER.arc / 2).toFixed(4)};
  void main() {
    float away = length(spot) / REACH;
    // 0 where the swing begins and 1 where it ends.
    float along = 0.5 - side * atan(spot.y, spot.x) / (2.0 * HALF);
    float front = min(1.0, age / ${SEEN.sweep.toFixed(2)});
    // From 0 at the front to 1 where it thins out: the whole arc by the end.
    float behind = (front - along) / max(0.25, front);
    if (away > 1.0 || along < 0.0 || along > 1.0 || behind < 0.0) discard;
    // Pointed at both ends, like a slice of moon.
    float thick = 1.9 * behind * (1.0 - behind);
    float soft = fwidth(away) + 0.004;
    float body = smoothstep(1.0 - thick - soft, 1.0 - thick * 0.75, away) * (1.0 - smoothstep(1.0 - 2.0 * soft, 1.0, away));
    float gone = 1.0 - smoothstep(${SEEN.sweep.toFixed(2)}, 1.0, age);
    float alpha = body * gone * (0.9 - 0.45 * behind);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(mix(pink, light, smoothstep(0.86, 0.99, away) * (1.0 - behind)), alpha);
  }
`;

/** The arc each player's swing cuts through the air: what is inside it is what was hit. */
export function createSwooshes(feet: (slot: Slot) => Point) {
  const group = new Group();
  const plane = new PlaneGeometry(WOBBLER.reach * 2, WOBBLER.reach * 2).rotateX(-Math.PI / 2);
  const swooshes = PLAYER_SLOTS.map((slot) => {
    const uniforms = {
      age: { value: 0 },
      side: { value: 1 },
      pink: { value: new Color(SLUG_COLORS.body).multiplyScalar(1.3) },
      light: { value: new Color(PALETTE.cream).multiplyScalar(1.5) },
    };
    const mesh = new Mesh(plane, new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: DoubleSide }));
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    return { slot, mesh, uniforms };
  });
  return {
    group,
    /** A swing along `angle`, from the right (1) or from the left (-1). */
    show(slot: Slot, angle: number, side: 1 | -1): void {
      const swoosh = swooshes.find((each) => each.slot === slot);
      if (!swoosh) return;
      swoosh.uniforms.age.value = 0;
      swoosh.uniforms.side.value = side;
      swoosh.mesh.rotation.y = -angle;
      swoosh.mesh.visible = true;
    },
    /** It goes along with whoever swung, as the toy does. */
    update(seconds: number): void {
      for (const { slot, mesh, uniforms } of swooshes) {
        if (!mesh.visible) continue;
        uniforms.age.value += seconds / SEEN.seconds;
        mesh.visible = uniforms.age.value < 1;
        const { x, z } = feet(slot);
        mesh.position.set(x, HEIGHT, z);
      }
    },
    reset(): void {
      for (const { mesh } of swooshes) mesh.visible = false;
    },
  };
}
