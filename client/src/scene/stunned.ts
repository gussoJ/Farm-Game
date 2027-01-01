import { CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import type { Box } from "../../../shared/movement";
import { blockedAlong } from "../../../shared/shots";
import { distance, nearest, type Point, type Temper } from "../../../shared/state";
import { FINISH, POISE } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import { BEETLE_ATTACK, type Phase2State } from "./phase2";
import { TEMPER_LOOKS } from "./slugPose";

/** A pest the boot can finish right now. */
export interface Stunned extends Point {
  /** Share of its stagger still to come, from 1 to 0. */
  readonly left: number;
  /** The same in seconds. */
  readonly seconds: number;
  /** Meters over the ground where its stars go round: just over its head. */
  readonly above: number;
}

/** This player on their feet, and how many meters a second they can run right now. */
export interface Runner extends Point {
  readonly pace: number;
}

/** One thing drawn for a stunned pest. `look` is what is left of the stagger for a ring, and how far a star has turned. */
export interface StunMark extends Point {
  readonly kind: "ring" | "star" | "boot";
  readonly y: number;
  /** Meters across. */
  readonly size: number;
  readonly look: number;
  /** This player stands in reach of the boot. */
  readonly gold: boolean;
}

/** Meters over the ground of each kind's head. */
const ABOVE = { slug: 1.05, beetle: 1.75, ironback: 2.55, spitter: 1.8, mole: 1.5, harvester: 1.25 } as const;
/** Just above the furrows. */
const RING_HEIGHT = 0.21;
/** Three stars over the head: how wide their circle is, how often they go round a second, their size, how fast each turns, how far they bob, and how much of that size and width is left of them beside a pest with a ring. */
const STARS = { count: 3, radius: 0.45, rounds: 0.8, size: 0.52, spin: 2.2, bob: 0.05, small: 0.7 } as const;
/** Seconds it takes to see the boot mark and set off. Without them it would show for a kick that comes too late. */
const NOTICE_SECONDS = 0.3;
/** The boot mark: how far over the stars, its size, and its bob. */
const BOOT = { up: 0.65, size: 0.6, bob: 0.06, rate: 3.2 } as const;
/** How a stunned pest flashes: times a second, and how dark it gets between. Slow enough to be safe to look at. */
const FLASH = { perSecond: 2.5, low: 0.25 } as const;
/** Rings, stars and marks for sixteen stunned pests at once. */
const CAPACITY = 80;
const CELL = 128;
/** Tilted to face the camera, which always looks down from the same side: up and back as in stage.ts. */
const FACING = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.atan2(10.7, 9));
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const KINDS: Readonly<Record<StunMark["kind"], number>> = { ring: 0, star: 1, boot: 2 };

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** How brightly a stunned pest is lit this many seconds into its stagger, from 0 to 1. */
export const stunFlash = (seconds: number): number => FLASH.low + (1 - FLASH.low) * Math.sin(Math.PI * FLASH.perSecond * seconds) ** 2;

/** Everything the boot can finish: staggered slugs, beetles, spitters, moles and harvester pests, and a beetle on its back. */
export function stunnedOf(slugs: readonly (Point & { readonly staggered?: number; readonly temper: Temper })[], { beetles, spitters, moles, harvesters }: Pick<Phase2State, "beetles" | "spitters" | "moles" | "harvesters">): readonly Stunned[] {
  const reeling = slugs.flatMap(({ x, z, staggered = 0, temper }) => (staggered > 0 ? [{ x, z, left: clamp(staggered / POISE.stagger), seconds: staggered, above: ABOVE.slug * TEMPER_LOOKS[temper].size }] : []));
  const heavy = beetles.flatMap(({ x, z, act, since, elite }) => {
    const seconds = act === "staggered" ? BEETLE_ATTACK.stagger : act === "flipped" ? BEETLE_ATTACK.flipped : null;
    return seconds === null ? [] : [{ x, z, left: clamp(1 - since / seconds), seconds: seconds - since, above: elite ? ABOVE.ironback : ABOVE.beetle }];
  });
  const others = [...spitters.map((each) => ({ ...each, above: ABOVE.spitter })), ...moles.map((each) => ({ ...each, above: ABOVE.mole })), ...harvesters.map((each) => ({ ...each, above: ABOVE.harvester }))];
  const swaying = others.flatMap(({ x, z, act, since, above }) => (act === "staggered" ? [{ x, z, left: clamp(1 - since / POISE.stagger), seconds: POISE.stagger - since, above }] : []));
  return [...reeling, ...heavy, ...swaying];
}

/** The nearest stunned pest this player can kick, or can still run straight to before it wakes. */
export function kickable(stunned: readonly Stunned[], self: Runner | null, solids: readonly Box[] = []): Stunned | undefined {
  if (!self) return undefined;
  const canHave = (pest: Stunned): boolean => {
    const way = distance(self, pest) - FINISH.reach;
    return way <= 0 || (way <= self.pace * (pest.seconds - NOTICE_SECONDS) && blockedAlong(self, pest, solids) === null);
  };
  return nearest(self, stunned.filter(canHave));
}

/** The pests with a ring and full stars: `first`, and each that lies too far from those for its ring to touch theirs. */
function standingOut(stunned: readonly Stunned[], first: Stunned | undefined): readonly Stunned[] {
  return [...(first ? [first] : []), ...stunned].reduce<readonly Stunned[]>((chosen, pest) => (chosen.some((each) => distance(each, pest) < FINISH.reach * 2) ? chosen : [...chosen, pest]), []);
}

/**
 * What to draw for each stunned pest: a ring as wide as the boot reaches, three stars going round, and a boot mark over the one
 * `self` can run to. In reach, the prompt says it. One that lies close to another with all that has only small stars.
 */
export function stunMarks(stunned: readonly Stunned[], self: Runner | null, clock: number, solids: readonly Box[] = []): readonly StunMark[] {
  const next = kickable(stunned, self, solids);
  // Once the nearest can no longer be reached in time its ring stays, or it would jump to a pest nobody can kick.
  const full = standingOut(stunned, next ?? (self ? nearest(self, stunned) : undefined));
  return stunned.flatMap((pest) => {
    const { x, z, left, above } = pest;
    const isFull = full.includes(pest);
    const gold = isFull && self !== null && distance(self, { x, z }) <= FINISH.reach;
    const scale = isFull ? 1 : STARS.small;
    const stars = Array.from({ length: STARS.count }, (_, index): StunMark => {
      const round = (clock * STARS.rounds + index / STARS.count) * Math.PI * 2;
      const y = above + Math.sin(round * 2) * STARS.bob;
      return { kind: "star", x: x + Math.cos(round) * STARS.radius * scale, y, z: z + Math.sin(round) * STARS.radius * scale, size: STARS.size * scale, look: clock * STARS.spin + index, gold };
    });
    if (!isFull) return stars;
    const ring: StunMark = { kind: "ring", x, y: RING_HEIGHT, z, size: FINISH.reach * 2, look: left, gold };
    const boot: StunMark = { kind: "boot", x, y: above + BOOT.up + Math.abs(Math.sin(clock * BOOT.rate)) * BOOT.bob, z, size: BOOT.size, look: 0, gold };
    return pest === next && !gold ? [ring, ...stars, boot] : [ring, ...stars];
  });
}

/** A star and a boot on a round plate, side by side: white where the mark's color goes, black where ink goes. */
function drawSigns(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 2;
  canvas.height = CELL;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the signs over a stunned pest");
  context.lineJoin = "round";
  context.strokeStyle = "#000";
  // Half of a line this thick ends up under the fill, and the rest is the ink around the star.
  context.lineWidth = 24;
  context.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const turn = (point / 10) * Math.PI * 2 - Math.PI / 2;
    const out = point % 2 === 0 ? 42 : 20;
    context.lineTo(CELL / 2 + Math.cos(turn) * out, CELL / 2 + Math.sin(turn) * out);
  }
  context.closePath();
  context.stroke();
  context.fillStyle = "#fff";
  context.fill();
  drawBoot(context);
  return new CanvasTexture(canvas);
}

/** The boot is drawn on a square 24 units wide, as the ping signs are. */
function drawBoot(context: CanvasRenderingContext2D): void {
  context.beginPath();
  context.arc(CELL * 1.5, CELL / 2, 52, 0, Math.PI * 2);
  context.lineWidth = 18;
  context.stroke();
  context.fill();
  context.translate(CELL, 0);
  context.scale(CELL / 24, CELL / 24);
  context.fillStyle = "#000";
  context.beginPath();
  context.moveTo(7.4, 5.6);
  context.lineTo(12.8, 5.6);
  context.lineTo(12.8, 10.8);
  context.bezierCurveTo(15.6, 11, 18, 12.4, 18, 15);
  context.lineTo(18, 18);
  context.lineTo(7.4, 18);
  context.closePath();
  context.fill();
  // A line of light between the boot and its sole, and one under its cuff.
  context.fillStyle = "#fff";
  context.fillRect(7.4, 15.9, 10.6, 0.8);
  context.fillRect(7.4, 7.4, 5.4, 0.8);
}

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
/** look: kind (0 a ring, 1 a star, 2 a boot mark), what is left of the stagger or how far the star has turned, and gold for a player in reach. */
const fragmentShader = /* glsl */ `
  uniform sampler2D signs;
  uniform vec3 cream;
  uniform vec3 gold;
  uniform vec3 ink;
  uniform float clock;
  varying vec2 spot;
  varying vec3 shape;
  void main() {
    vec3 tint = mix(cream, gold, shape.z);
    vec2 from = spot - 0.5;
    if (shape.x < 0.5) {
      float away = length(from) * 2.0;
      float soft = fwidth(away);
      // A little thicker in gold, which stands out less from soil and paths than cream does.
      float inner = 0.94 - 0.025 * shape.z;
      float band = smoothstep(inner - soft, inner, away) * (1.0 - smoothstep(1.0 - soft, 1.0, away));
      // Runs down clockwise from the far side, like the revive ring.
      float turn = fract(atan(from.x, from.y) / 6.2831853 + 1.0);
      float left = step(turn, shape.y);
      // A faint wash inside, so the reach reads as ground to stand on. It beats for whoever stands on it.
      float wash = (1.0 - smoothstep(0.94 - soft, 0.94, away)) * (0.015 + 0.09 * smoothstep(0.62, 0.94, away));
      float beat = 1.0 + shape.z * (0.6 + 0.4 * sin(clock * 9.0));
      float alpha = max(band * (0.3 + 0.7 * left), wash * beat);
      if (alpha < 0.01) discard;
      gl_FragColor = vec4(tint, alpha);
      return;
    }
    float isBoot = step(1.5, shape.x);
    float turned = shape.y * (1.0 - isBoot);
    vec2 at = mat2(cos(turned), -sin(turned), sin(turned), cos(turned)) * from + 0.5;
    if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) discard;
    vec4 sign = texture2D(signs, vec2((at.x + isBoot) * 0.5, at.y));
    if (sign.a < 0.05) discard;
    gl_FragColor = vec4(mix(ink, tint, sign.r), sign.a);
  }
`;

/** What shows that a pest is stunned and can be kicked: its ring on the ground, its stars, and the boot mark over it. One draw for all of them. */
export function createStunned() {
  const geometry = new PlaneGeometry(1, 1);
  const looks = new InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute("look", looks);
  const uniforms = {
    signs: { value: drawSigns() },
    // Brighter than the palette, because the final tone curve dims everything: the cream of the warnings, and the gold of the prompt.
    cream: { value: new Color(PALETTE.cream).multiplyScalar(1.25) },
    gold: { value: new Color(PALETTE.gold).multiplyScalar(1.6) },
    ink: { value: new Color(0x2a1a1a) },
    clock: { value: 0 },
  };
  const mesh = new InstancedMesh(geometry, new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false }), CAPACITY);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.name = "stunned";
  mesh.renderOrder = 9;
  mesh.count = 0;
  mesh.visible = false;
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();

  return {
    mesh,
    /** `self` is this player while on their feet, or null. `solids` is what they cannot walk through. */
    update(stunned: readonly Stunned[], self: Runner | null, solids: readonly Box[], seconds: number): void {
      uniforms.clock.value += seconds;
      const marks = stunMarks(stunned, self, uniforms.clock.value, solids).slice(0, CAPACITY);
      marks.forEach(({ kind, x, y, z, size: across, look, gold }, index) => {
        mesh.setMatrixAt(index, matrix.compose(at.set(x, y, z), kind === "ring" ? FLAT : FACING, size.set(across, across, 1)));
        looks.setXYZ(index, KINDS[kind], look, Number(gold));
      });
      mesh.count = marks.length;
      mesh.visible = marks.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      looks.needsUpdate = true;
    },
    reset(): void {
      mesh.count = 0;
      mesh.visible = false;
    },
  };
}
