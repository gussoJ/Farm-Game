import { AlwaysDepth, Color, Group, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { GameEvent, Point, Slot } from "../../../shared/state";
import { PLAYER_SLOTS } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import { createGroundMark } from "./groundMark";
import { addPing, FADE_SECONDS, movePings, type Ping, PING_SECONDS } from "./pingList";
import { drawPingSigns, PING_KINDS } from "./pingSigns";

/** Width of the sign and how far its tip hangs above the ground, in meters. */
const SIZE = 1.5;
const HEIGHT = 0.35;
/** Higher above enemies and people, so the sign does not hide them. */
const ABOVE_HEADS = 0.75;
/** Leaning back by the camera's own angle makes the sign face it. */
const LEAN = -0.87;
/** It drops in from this high, in meters, over this many seconds, and bounces. */
const DROP = { height: 3.5, seconds: 0.42 } as const;
const BOB = { height: 0.09, rate: 4 } as const;
/** Who pinged: the colors of their shirts, brighter because the final tone curve dims everything. */
export const PING_COLORS: Readonly<Record<Slot, Color>> = {
  0: new Color(PALETTE.carrot).multiplyScalar(1.35),
  1: new Color(PALETTE.blue).lerp(new Color(PALETTE.cream), 0.12).multiplyScalar(1.7),
};

const vertexShader = /* glsl */ `
  varying vec2 spot;
  void main() {
    spot = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/** A pin: a round plate with a tip below it, a thick rim in the player's color, and the sign in the middle. Enemies get a plate with spikes. */
const fragmentShader = /* glsl */ `
  uniform sampler2D signs;
  uniform float kind;
  uniform float strength;
  uniform vec3 color;
  uniform vec3 plate;
  uniform vec3 ink;
  varying vec2 spot;

  float pin(vec2 at, float radius) {
    vec2 middle = at - vec2(0.0, 0.22);
    float turn = atan(middle.y, middle.x);
    float spikes = kind < 0.5 ? 0.085 * abs(fract(turn / 6.2831853 * 11.0 + 0.5) * 2.0 - 1.0) : 0.0;
    float disc = length(middle) - radius + spikes;
    // Two straight edges from the plate down to the tip.
    float tip = max(abs(at.x) * 0.86 + (-at.y - 0.96 + (0.7 - radius) * 1.2) * 0.5, at.y - 0.0);
    return min(disc, tip);
  }

  void main() {
    float away = pin(spot, 0.7);
    float soft = fwidth(away) + 0.002;
    float shape = 1.0 - smoothstep(-soft, 0.0, away);
    if (shape * strength < 0.02) discard;
    vec3 shade = mix(ink, color, 1.0 - smoothstep(-0.045 - soft, -0.045, away));
    float face = length(spot - vec2(0.0, 0.22)) - 0.5;
    shade = mix(plate, shade, smoothstep(-soft, soft, face));
    vec2 at = (spot - vec2(0.0, 0.22)) / 0.82 + 0.5;
    if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) {
      vec4 sign = texture2D(signs, vec2((at.x + kind) / ${PING_KINDS.length.toFixed(1)}, at.y));
      shade = mix(shade, ink, sign.a);
    }
    gl_FragColor = vec4(shade, shape * strength);
  }
`;

/** Where a ping is right now. */
export type PingSpot = Pick<Ping, "slot" | "kind" | "x" | "z" | "age">;

/** Falls, bounces twice and rests. From 1 down to 0. */
function drop(age: number): number {
  const t = age / DROP.seconds;
  if (t < 1) return 1 - t * t;
  const after = t - 1;
  return after < 1 ? 0.14 * 4 * after * (1 - after) : 0;
}

/** The signs that players put in the world for each other. One for each player. */
export function createPings() {
  const group = new Group();
  const signs = drawPingSigns();
  const plane = new PlaneGeometry(SIZE, SIZE).translate(0, SIZE * 0.48, 0);
  const markers = PLAYER_SLOTS.map((slot) => {
    const uniforms = {
      signs: { value: signs },
      kind: { value: 0 },
      strength: { value: 0 },
      color: { value: PING_COLORS[slot] },
      plate: { value: new Color(PALETTE.cream).multiplyScalar(1.15) },
      ink: { value: new Color(PALETTE.mud).multiplyScalar(0.35) },
    };
    // Always in front, and still in the depth buffer, so the outlines of things behind it do not show through.
    const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthFunc: AlwaysDepth });
    const mesh = new Mesh(plane, material);
    mesh.rotation.x = LEAN;
    mesh.renderOrder = 11;
    mesh.frustumCulled = false;
    mesh.visible = false;
    const ripple = createGroundMark("ripple", 1.6);
    group.add(mesh, ripple.mesh);
    return { slot, mesh, uniforms, ripple };
  });
  let pings: readonly Ping[] = [];

  return {
    group,
    add(event: Extract<GameEvent, { type: "pinged" }>): void {
      pings = addPing(pings, event);
    },
    /** For an arrow at the edge of the screen, so it points where the sign is. */
    spots: (): readonly PingSpot[] => pings,
    update(enemyAt: (id: number) => Point | null, seconds: number): void {
      pings = movePings(pings, enemyAt, seconds);
      for (const { slot, mesh, uniforms, ripple } of markers) {
        const ping = pings.find((each) => each.slot === slot);
        mesh.visible = ping !== undefined;
        ripple.update(ping ? { x: ping.x, z: ping.z, size: 1.4, color: PING_COLORS[slot], strength: 0.9 } : null, seconds);
        if (!ping) continue;
        const { kind, age, x, z } = ping;
        const left = Math.min(1, (PING_SECONDS - age) / FADE_SECONDS);
        uniforms.kind.value = PING_KINDS.indexOf(kind);
        uniforms.strength.value = Math.min(1, age * 12) * left;
        const above = kind === "enemy" || kind === "partner" || kind === "stove" ? ABOVE_HEADS : 0;
        mesh.position.set(x, HEIGHT + above + drop(age) * DROP.height + Math.abs(Math.sin(age * BOB.rate)) * BOB.height, z);
        // Lands wide and springs up again.
        const squash = Math.exp(-Math.max(0, age - DROP.seconds) * 9) * Number(age > DROP.seconds) * 0.25;
        mesh.scale.set((1 + squash) * (0.6 + 0.4 * left), (1 - squash) * (0.6 + 0.4 * left), 1);
      }
    },
    reset(): void {
      pings = [];
      for (const { mesh, ripple } of markers) {
        mesh.visible = false;
        ripple.hide();
      }
    },
  };
}
