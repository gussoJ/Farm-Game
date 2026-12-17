// Trees and other big things that stand between the camera and the player are drawn see-through, in a dither, around the player.
import type { Material, Vector2 } from "three";
import { Vector2 as Point2 } from "three";

/** Radius of the see-through hole, as a share of the screen's height, and the width of its soft edge. */
export const HOLE = { radius: 0.13, soft: 0.05 } as const;

/** Where the player is on screen (drawing-buffer pixels), how deep, and how big the hole is. Set by the stage every frame. */
export const seeThrough = {
  center: { value: new Point2(-1e4, -1e4) as Vector2 },
  depth: { value: 0 },
  radius: { value: 1 },
  soft: { value: 1 },
};

const DITHER = /* glsl */ `
  // A 4 by 4 ordered dither: the share of pixels dropped grows toward the middle of the hole.
  const float bayer[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float order = (bayer[int(cell.x + cell.y * 4.0)] + 0.5) / 16.0;
  float inHole = 1.0 - smoothstep(seeRadius - seeSoft, seeRadius, distance(gl_FragCoord.xy, seeCenter));
  if (gl_FragCoord.z < seeDepth && order < inHole * 0.8) discard;
`;

/** Makes a material drop pixels in front of the player. Its shadows are untouched. */
export function withSeeThrough<M extends Material>(material: M): M {
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, { seeCenter: seeThrough.center, seeDepth: seeThrough.depth, seeRadius: seeThrough.radius, seeSoft: seeThrough.soft });
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec2 seeCenter;\nuniform float seeDepth;\nuniform float seeRadius;\nuniform float seeSoft;")
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${DITHER}`);
  };
  return material;
}
