import { Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import { stoveStage } from "../../../shared/kitchen";
import { COOK_SECONDS } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";

export type RingLook = "busy" | "done" | "warning";

export interface RingState {
  /** Share of the ring that is filled, from 0 to 1. */
  readonly fill: number;
  readonly look: RingLook;
}

const SIZE = 1.15;
/** Leaning back by the camera's own angle makes the ring face it. */
const LEAN = -0.87;
const COLORS: Readonly<Record<RingLook, Color>> = {
  busy: new Color(PALETTE.gold),
  done: new Color(PALETTE.leaf).lerp(new Color(PALETTE.grass), 0.35),
  warning: new Color(PALETTE.carrot),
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
  uniform float strength;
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
    float band = smoothstep(0.6 - soft, 0.6, away) * (1.0 - smoothstep(0.86 - soft, 0.86, away));
    // Clockwise from the top.
    float turn = atan(spot.x, spot.y) / 6.2831853;
    turn = turn < 0.0 ? turn + 1.0 : turn;
    float arc = fill >= 1.0 ? 1.0 : 1.0 - smoothstep(fill - 0.004, fill + 0.004, turn);
    vec3 shade = mix(plate, mix(plate * 1.9, color, arc), band);
    float check = min(line(vec2(-0.26, 0.0), vec2(-0.07, -0.2)), line(vec2(-0.07, -0.2), vec2(0.28, 0.2)));
    float alarm = min(line(vec2(0.0, 0.33), vec2(0.0, -0.02)), line(vec2(0.0, -0.29), vec2(0.0, -0.3)));
    float sign = mark < 0.5 ? 1.0 : mark < 1.5 ? check : alarm;
    shade = mix(light, shade, smoothstep(0.085 - soft, 0.085, sign));
    gl_FragColor = vec4(shade, disc * strength * mix(0.82, 1.0, band));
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
    strength: { value: 0 },
    color: { value: color },
    plate: { value: new Color(PALETTE.mud).multiplyScalar(0.45) },
    light: { value: new Color(PALETTE.cream) },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthTest: false, depthWrite: false });
  const mesh = new Mesh(plane, material);
  mesh.rotation.x = LEAN;
  mesh.renderOrder = 10;
  mesh.visible = false;
  let alarm = 0;
  let clock = 0;

  return {
    mesh,
    update(state: RingState | null, x: number, y: number, z: number, seconds: number): void {
      const ease = 1 - Math.exp(-EASE_RATE * seconds);
      const { strength, fill, mark } = uniforms;
      strength.value += (Number(state !== null) - strength.value) * ease;
      mesh.visible = strength.value > 0.01;
      if (state) {
        // A new dish starts empty. Anything else glides, so a correction from the server does not show.
        fill.value = state.fill < fill.value - 0.3 ? state.fill : fill.value + (state.fill - fill.value) * ease;
        if (state.fill === 1) fill.value = 1;
        mark.value = MARKS[state.look];
        color.lerp(COLORS[state.look], ease);
      }
      alarm += (Number(state?.look === "warning") - alarm) * ease;
      clock += seconds;
      const beat = Math.abs(Math.sin(clock * Math.PI * ALARM.beats)) * ALARM.size * alarm;
      mesh.position.set(x, y, z);
      // Grows in from half its size, with each change of state.
      mesh.scale.setScalar((0.5 + 0.5 * strength.value) * (1 + beat));
    },
    dispose: () => {
      material.dispose();
    },
  };
}
