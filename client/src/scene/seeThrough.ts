// Trees and other big things that stand between the camera and the player are drawn see-through, in a dither, around the player.
import { type Material, Vector2 as Point2 } from "three";

/** Radius of the see-through hole, as a share of the screen's height, and the width of its soft edge. */
export const HOLE = { radius: 0.24, soft: 0.1 } as const;

/** Where the player is on screen (drawing-buffer pixels), how deep, and how big the hole is. Set by the stage every frame. */
export const seeThrough = {
  center: { value: new Point2(-1e4, -1e4) },
  depth: { value: 0 },
  radius: { value: 1 },
  soft: { value: 1 },
};

const DITHER = /* glsl */ `
  // Interleaved gradient noise: a fine, irregular dither that reads as a soft fade, not a screen door.
  float order = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float inHole = 1.0 - smoothstep(seeRadius - seeSoft, seeRadius, distance(gl_FragCoord.xy, seeCenter));
  if (gl_FragCoord.z < seeDepth && order < inHole) discard;
`;

/** Makes a material drop pixels in front of the player. Its shadows are untouched. */
export function withSeeThrough<M extends Material>(material: M): M {
  // Wrapped shaders all print the same, so each wrapper names itself in the program key.
  const inner = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${inner}|seeThrough`;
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

/** How far night is, from 0 to 1. Set by the ground each frame. */
export const nightShade = { value: 0 };
/** How far night drains the colors of plants and things toward moonlit blue. */
const NIGHT_DRAIN = 0.55;

/** Drains a material's colors toward moonlit blue at night, as the ground does. */
export function withNight<M extends Material>(material: M): M {
  const inner = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${inner}|night`;
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms["nightShade"] = nightShade;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float nightShade;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.4, 0.55, 1.0), nightShade * ${NIGHT_DRAIN.toFixed(2)});`,
      );
  };
  return material;
}
