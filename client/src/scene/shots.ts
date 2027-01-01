import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import type { Point, Slot } from "../../../shared/state";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import type { Pose } from "../net/interpolation";
import { arcHeight, BURST_PATIENCE, isFrom, pathAt, type ShotLook, speedOf, wantedHeight } from "./flight";
import { roomFor } from "./room";

/** Shots there is room for at first. With every one of them in the air the pool doubles. */
const CAPACITY = 72;
/** Seconds a shot takes to glide from the barrel onto the path the server has it on. */
const SETTLE_SECONDS = 0.16;
/** How quickly a shot rises to a crow, per second. */
const RISE_RATE = 15;
/** Further off than this, a hit was not by this shot, in meters. */
const HIT_REACH = 2.5;
/** Seconds a bolt that hit nothing stays stuck in the ground, the last of them shrinking away. */
const STUCK = { seconds: 1.1, shrink: 0.25, tip: 0.75 } as const;
/** Bright enough to glow. */
const glow = (hex: number, by: number) => new Color(hex).multiplyScalar(by);
const TRAIL: Readonly<Record<ShotLook, { readonly length: number; readonly width: number; readonly color: Color }>> = {
  seed: { length: 1.5, width: 1, color: glow(PALETTE.gold, 3) },
  bolt: { length: 2.6, width: 1.5, color: glow(PALETTE.carrot, 2.2) },
  tomato: { length: 0, width: 0, color: glow(PALETTE.red, 1) },
  pellet: { length: 1.1, width: 0.9, color: glow(PALETTE.blue, 5) },
  pumpkin: { length: 0.7, width: 0.8, color: glow(PALETTE.cream, 2.2) },
  slug: { length: 1.3, width: 1.8, color: glow(PALETTE.cream, 1.6) },
};
const SEED_SHAPE = new Vector3(2.6, 0.8, 0.8);
const BOLT_SCALE = 1.15;
const TOMATO_SCALE = 0.95;
const BALL_SCALE = 1.1;
/** A tomato grows out of the barrel over this many seconds, and shrinks a little as it rises toward the camera, so it does not pop. */
const TOMATO_GROW = 0.12;
const TOMATO_RISE_SHRINK = 0.07;
/** Turns per second while it flies. */
const TUMBLE = 1.4;

interface Shot {
  look: ShotLook;
  slot: Slot | null;
  /** Where the shooter stood. */
  x: number;
  z: number;
  angle: number;
  distance: number;
  /** The barrel, compared to where the server has the shot at the same moment. */
  readonly offset: Vector3;
  /** Where it is drawn. */
  readonly at: Vector3;
  pitch: number;
  age: number;
  live: boolean;
  /** Seconds left of being stuck in the ground. */
  stuck: number;
  /** A turret's: it cannot hit a crow, so it never rises to one. */
  low: boolean;
}

const blank = (): Shot => ({ look: "seed", slot: null, x: 0, z: 0, angle: 0, distance: 0, offset: new Vector3(), at: new Vector3(), pitch: 0, age: 0, live: false, stuck: 0, low: false });
const NO_CROWS: readonly never[] = [];

/** A streak that starts at 0 and thins out toward -x, see-through at its tail. */
function trail(): BufferGeometry {
  const cone = new ConeGeometry(0.06, 1, 5, 1, true).rotateZ(Math.PI / 2).translate(-0.5, 0, 0);
  const position = cone.getAttribute("position");
  const colors = Array.from({ length: position.count }, (_, index) => [1, 1, 1, 0.75 * (1 + position.getX(index))]).flat();
  return cone.setAttribute("color", new Float32BufferAttribute(colors, 4));
}

function many(geometry: BufferGeometry, material: Material): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, CAPACITY);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.setColorAt(0, new Color(1, 1, 1));
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

/** Everything that was shot and has not landed. The server decides what it hits; this is only the picture. */
export function createShots(models: Models) {
  const toon = toonMaterial();
  const meshes = {
    seeds: many(new IcosahedronGeometry(0.075, 1), new MeshBasicMaterial()),
    trails: many(trail(), new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })),
    bolts: many(models.prop("CarrotBolt"), toon),
    tomatoes: many(models.prop("TomatoShot"), toon),
    // The ball the slug shot fitting carries, turned about its own middle.
    balls: many(models.prop("FitSlugShot").clone().center(), toon),
  };
  const all = Object.values(meshes);
  meshes.tomatoes.castShadow = true;
  const group = new Group();
  group.add(...all);

  const pool = Array.from({ length: CAPACITY }, blank);
  /** The tomatoes in the air, for their shadows. */
  let lobbed: readonly Vector3[] = [];
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const stretch = new Vector3();
  const plain = new Color(1, 1, 1);

  function draw(mesh: InstancedMesh, { at }: Shot, color: Color): void {
    roomFor(mesh, mesh.count);
    mesh.setMatrixAt(mesh.count, matrix.compose(at, turn, stretch));
    mesh.setColorAt(mesh.count, color);
    mesh.count += 1;
  }

  function place(shot: Shot): void {
    const { look, angle, pitch, age } = shot;
    const { length, width, color } = TRAIL[look];
    if (look === "tomato") {
      turn.setFromEuler(euler.set(age * TUMBLE * Math.PI * 2, Math.PI / 2 - angle, 0, "YXZ"));
      stretch.setScalar((TOMATO_SCALE * (0.45 + 0.55 * Math.min(1, age / TOMATO_GROW))) / (1 + shot.at.y * TOMATO_RISE_SHRINK));
      draw(meshes.tomatoes, shot, plain);
      return;
    }
    if (look === "bolt") {
      // Spins on its way, like an arrow.
      turn.setFromEuler(euler.set(-pitch, Math.PI / 2 - angle, shot.stuck > 0 ? 0 : age * 16, "YXZ"));
      stretch.setScalar(BOLT_SCALE * (shot.stuck > 0 ? Math.min(1, shot.stuck / STUCK.shrink) : 1));
      draw(meshes.bolts, shot, plain);
      if (shot.stuck > 0) return;
    }
    if (look === "slug") {
      turn.setFromEuler(euler.set(age * TUMBLE * Math.PI * 2, -angle, 0, "YXZ"));
      stretch.setScalar(BALL_SCALE);
      draw(meshes.balls, shot, plain);
    }
    turn.setFromEuler(euler.set(0, -angle, pitch, "YZX"));
    if (look !== "bolt" && look !== "slug") {
      stretch.copy(SEED_SHAPE);
      draw(meshes.seeds, shot, color);
    }
    stretch.set(Math.min(length, age * speedOf(look, shot.distance) + 0.1), width, width);
    draw(meshes.trails, shot, color);
  }

  /** Moves one shot. Returns false once it is over. */
  function fly(shot: Shot, seconds: number, crows: readonly (Point & { readonly height: number })[]): boolean {
    const { look, angle, distance, at, offset } = shot;
    if (shot.stuck > 0) {
      shot.stuck -= seconds;
      return shot.stuck > 0;
    }
    shot.age += seconds;
    const { along, left } = pathAt(look, distance, shot.age);
    const unsettled = Math.max(0, 1 - shot.age / SETTLE_SECONDS);
    const before = at.y;
    at.x = shot.x + Math.cos(angle) * along + offset.x * unsettled;
    at.z = shot.z + Math.sin(angle) * along + offset.z * unsettled;
    if (look === "tomato") {
      at.y = arcHeight(distance === 0 ? 1 - left / (left + shot.age) : along / distance, offset.y, distance);
      return left > -BURST_PATIENCE;
    }
    const wanted = wantedHeight(look, at, angle, distance - along, shot.low ? NO_CROWS : crows);
    at.y += (wanted - at.y) * (1 - Math.exp(-RISE_RATE * seconds));
    if (seconds > 0) shot.pitch = Math.atan2(at.y - before, speedOf(look, distance) * seconds);
    if (left > 0) return true;
    if (look !== "bolt") return false;
    shot.stuck = STUCK.seconds;
    shot.pitch = -STUCK.tip;
    return true;
  }

  /** A shot nobody is using. With all of them in the air there are twice as many, so one more never ends another early. */
  function unused(): Shot | undefined {
    const free = pool.find((shot) => !shot.live);
    if (free) return free;
    const more = Array.from({ length: pool.length }, blank);
    pool.push(...more);
    return more[0];
  }

  function closest(at: Point, fits: (shot: Shot) => boolean): Shot | undefined {
    let found: Shot | undefined;
    let gap = HIT_REACH;
    for (const shot of pool) {
      if (!shot.live || shot.stuck > 0 || !fits(shot)) continue;
      const away = Math.hypot(shot.at.x - at.x, shot.at.z - at.z);
      if (away < gap) [found, gap] = [shot, away];
    }
    return found;
  }

  return {
    group,
    lobbed: (): readonly Vector3[] => lobbed,
    /** Sends a shot along the server's path. It is drawn leaving the barrel at `muzzle`. `slot` is null for a turret, whose shots stay `low`. */
    add(look: ShotLook, slot: Slot | null, { x, z, angle }: Pose, distance: number, muzzle: Vector3, low = false): void {
      const shot = unused();
      if (!shot) return;
      const { along } = pathAt(look, distance, 0);
      Object.assign(shot, { look, slot, x, z, angle, distance, pitch: 0, age: 0, live: true, stuck: 0, low });
      shot.offset.set(muzzle.x - x - Math.cos(angle) * along, muzzle.y, muzzle.z - z - Math.sin(angle) * along);
      shot.at.copy(muzzle);
    },
    /** Something was hit at `at`. Takes away the shot that did it, unless it goes on through. */
    stop(slot: Slot | null, at: Point): void {
      const shot = closest(at, (each) => isFrom(each.slot, each.look, slot));
      if (shot && shot.look !== "bolt") shot.live = false;
    },
    /** The tomato that came down at `at` is now a splash. */
    burst(slot: Slot | null, at: Point): void {
      const shot = closest(at, (each) => each.look === "tomato" && each.slot === slot);
      if (shot) shot.live = false;
    },
    update(seconds: number, crows: readonly (Point & { readonly height: number })[]): void {
      for (const mesh of all) mesh.count = 0;
      for (const shot of pool) {
        if (!shot.live) continue;
        shot.live = fly(shot, seconds, crows);
        if (shot.live) place(shot);
      }
      for (const mesh of all) {
        if (mesh.count === 0) continue;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      if (meshes.tomatoes.count > 0 || lobbed.length > 0) lobbed = pool.filter(({ live, look }) => live && look === "tomato").map(({ at }) => at);
    },
  };
}
