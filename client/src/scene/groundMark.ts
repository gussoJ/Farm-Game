import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Point } from "../../../shared/state";
import { TILE_SIZE } from "../../../shared/tuning";
import { isOnField } from "./ground";

const EASE_RATE = 13;
/** Above the furrows of the field, or just above the grass, in meters. */
const ON_SOIL = 0.18;
const ON_GRASS = 0.05;

/** A ring wider than this, in meters, leaves most screens at their top and bottom. */
const WIDE_RING = 8;

const vertexShader = /* glsl */ `
  uniform float reach;
  varying vec2 spot;
  void main() {
    spot = (uv * 2.0 - 1.0) * reach;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** `spot` is the place on the ground in meters from the middle, with +y away from the camera. */
const before = /* glsl */ `
  uniform vec3 color;
  uniform float strength;
  uniform float clock;
  uniform float size;
  uniform float look;
  uniform float reach;
  varying vec2 spot;

  float smoothLine(float away, float halfWidth) {
    float soft = fwidth(away) + 0.001;
    return 1.0 - smoothstep(halfWidth - soft, halfWidth + soft, abs(away));
  }
  float segment(vec2 from, vec2 to) {
    vec2 along = to - from;
    vec2 here = spot - from;
    return length(here - along * clamp(dot(here, along) / dot(along, along), 0.0, 1.0));
  }
  float box(vec2 at, float halfWidth, float corner) {
    vec2 out2 = abs(at) - halfWidth + corner;
    return length(max(out2, 0.0)) + min(max(out2.x, out2.y), 0.0) - corner;
  }
`;

/** How strongly each kind of mark covers a spot. */
const SHAPES = {
  /** Where a tomato will land: a ring as wide as its burst, with notches going round, and a cross in the middle. */
  landing: /* glsl */ `
    float away = length(spot);
    float turn = atan(spot.y, spot.x) / 6.2831853 + clock * 0.06;
    float notch = smoothstep(0.1, 0.14, abs(fract(turn * 10.0) - 0.5) * 2.0);
    float inner = smoothLine(away - size, 0.055) * notch + smoothLine(away - size + 0.14, 0.02);
    float cross = min(segment(vec2(-0.2, 0.0), vec2(0.2, 0.0)), segment(vec2(0.0, -0.2), vec2(0.0, 0.2)));
    float fill = (1.0 - smoothstep(size - 0.05, size, away)) * (0.03 + 0.1 * away / size);
    return max(max(inner, smoothLine(cross, 0.035)), fill);
  `,
  /**
   * How far a turret reaches: long dashes. A ring too wide to see whole on a screen tints all it reaches, so what shows of it still says
   * "in reach". \`look\` meters from the middle it cannot aim: that hole is left untinted, inside faint dashes of its own, so the reach stays the bold line.
   */
  range: /* glsl */ `
    float away = length(spot);
    float turn = atan(spot.y, spot.x) / 6.2831853 + clock * 0.008;
    float dash = smoothstep(0.28, 0.32, abs(fract(turn * 36.0) - 0.5) * 2.0);
    float inside = 1.0 - smoothstep(size - 0.02, size, away);
    float band = inside * smoothstep(size * 0.45, size, away) * 0.09;
    float wash = inside * smoothstep(look - 0.02, look, away) * 0.15;
    float nearDash = smoothstep(0.28, 0.32, abs(fract(turn * 12.0) - 0.5) * 2.0);
    float hole = look > 0.0 ? smoothLine(away - look, 0.03) * nearDash * 0.4 : 0.0;
    return max(max(smoothLine(away - size, size > ${WIDE_RING.toFixed(1)} ? 0.1 : 0.05) * dash, hole), size > ${WIDE_RING.toFixed(1)} ? wash : band);
  `,
  /** The soil a sprinkler waters: a rounded square with little waves running outward. */
  area: /* glsl */ `
    float away = box(spot, size, 0.3);
    float wave = 0.5 + 0.5 * sin(length(spot) * 5.0 - clock * 4.0);
    float fill = (1.0 - smoothstep(-0.05, 0.0, away)) * (0.08 + 0.14 * wave);
    return max(smoothLine(away + 0.05, 0.05), fill);
  `,
  /** The squares around the pointer, fading out. */
  grid: /* glsl */ `
    vec2 line = abs(fract(spot / size) - 0.5) * size;
    float near = 1.0 - smoothstep(reach * 0.25, reach * 0.95, length(spot));
    return smoothLine(min(line.x, line.y), 0.022) * near * 0.6;
  `,
  /** One square. \`look\` 0: four corners drawing together. 1: an arrow pointing up out of it. 2: stripes and a cross. */
  square: /* glsl */ `
    float away = box(spot, size, 0.16);
    float inside = 1.0 - smoothstep(-0.02, 0.0, away);
    float pulse = 0.5 + 0.5 * sin(clock * 5.0);
    if (look < 0.5) {
      float corners = smoothstep(size * 0.42, size * 0.46, min(abs(spot.x), abs(spot.y)));
      float frame = smoothLine(box(spot, size - 0.06 * pulse, 0.16) + 0.05, 0.055);
      return max(frame * corners, inside * 0.08);
    }
    if (look < 1.5) {
      float rise = fract(clock * 1.1) * 0.22 - 0.1;
      float tip = min(segment(vec2(-0.26, rise + 0.02), vec2(0.0, rise + 0.3)), segment(vec2(0.26, rise + 0.02), vec2(0.0, rise + 0.3)));
      float arrow = min(tip, segment(vec2(0.0, rise - 0.28), vec2(0.0, rise + 0.28)));
      float dashes = step(0.5, fract((spot.x + spot.y) * 3.2 + clock * 0.8));
      return max(smoothLine(arrow, 0.06), max(smoothLine(away + 0.05, 0.045) * dashes, inside * 0.12));
    }
    float stripes = smoothstep(0.42, 0.5, abs(fract((spot.x - spot.y) * 2.4) - 0.5) * 2.0);
    float cross = min(segment(vec2(-0.26, -0.26), vec2(0.26, 0.26)), segment(vec2(-0.26, 0.26), vec2(0.26, -0.26)));
    return max(max(smoothLine(cross, 0.065), smoothLine(away + 0.03, 0.03)), inside * stripes * 0.2);
  `,
  /** Around one's own feet: a thin ring. */
  own: /* glsl */ `
    return smoothLine(length(spot) - size, 0.035);
  `,
  /** Rings that run outward from a ping. */
  ripple: /* glsl */ `
    float away = length(spot);
    float first = fract(clock * 0.9);
    float second = fract(clock * 0.9 + 0.5);
    float waves = smoothLine(away - first * size, 0.05) * (1.0 - first) + smoothLine(away - second * size, 0.05) * (1.0 - second);
    return max(waves, smoothLine(away - 0.12, 0.05));
  `,
} as const;
export type MarkShape = keyof typeof SHAPES;

export interface MarkState extends Point {
  /** In meters: a radius, half the width of a square, or the width of one grid square. */
  readonly size: number;
  readonly color: Color;
  /** From 0 to 1. */
  readonly strength: number;
  readonly look?: number;
}

const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** A flat sign on the ground that gives off its own light, so it reads at night too. `reach` is how far from its middle it draws, in meters. */
export function createGroundMark(shape: MarkShape, reach: number, follow = Infinity) {
  const uniforms = {
    reach: { value: reach },
    color: { value: new Color() },
    strength: { value: 0 },
    clock: { value: 0 },
    size: { value: 1 },
    look: { value: 0 },
  };
  const fragmentShader = `${before}
    float cover() { ${SHAPES[shape]} }
    void main() {
      float alpha = cover() * strength;
      if (alpha < 0.01) discard;
      gl_FragColor = vec4(color, alpha);
    }
  `;
  // The sign on a single square shows through whatever stands there, because it is about that thing.
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, depthTest: shape !== "square", side: DoubleSide });
  const mesh = new Mesh(plane, material);
  mesh.scale.set(reach, 1, reach);
  mesh.frustumCulled = false;
  mesh.renderOrder = shape === "square" ? 4 : 2;
  mesh.visible = false;
  // Some of a wide mark may lie on the field, wherever its middle is.
  const isWide = reach > TILE_SIZE * 1.2;

  return {
    mesh,
    /** Shows the mark, or fades it out for null. `follow` is how quickly it glides to a new place, per second. */
    update(state: MarkState | null, seconds: number): void {
      const ease = 1 - Math.exp(-EASE_RATE * seconds);
      uniforms.clock.value += seconds;
      if (state) {
        const glide = mesh.visible && Number.isFinite(follow) ? 1 - Math.exp(-follow * seconds) : 1;
        const { position } = mesh;
        position.set(position.x + (state.x - position.x) * glide, isWide || isOnField(state, 0.1) ? ON_SOIL : ON_GRASS, position.z + (state.z - position.z) * glide);
        uniforms.size.value = state.size;
        uniforms.look.value = state.look ?? 0;
        uniforms.color.value.lerp(state.color, mesh.visible ? ease : 1);
      }
      uniforms.strength.value += ((state?.strength ?? 0) - uniforms.strength.value) * ease;
      mesh.visible = uniforms.strength.value > 0.015;
    },
    hide(): void {
      uniforms.strength.value = 0;
      mesh.visible = false;
    },
  };
}
