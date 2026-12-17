import { CircleGeometry, Color, Mesh } from "three";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import type { Placement } from "./layout";

/** The water's color: dark, so it reads as deep and never glows at night. */
const WATER = new Color(PALETTE.slate).lerp(new Color(PALETTE.pine), 0.35).multiplyScalar(0.55);
/** How bright the soft glint of sky on the water gets, and how slowly it drifts. */
const GLINT = { strength: 0.12, drift: 0.12 } as const;
/** The water sits just above the pond model's own discs, inside its ring of stones, in meters. */
const SURFACE = { y: 0.08, inset: 0.95 } as const;

/** Dark water with a slow glint and faint ripples, laid over the pond. */
export function createWater(pond: Placement & { readonly size: readonly [number, number, number] }) {
  const material = toonMaterial();
  material.vertexColors = false;
  material.color = WATER;
  const time = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms["waterTime"] = time;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vSurface;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = position.xz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vSurface;\nuniform float waterTime;").replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `#include <emissivemap_fragment>
      // A soft patch of sky toward the back of the pond, crossed by slow ripples.
      float sky = 1.0 - smoothstep(0.0, 0.42, length((vSurface - vec2(-0.12, -0.2)) * vec2(1.0, 1.8)));
      float ripple = 0.5 + 0.5 * sin(length(vSurface - vec2(0.3, -0.2)) * 26.0 - waterTime * 1.6);
      float glint = sky * (0.55 + 0.45 * ripple) * (0.7 + 0.3 * sin(waterTime * ${GLINT.drift.toFixed(2)} * 6.28));
      totalEmissiveRadiance += vec3(0.75, 0.82, 0.95) * glint * ${GLINT.strength.toFixed(2)};`,
    );
  };
  const mesh = new Mesh(new CircleGeometry(0.5, 40).rotateX(-Math.PI / 2), material);
  mesh.position.set(pond.x, SURFACE.y, pond.z);
  mesh.rotation.y = pond.turn ?? 0;
  mesh.scale.set(pond.size[0] * SURFACE.inset, 1, pond.size[2] * SURFACE.inset);
  mesh.receiveShadow = true;
  return {
    mesh,
    tick(seconds: number): void {
      time.value += seconds;
    },
  };
}
