import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { PALETTE } from "../art/palette";
import type { BeetleState, Heavy, MoleState, Phase2State, SpitterState } from "./phase2";

/** A bar for each of the most enemies at once. */
const CAPACITY = 32;
/** Seconds a bar stays after a hit, and fades over the last of them. */
const SHOWN = { seconds: 3, fade: 0.4 } as const;
/** Meters: the bar's size, and how high above each kind it floats. */
const BAR = { long: 0.9, tall: 0.13 } as const;
// A mole's is low: between its head and the ring over the crop it blinks at.
const ABOVE = { beetle: 1.55, ironback: 2.35, spitter: 1.6, mole: 1.2 } as const;
/** Tilted to face the camera, which always looks down from the same side: up and back as in stage.ts. */
const CAMERA = { up: 10.7, back: 9 } as const;
const FACING = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.atan2(CAMERA.up, CAMERA.back));

const vertexShader = /* glsl */ `
  attribute vec3 look;
  varying vec2 spot;
  varying vec3 shape;
  void main() {
    spot = uv;
    shape = look;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
/** look: health, poise, and how strongly it shows. */
const fragmentShader = /* glsl */ `
  uniform vec3 health;
  uniform vec3 lost;
  uniform vec3 poise;
  uniform vec3 ink;
  varying vec2 spot;
  varying vec3 shape;
  void main() {
    vec2 edge = min(spot, 1.0 - spot) * vec2(${BAR.long.toFixed(2)}, ${BAR.tall.toFixed(2)});
    float rim = step(min(edge.x, edge.y), 0.022);
    float poiseLine = step(spot.y, 0.3);
    vec3 fill = poiseLine > 0.5 ? (spot.x < shape.y ? poise : ink) : (spot.x < shape.x ? health : lost);
    gl_FragColor = vec4(mix(fill, ink, rim), shape.z);
  }
`;

/** A mole under the ground takes its bar with it. */
const isInSight = ({ act }: MoleState): boolean => act !== "tunnel" && act !== "dive";

interface Seen {
  hit: number;
}

type State = BeetleState | SpitterState | MoleState;
const heightOf = (kind: Heavy, state: State): number => ABOVE[kind === "beetle" && "elite" in state && state.elite ? "ironback" : kind];

/** Health bars over beetles, spitters and moles for a while after each hit, with poise as a thin line. One draw for all. */
export function createEnemyBars() {
  const geometry = new PlaneGeometry(1, 1);
  const looks = new InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute("look", looks);
  const uniforms = {
    health: { value: new Color(PALETTE.red).multiplyScalar(1.25) },
    lost: { value: new Color(PALETTE.mud).multiplyScalar(0.6) },
    poise: { value: new Color(PALETTE.cream).multiplyScalar(1.3) },
    ink: { value: new Color(0x1d1a22) },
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

  function show(kind: Heavy, state: State, spot: Point): void {
    const shown = seen.get(`${kind}${state.id}`);
    const age = shown ? clock - shown.hit : Infinity;
    if (age > SHOWN.seconds || mesh.count >= CAPACITY) return;
    mesh.setMatrixAt(mesh.count, matrix.compose(at.set(spot.x, heightOf(kind, state), spot.z), FACING, size.set(BAR.long, BAR.tall, 1)));
    looks.setXYZ(mesh.count, state.hp / state.maxHp, state.poise / Math.max(1, state.maxPoise), Math.min(1, (SHOWN.seconds - age) / SHOWN.fade));
    mesh.count += 1;
  }

  return {
    mesh,
    /** Shows the bar of what was just hit, for a while. */
    hit(kind: Heavy, id: number): void {
      seen.set(`${kind}${id}`, { hit: clock });
    },
    update({ beetles, spitters, moles }: Phase2State, where: (kind: Heavy, id: number) => Point | null, seconds: number): void {
      clock += seconds;
      mesh.count = 0;
      for (const [kind, states] of [["beetle", beetles], ["spitter", spitters], ["mole", moles.filter(isInSight)]] as const) {
        for (const state of states) show(kind, state, where(kind, state.id) ?? state);
      }
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      looks.needsUpdate = true;
    },
  };
}
