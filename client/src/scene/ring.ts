import { AlwaysDepth, Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import { stoveStage } from "../../../shared/kitchen";
import { COOK_SECONDS } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";

export type RingLook = "busy" | "done" | "warning";

export interface RingState {
  /** Share of the ring that is filled, from 0 to 1. */
  readonly fill: number;
  readonly look: RingLook;
}

const SIZE = 1.02;
/** Leaning back by the camera's own angle makes the ring face it. */
const LEAN = -0.87;
/** Brighter than the palette, because the final tone curve dims everything, but too dark to bloom. */
const bright = (hex: number, by: number) => new Color(hex).multiplyScalar(by);
const COLORS: Readonly<Record<RingLook, Color>> = {
  busy: bright(PALETTE.gold, 1.35),
  done: bright(PALETTE.leaf, 1.3),
  warning: bright(PALETTE.red, 1.6),
};
/** Busy is a small dark dial with a filling arc. Done and warning are larger discs filled with their color, so the three differ in size, fill, color and mark. */
const LOOKS: Readonly<Record<RingLook, { readonly size: number; readonly solid: number }>> = {
  busy: { size: 0.8, solid: 0 },
  done: { size: 1, solid: 1 },
  warning: { size: 1.08, solid: 1 },
};
/** The mark in the middle, so the ring does not rely on color alone: none, a check, or an exclamation mark. */
const MARKS: Readonly<Record<RingLook, number>> = { busy: 0, done: 1, warning: 2 };
const EASE_RATE = 12;
/** Beats per second, and how much bigger the ring gets on each. */
const ALARM = { beats: 2.6, size: 0.16 } as const;

const vertexShader = /* glsl */ `
  varying vec2 spot;
  void main() {
    spot = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float fill;
  uniform float mark;
  uniform float solid;
  uniform vec3 color;
  uniform vec3 plate;
  uniform vec3 light;
  varying vec2 spot;

  float line(vec2 from, vec2 to) {
    vec2 along = to - from;
    vec2 here = spot - from;
    return length(here - along * clamp(dot(here, along) / dot(along, along), 0.0, 1.0));
  }

  void main() {
    float away = length(spot);
    float soft = fwidth(away) + 0.001;
    float disc = 1.0 - smoothstep(0.98 - soft, 0.98, away);
    float rim = smoothstep(0.88 - soft, 0.88, away);
    float band = smoothstep(0.5 - soft, 0.5, away) * (1.0 - smoothstep(0.8 - soft, 0.8, away));
    // Clockwise from the top.
    float turn = atan(spot.x, spot.y) / 6.2831853;
    turn = turn < 0.0 ? turn + 1.0 : turn;
    float arc = fill >= 1.0 ? 1.0 : 1.0 - smoothstep(fill - 0.004, fill + 0.004, turn);
    vec3 shade = mix(plate, mix(plate * 2.4, color, arc), band);
    shade = mix(shade, color, solid);
    shade = mix(shade, light, rim);
    float check = min(line(vec2(-0.2, 0.0), vec2(-0.05, -0.16)), line(vec2(-0.05, -0.16), vec2(0.23, 0.17)));
    float alarm = min(line(vec2(0.0, 0.26), vec2(0.0, -0.02)), line(vec2(0.0, -0.23), vec2(0.0, -0.24)));
    float sign = mark < 0.5 ? 1.0 : mark < 1.5 ? check : alarm;
    shade = mix(light, shade, smoothstep(0.08 - soft, 0.08, sign));
    if (disc < 0.5) discard;
    gl_FragColor = vec4(shade, disc);
  }
`;

/** What to show for a pot that has been on the stove this long. Null once it is burnt. */
export function potRing(seconds: number): RingState | null {
  const stage = stoveStage(seconds);
  if (stage === "burnt") return null;
  return stage === "cooking" ? { fill: seconds / COOK_SECONDS, look: "busy" } : { fill: 1, look: stage };
}

const plane = new PlaneGeometry(SIZE, SIZE);

/** A progress ring that floats above something. Never hidden behind a hat. */
export function createRing() {
  const color = COLORS.busy.clone();
  const uniforms = {
    fill: { value: 0 },
    mark: { value: 0 },
    solid: { value: 0 },
    color: { value: color },
    plate: { value: bright(PALETTE.slate, 0.4) },
    light: { value: bright(PALETTE.cream, 1.2) },
  };
  // Always in front, and still in the depth buffer, so the outlines of things behind it do not show through.
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthFunc: AlwaysDepth });
  const mesh = new Mesh(plane, material);
  mesh.rotation.x = LEAN;
  mesh.renderOrder = 10;
  mesh.visible = false;
  let size = 0;
  let look: number = LOOKS.busy.size;
  let alarm = 0;
  let clock = 0;

  return {
    mesh,
    update(state: RingState | null, x: number, y: number, z: number, seconds: number): void {
      const ease = 1 - Math.exp(-EASE_RATE * seconds);
      const { fill, mark, solid } = uniforms;
      size += (Number(state !== null) - size) * ease;
      mesh.visible = size > 0.02;
      if (state) {
        // A new dish starts empty. Anything else glides, so a correction from the server does not show.
        fill.value = state.fill < fill.value - 0.3 ? state.fill : fill.value + (state.fill - fill.value) * ease;
        if (state.fill === 1) fill.value = 1;
        mark.value = MARKS[state.look];
        color.lerp(COLORS[state.look], ease);
        solid.value += (LOOKS[state.look].solid - solid.value) * ease;
        look += (LOOKS[state.look].size - look) * ease;
      }
      alarm += (Number(state?.look === "warning") - alarm) * ease;
      clock += seconds;
      const beat = Math.abs(Math.sin(clock * Math.PI * ALARM.beats)) * ALARM.size * alarm;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(size * look * (1 + beat));
    },
    dispose: () => {
      material.dispose();
    },
  };
}
