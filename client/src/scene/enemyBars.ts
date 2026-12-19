import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { PALETTE } from "../art/palette";
import { BEETLE_ATTACK, type BeetleState, type Phase2State, SPITTER_ATTACK, type SpitterState } from "./phase2";

/** A bar and a ring for each of the most enemies at once. */
const CAPACITY = 32;
/** Seconds a bar stays after a hit, and fades over the last of them. */
const SHOWN = { seconds: 3, fade: 0.4 } as const;
/** Meters: the bar's size, and how high above each kind it floats. */
const BAR = { long: 0.9, tall: 0.13 } as const;
const ABOVE = { beetle: 1.55, ironback: 2.35, spitter: 1.6 } as const;
/** Meters across the ring under a staggered enemy, which runs down as the stagger does. */
const RING = { beetle: 2, ironback: 2.8, spitter: 1.5 } as const;
/** Just above the furrows. */
const RING_HEIGHT = 0.21;
/** Tilted to face the camera, which always looks down from the same side: up and back as in stage.ts. */
const CAMERA = { up: 10.7, back: 9 } as const;
const FACING = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.atan2(CAMERA.up, CAMERA.back));
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

const vertexShader = /* glsl */ `
  attribute vec4 look;
  varying vec2 spot;
  varying vec4 shape;
  void main() {
    spot = uv;
    shape = look;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
/** look: kind (0 a bar, 1 a ring), health or what is left of the stagger, poise, and how strongly it shows. */
const fragmentShader = /* glsl */ `
  uniform vec3 health;
  uniform vec3 lost;
  uniform vec3 poise;
  uniform vec3 ink;
  uniform vec3 gold;
  varying vec2 spot;
  varying vec4 shape;
  void main() {
    if (shape.x > 0.5) {
      vec2 from = spot - 0.5;
      float away = length(from) * 2.0;
      float soft = fwidth(away);
      float band = smoothstep(0.78 - soft, 0.78, away) * (1.0 - smoothstep(1.0 - soft, 1.0, away));
      // Runs down clockwise from the top, like the revive ring.
      float turn = fract(atan(from.x, from.y) / 6.2831853 + 1.0);
      float left = step(turn, shape.y);
      float alpha = band * shape.w * (0.35 + 0.65 * left);
      if (alpha < 0.01) discard;
      gl_FragColor = vec4(gold * (0.6 + 0.6 * left), alpha);
      return;
    }
    vec2 edge = min(spot, 1.0 - spot) * vec2(${BAR.long.toFixed(2)}, ${BAR.tall.toFixed(2)});
    float rim = step(min(edge.x, edge.y), 0.022);
    float poiseLine = step(spot.y, 0.3);
    vec3 fill = poiseLine > 0.5 ? (spot.x < shape.z ? poise : ink) : (spot.x < shape.y ? health : lost);
    gl_FragColor = vec4(mix(fill, ink, rim), shape.w);
  }
`;

interface Seen {
  hit: number;
}

type Kind = keyof typeof ABOVE;
const kindOf = (state: BeetleState | SpitterState): Kind => ("elite" in state ? (state.elite ? "ironback" : "beetle") : "spitter");

/** Health bars over beetles and spitters for a while after each hit, with poise as a thin line, and a gold ring under any that is staggered. One draw for all. */
export function createEnemyBars() {
  const geometry = new PlaneGeometry(1, 1);
  const looks = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute("look", looks);
  const uniforms = {
    health: { value: new Color(PALETTE.red).multiplyScalar(1.25) },
    lost: { value: new Color(PALETTE.mud).multiplyScalar(0.6) },
    poise: { value: new Color(PALETTE.cream).multiplyScalar(1.3) },
    ink: { value: new Color(0x1d1a22) },
    gold: { value: new Color(PALETTE.gold).multiplyScalar(1.6) },
  };
  const mesh = new InstancedMesh(geometry, new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false }), CAPACITY);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  mesh.count = 0;
  const seen = new Map<string, Seen>();
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  let clock = 0;

  function put(turn: Quaternion, look: readonly [number, number, number, number]): void {
    if (mesh.count >= CAPACITY) return;
    mesh.setMatrixAt(mesh.count, matrix.compose(at, turn, size));
    looks.setXYZW(mesh.count, ...look);
    mesh.count += 1;
  }

  function show(name: string, state: BeetleState | SpitterState, spot: Point): void {
    const kind = kindOf(state);
    if (state.act === "staggered") {
      const stagger = kind === "spitter" ? SPITTER_ATTACK.stagger : BEETLE_ATTACK.stagger;
      at.set(spot.x, RING_HEIGHT, spot.z);
      size.set(RING[kind], RING[kind], 1);
      put(FLAT, [1, Math.max(0, 1 - state.since / stagger), 0, 1]);
    }
    const shown = seen.get(name);
    const age = shown ? clock - shown.hit : Infinity;
    if (age > SHOWN.seconds) return;
    at.set(spot.x, ABOVE[kind], spot.z);
    size.set(BAR.long, BAR.tall, 1);
    put(FACING, [0, state.hp / state.maxHp, state.poise / Math.max(1, state.maxPoise), Math.min(1, (SHOWN.seconds - age) / SHOWN.fade)]);
  }

  return {
    mesh,
    /** Shows the bar of what was just hit, for a while. */
    hit(kind: "beetle" | "spitter", id: number): void {
      seen.set(`${kind}${id}`, { hit: clock });
    },
    update({ beetles, spitters }: Phase2State, where: (kind: "beetle" | "spitter", id: number) => Point | null, seconds: number): void {
      clock += seconds;
      mesh.count = 0;
      for (const [kind, states] of [["beetle", beetles], ["spitter", spitters]] as const) {
        for (const state of states) show(`${kind}${state.id}`, state, where(kind, state.id) ?? state);
      }
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      looks.needsUpdate = true;
    },
  };
}
