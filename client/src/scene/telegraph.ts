import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import { tileCenter } from "../../../shared/field";
import { strikeOf } from "../../../shared/slugs";
import type { CrowAct, Point, Slug, SlugAct } from "../../../shared/state";
import { QUEEN } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import { CROW_ATTACK, SLUG_ATTACK } from "./attacks";
import type { CrowState } from "./crows";
import { BEETLE_ATTACK, type BeetleAct, type BeetleState, CLOD_RING, type Lob, NO_PHASE2, type Phase2State, SPITTER_ATTACK } from "./phase2";
import type { SlugState } from "./slugs";

/** Room for every lane and ring at once: one lane per slug, and a lane and a ring per crow. */
const CAPACITY = 40;
/** Just above the furrows, in meters. */
const HEIGHT = 0.2;
/** Seconds a warning takes to fade once the attack is over. */
const FADE_SECONDS = 0.18;
/** A crow's line is this share of its ring's width, so the ring where it lands stands out. */
const CROW_LINE = 0.4;
/** Warm red, bright enough by day and at night, since it gives off its own light. */
const RED = new Color(PALETTE.red).multiplyScalar(1.35);
const FRONT = new Color(PALETTE.cream).multiplyScalar(1.2);
const INK = new Color(0x2a1a1a);

export interface Warning {
  /** How far the shape has filled, from 0 to 1. Full means the attack lands now. */
  readonly fill: number;
  readonly strength: number;
}

const UP = new Vector3(0, 1, 0);
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** A slug as the rules send it: whether it leaps, and whether this is its second try. */
export type Striking = SlugState & Partial<Pick<Slug, "again" | "lunges">>;

/** Seconds of the windup and of the lunge or leap. */
interface Timing {
  readonly windup: number;
  readonly seconds: number;
}

/** What a slug's lane looks like in this act, if it shows. */
export function slugWarning(act: SlugAct, since: number, { windup, seconds }: Timing = { windup: SLUG_ATTACK.windup, seconds: SLUG_ATTACK.lunge }): Warning | null {
  if (act === "windup") return { fill: clamp(since / windup), strength: 1 };
  if (act === "lunge") return { fill: 1, strength: 1 - clamp(since / seconds) };
  return null;
}

/** What a beetle shows: a long lane while it scrapes and charges, a wide ring around it while its shell is up. */
export function beetleWarning(act: BeetleAct, since: number): (Warning & { readonly shape: "lane" | "ring" }) | null {
  if (act === "scrape") return { shape: "lane", fill: clamp(since / BEETLE_ATTACK.scrape), strength: 1 };
  if (act === "charge") return { shape: "lane", fill: 1, strength: 1 - clamp(since / BEETLE_ATTACK.charge) };
  if (act === "raise") return { shape: "ring", fill: clamp(since / BEETLE_ATTACK.slam), strength: 1 };
  if (act === "slam") return { shape: "ring", fill: 1, strength: 1 - clamp(since / 0.25) };
  return null;
}

/** What a crow's line and ring look like in this act, if they show. */
export function crowWarning(act: CrowAct, since: number): Warning | null {
  if (act === "mark") return { fill: clamp(since / CROW_ATTACK.mark), strength: 1 };
  if (act === "dive") return { fill: 1, strength: 1 };
  return null;
}

const vertexShader = /* glsl */ `
  attribute vec4 look;
  attribute float kind;
  varying vec2 spot;
  varying vec4 shape;
  varying float ring;
  void main() {
    spot = vec2(uv.x * look.y, (uv.y - 0.5) * look.z);
    shape = look;
    ring = kind;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

/** A lane is a capsule from the attacker along +x, a ring a disc. Both fill from where the attack starts, with a bright line at the filling edge. */
const fragmentShader = /* glsl */ `
  uniform vec3 red;
  uniform vec3 front;
  uniform vec3 ink;
  varying vec2 spot;
  varying vec4 shape;
  varying float ring;
  void main() {
    float fill = shape.x;
    float size = shape.y;
    float halfWidth = shape.z * 0.5;
    float edge;
    float filled;
    float frontLine;
    if (ring > 0.5) {
      float away = length(spot - vec2(halfWidth, 0.0));
      edge = away - halfWidth;
      filled = step(away, fill * halfWidth);
      frontLine = abs(away - fill * halfWidth);
    } else {
      float along = clamp(spot.x, halfWidth, size - halfWidth);
      edge = length(spot - vec2(along, 0.0)) - halfWidth;
      filled = step(spot.x, fill * size);
      frontLine = abs(spot.x - fill * size);
    }
    float soft = fwidth(edge) + 0.002;
    float inside = 1.0 - smoothstep(-soft, soft, edge);
    float rim = 1.0 - smoothstep(0.06 - soft, 0.06 + soft, abs(edge + 0.06));
    float outline = (1.0 - smoothstep(0.0, soft, edge - 0.05)) * smoothstep(-soft, 0.0, edge);
    float line = (1.0 - smoothstep(0.05, 0.05 + fwidth(frontLine) + 0.002, frontLine)) * inside * step(0.02, fill) * step(fill, 0.995);
    vec3 color = mix(red, ink, outline);
    float alpha = max(max(rim, outline * 0.8), inside * mix(0.14, 0.5, filled));
    color = mix(color, front, line);
    alpha = max(alpha, line);
    alpha *= shape.w;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

interface Mark {
  readonly from: Vector3;
  readonly to: Vector3;
  /** A lane, a crow's line and ring, or a ring around `from`. */
  shape: "lane" | "dive" | "ring";
  /** Meters across: the lane's width or the ring's. */
  width: number;
  fill: number;
  strength: number;
  seen: boolean;
}

/** Warm red shapes on the ground that fill up until an enemy's attack lands: a lane for a slug's lunge, a line and a ring for a crow's dive. One draw for all. */
export function createTelegraphs() {
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
  const looks = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(DynamicDrawUsage);
  const kinds = new InstancedBufferAttribute(new Float32Array(CAPACITY), 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute("look", looks);
  geometry.setAttribute("kind", kinds);
  const uniforms = { red: { value: RED }, front: { value: FRONT }, ink: { value: INK } };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false });
  const mesh = new InstancedMesh(geometry, material, CAPACITY);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.count = 0;
  /** By what makes them: a kind of enemy or thrown thing and its id. */
  const marks = new Map<string, Mark>();
  /** Where each attacker's act began, and seconds into it. */
  const clocks = new Map<string, { act: string; since: number }>();
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const size = new Vector3();
  const along = new Vector3();
  const ahead = new Vector3();

  function clockOf(id: string, act: string, since: number, seconds: number): number {
    const clock = clocks.get(id);
    // Never behind the rules: a frame's seconds are capped, so a long one would leave the shape short when the attack lands.
    if (clock?.act === act) return (clock.since = Math.max(clock.since + seconds, since));
    clocks.set(id, { act, since });
    return since;
  }

  /** The shape follows its attacker only until it is full, so a lunge or dive goes where it showed. */
  function show(id: string, warning: Warning, from: Point, to: Point, shape: Mark["shape"], width: number): void {
    let mark = marks.get(id);
    if (!mark) {
      mark = { from: new Vector3(), to: new Vector3(), shape, width, fill: 0, strength: 0, seen: true };
      marks.set(id, mark);
    }
    Object.assign(mark, { shape, width });
    if (warning.fill < 1 || mark.strength === 0) {
      mark.from.set(from.x, HEIGHT, from.z);
      mark.to.set(to.x, HEIGHT, to.z);
    }
    Object.assign(mark, { fill: warning.fill, strength: warning.strength, seen: true });
  }

  function draw(kind: number, from: Vector3, length: number, width: number, angle: number, fill: number, strength: number): void {
    if (mesh.count >= CAPACITY) return;
    turn.setFromAxisAngle(UP, -angle);
    mesh.setMatrixAt(mesh.count, matrix.compose(from, turn, size.set(length, 1, width)));
    looks.setXYZW(mesh.count, fill, length, width, strength);
    kinds.setX(mesh.count, kind);
    mesh.count += 1;
  }

  /** The lane is as long as this slug's own strike: a short lunge, or a bold slug's leap. */
  function slugLane(state: Striking, seconds: number): void {
    const strike = strikeOf(state);
    const warning = slugWarning(state.act, clockOf(`slug${state.id}${state.again ? "again" : ""}`, state.act, state.since, seconds), strike);
    if (warning) lane(`slug${state.id}`, warning, state, strike.meters, SLUG_ATTACK.radius * 2);
  }

  /** A lane from just behind `state`, `reach` meters past its own width along its angle. */
  function lane(id: string, warning: Warning, state: Point & { readonly angle: number }, reach: number, width: number): void {
    const back = width / 2;
    const from = { x: state.x - Math.cos(state.angle) * back, z: state.z - Math.sin(state.angle) * back };
    const length = reach + width;
    show(id, warning, from, { x: from.x + Math.cos(state.angle) * length, z: from.z + Math.sin(state.angle) * length }, "lane", width);
  }

  function beetleMark(state: BeetleState, seconds: number): void {
    const id = `beetle${state.id}`;
    const warning = beetleWarning(state.act, clockOf(id, state.act, state.since, seconds));
    if (!warning) return;
    if (warning.shape === "ring") show(id, warning, state, state, "ring", BEETLE_ATTACK.ring * 2);
    else lane(id, warning, state, BEETLE_ATTACK.reach, BEETLE_ATTACK.radius * 2 * (state.elite ? BEETLE_ATTACK.elite : 1));
  }

  /** Where a glob or clod will land: a ring that fills while it is in the air. */
  function landing(kind: string, lob: Lob, radius: number): void {
    show(`${kind}${lob.id}`, { fill: clamp(lob.since / lob.seconds), strength: 1 }, lob.to, lob.to, "ring", radius * 2);
  }

  /** The queen skims from mark to mark: a line from her to the first, and on to each next one. */
  function queenPass(state: CrowState, seconds: number): void {
    const warning = crowWarning(state.act, clockOf(`crow${state.id}`, state.act, state.since, seconds));
    const marks = state.marks ?? [];
    if (!warning) return;
    marks.forEach((tile, index) => {
      const before = marks[index - 1];
      show(`queen${state.id}:${tile}`, warning, before === undefined ? state : tileCenter(before), tileCenter(tile), "dive", QUEEN.radius * 2);
    });
  }

  function crowLine(state: CrowState, seconds: number): void {
    if (state.queen) {
      queenPass(state, seconds);
      return;
    }
    if (state.target === null) return;
    const warning = crowWarning(state.act, clockOf(`crow${state.id}`, state.act, state.since, seconds));
    if (warning) show(`crow${state.id}`, warning, state, tileCenter(state.target), "dive", CROW_ATTACK.radius * 2);
  }

  return {
    mesh,
    update(slugs: readonly Striking[], crows: readonly CrowState[], seconds: number, more: Phase2State = NO_PHASE2): void {
      for (const mark of marks.values()) mark.seen = false;
      for (const slug of slugs) slugLane(slug, seconds);
      for (const crow of crows) crowLine(crow, seconds);
      for (const beetle of more.beetles) beetleMark(beetle, seconds);
      for (const glob of more.globs) landing("glob", glob, SPITTER_ATTACK.ring);
      for (const clod of more.clods) landing("clod", clod, CLOD_RING);
      mesh.count = 0;
      for (const [id, mark] of marks) {
        if (!mark.seen) mark.strength -= seconds / FADE_SECONDS;
        if (mark.strength <= 0) {
          marks.delete(id);
          clocks.delete(id);
          continue;
        }
        const angle = Math.atan2(mark.to.z - mark.from.z, mark.to.x - mark.from.x);
        const length = mark.from.distanceTo(mark.to);
        const { width } = mark;
        if (mark.shape === "lane") draw(0, mark.from, length, width, angle, mark.fill, mark.strength);
        else if (mark.shape === "ring") draw(1, along.copy(mark.from).setX(mark.from.x - width / 2), width, width, 0, mark.fill, mark.strength);
        else {
          draw(0, mark.from, Math.max(width, length), width * CROW_LINE, angle, mark.fill, mark.strength * 0.75);
          draw(1, along.copy(mark.to).addScaledVector(ahead.set(Math.cos(angle), 0, Math.sin(angle)), -width / 2), width, width, angle, mark.fill, mark.strength);
        }
      }
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      looks.needsUpdate = true;
      kinds.needsUpdate = true;
    },
  };
}
