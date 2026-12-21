import { Color, type MeshToonMaterial } from "three";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";

/** Soil from tired to rich: pale, plain, dark, darkest. Wet soil is these, darker still and with water in the hollows. */
const LEVEL_TINTS = [0.32, 0, 0.45, 0.82] as const;
// Light enough that watered plain soil stays paler than dry rich soil, so puddles say wet and the shade says the level.
const WET_SHADE = 0.75;
/** An earthworm: salmon, not the slugs' pink, and much smaller. */
const WORM = new Color(PALETTE.red).lerp(new Color(PALETTE.cream), 0.42);
const STRAW = new Color(PALETTE.gold).lerp(new Color(PALETTE.wood), 0.25);
const PUDDLE = new Color(PALETTE.blue).lerp(new Color(PALETTE.slate), 0.5);

const pale = new Color(PALETTE.soil).lerp(new Color(PALETTE.cream), LEVEL_TINTS[0]);
const plain = new Color(PALETTE.soil);
const dark = new Color(PALETTE.soil).lerp(new Color(PALETTE.mud), LEVEL_TINTS[2]);
const darkest = new Color(PALETTE.soil).lerp(new Color(PALETTE.mud), LEVEL_TINTS[3]);
const LEVELS = [pale, plain, dark, darkest] as const;

/** The color of a tile with soil `level` (0 to 3, in between while it changes) and `wetness` (0 to 1). */
export function soilColor(level: number, wetness: number, target: Color): Color {
  const low = Math.min(2, Math.max(0, Math.floor(level)));
  target.lerpColors(LEVELS[low] ?? plain, LEVELS[low + 1] ?? darkest, Math.min(1, Math.max(0, level - low)));
  return target.multiplyScalar(1 - (1 - WET_SHADE) * wetness);
}

const glslColor = (color: Color) => `vec3(${color.r.toFixed(3)}, ${color.g.toFixed(3)}, ${color.b.toFixed(3)})`;

/** Hashes and a cell pattern for cracks, crumbs and straw. */
const PATTERNS = /* glsl */ `
uniform float soilTime;
varying vec4 vGround;
varying vec3 vLocal;
float soilHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 soilHash2(vec2 p) { return vec2(soilHash(p), soilHash(p + 19.19)); }
// Distance to the nearest edge between cells: thin lines where two cells meet, like dry mud cracking.
float crackEdge(vec2 p) {
  vec2 cell = floor(p);
  vec2 inside = fract(p);
  float first = 8.0;
  float second = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 side = vec2(float(x), float(y));
    float away = length(side + soilHash2(cell + side) - inside);
    second = min(second, max(first, away));
    first = min(first, away);
  }
  return second - first;
}
// Round specks scattered one or none to a cell. Returns 1 inside one, and its own random number in \`which\`.
float speck(vec2 p, float share, float size, out float which) {
  vec2 cell = floor(p);
  which = soilHash(cell + 3.7);
  vec2 middle = 0.2 + 0.6 * soilHash2(cell);
  return step(1.0 - share, soilHash(cell + 9.1)) * (1.0 - smoothstep(size * 0.7, size, length(fract(p) - middle)));
}
// Short strokes of straw, each at its own angle.
float straw(vec2 p) {
  vec2 cell = floor(p);
  float angle = soilHash(cell) * 3.1416;
  vec2 along = vec2(cos(angle), sin(angle));
  vec2 from = fract(p) - 0.5;
  float t = clamp(dot(from, along), -0.32, 0.32);
  return step(0.35, soilHash(cell + 5.3)) * (1.0 - smoothstep(0.05, 0.085, length(from - along * t)));
}
`;

/** Cracks on tired soil, crumbs and a worm on rich soil, straw on composted soil, water in the hollows of wet soil. */
const MARKS = /* glsl */ `
#include <color_fragment>
{
  vec2 p = vLocal.xz;
  float level = vGround.x;
  float seed = vGround.w * 31.0;
  float hollow = 1.0 - smoothstep(0.1, 0.5, vLocal.y / 0.13);
  float tired = 1.0 - smoothstep(0.15, 0.75, level);
  float crack = 1.0 - smoothstep(0.02, 0.045, crackEdge(p * 2.6 + seed));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42, crack * tired);
  float which;
  // Full strength from good soil on, and cells twice as wide so each crumb reads from the camera.
  float rich = smoothstep(1.5, 2.0, level);
  float crumb = speck(p * 2.75 + seed, 0.3 + 0.35 * smoothstep(2.4, 3.0, level), 0.3, which) * rich;
  diffuseColor.rgb = mix(diffuseColor.rgb, which > 0.5 ? diffuseColor.rgb * 1.55 : diffuseColor.rgb * 0.55, crumb);
  float worm = smoothstep(2.6, 2.95, level);
  vec2 start = (soilHash2(vec2(seed, 1.0)) - 0.5) * 0.5;
  float x = p.x - start.x + 0.04 * sin(soilTime * 0.7 + seed);
  float bend = start.y + 0.055 * sin(x * 15.0 - soilTime * 3.0);
  float body = (1.0 - smoothstep(0.024, 0.036, abs(p.y - bend))) * (1.0 - smoothstep(0.17, 0.22, abs(x)));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColor(WORM)}, body * worm);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColor(STRAW)}, straw(p * 6.0 + seed) * vGround.y);
  float wet = vGround.z;
  diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColor(PUDDLE)} * 0.7, hollow * wet * 0.4);
  float glint = speck(p * 8.0 + seed, 0.2, 0.16, which) * hollow * wet * (0.5 + 0.5 * sin(soilTime * 2.0 + which * 30.0));
  diffuseColor.rgb += glint * 0.35;
}
`;

/**
 * The material of the field's soil. Each tile reads `_ground`: soil level, compost on it (0 to 1), wetness (0 to 1) and
 * a random number of its own. All of it is painted on the graphics card, so the field stays one draw.
 */
export function soilMaterial(time: { value: number }): MeshToonMaterial {
  const material = toonMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.soilTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 _ground;\nvarying vec4 vGround;\nvarying vec3 vLocal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = _ground;\nvLocal = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${PATTERNS}`).replace("#include <color_fragment>", MARKS);
  };
  return material;
}
