import { type BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, type MeshToonMaterial } from "three";
import type { Quality } from "../../../shared/state";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";

/** What the shader reads for each quality: 0 plain, 1 good with a slow shine, 2 golden. */
export const QUALITY_LOOK: Readonly<Record<Quality, number>> = { normal: 0, good: 1, golden: 2 };
/** Good crops are drawn this much bigger, golden ones a little more. */
export const QUALITY_SIZE: Readonly<Record<Quality, number>> = { normal: 1, good: 1.14, golden: 1.2 };
const GOLD = new Color(PALETTE.gold);
/** Inside a bitten crop: its own color, paler. */
const FLESH = new Color(PALETTE.cream);

const glslColor = (color: Color) => `vec3(${color.r.toFixed(3)}, ${color.g.toFixed(3)}, ${color.b.toFixed(3)})`;

const VERTEX_HEAD = /* glsl */ `
attribute vec2 _look;
uniform float lookTime;
varying vec2 vLook;
varying vec3 vObject;
varying float vSweep;
`;
const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vLook = _look;
vObject = position;
vec4 lookWorld = modelMatrix * instanceMatrix * vec4(position, 1.0);
vSweep = sin((lookWorld.x + lookWorld.y * 1.6 + lookWorld.z) * 2.2 - lookTime * 1.7);
`;
const FRAGMENT_HEAD = /* glsl */ `
uniform float lookSize;
uniform vec3 lookMiddle;
varying vec2 vLook;
varying vec3 vObject;
varying float vSweep;
// How close this point is to the nearest bite, 1 at its edge or inside. Up to four bites, each growing in turn as the meal goes on.
float bitten(float eaten) {
  float closest = 0.0;
  for (int bite = 0; bite < 4; bite++) {
    float size = clamp(eaten * 4.0 - float(bite), 0.0, 1.0);
    if (size <= 0.0) break;
    float turn = float(bite) * 2.4 + 0.6;
    vec3 middle = lookMiddle + vec3(cos(turn), 0.25 - 0.18 * float(bite), sin(turn)) * lookSize * vec3(0.95, 1.0, 0.95);
    closest = max(closest, 1.0 - (distance(vObject, middle) - lookSize * 0.5 * size) / (lookSize * 0.12));
  }
  return closest;
}
`;
const BITES = /* glsl */ `
#include <clipping_planes_fragment>
if (bitten(vLook.y) > 1.0) discard;
`;
const SHINE = /* glsl */ `
#include <color_fragment>
{
  float golden = step(1.5, vLook.x);
  float good = step(0.5, vLook.x);
  float light = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  // Only the fruit: leaves are greener than they are red.
  float fruit = smoothstep(-0.05, 0.12, diffuseColor.r - diffuseColor.g);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColor(GOLD)} * (0.45 + light * 0.6), golden * fruit * 0.85);
  diffuseColor.rgb *= 1.0 + good * fruit * 0.1;
  diffuseColor.rgb += smoothstep(0.7, 0.97, vSweep) * good * (0.3 + 0.25 * golden) * (0.4 + 0.6 * fruit);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColor(FLESH)}, clamp(bitten(vLook.y), 0.0, 1.0) * 0.6);
}
`;

/**
 * The material of plants and picked crops: a shine on good ones, gold on golden ones, and bites out of one a slug is eating.
 * Each instance reads `_look`: quality (as QUALITY_LOOK) and how much is eaten, from 0 to 1. Both sides are drawn, so a bite shows the inside.
 */
export function cropMaterial(geometry: BufferGeometry, time: { value: number }): MeshToonMaterial {
  geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere;
  const material = toonMaterial();
  material.side = DoubleSide;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { lookTime: time, lookSize: { value: sphere?.radius ?? 1 }, lookMiddle: { value: sphere?.center.clone() } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`).replace("#include <begin_vertex>", VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <clipping_planes_fragment>", BITES)
      .replace("#include <color_fragment>", SHINE);
  };
  return material;
}

/** A copy of `geometry` with room for `count` instances' looks. The copy keeps the shared model untouched. */
export function withLooks(geometry: BufferGeometry, count: number): { readonly geometry: BufferGeometry; readonly looks: InstancedBufferAttribute } {
  const copy = geometry.clone();
  const looks = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
  copy.setAttribute("_look", looks);
  return { geometry: copy, looks };
}
