import { Color, Euler, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { TURRET } from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import { roomFor } from "./room";

const SCALE = 0.95;
/** Where each part sits, in meters above the ground, and how far ahead the gun does. */
const BODY = 0.74;
const GUN = { up: 1.1, ahead: 0.1, muzzle: 1.12, middle: 0.14 } as const;
const HEAD = 1.42;
/** How quickly it turns toward a pest, and lazily when there is none, per second. */
const TURN = { hunting: 7, idle: 1.4 } as const;
/** With nothing to shoot it looks around: how far, in radians, and how many times a second. */
const LOOK = { body: 0.8, head: 0.5, pace: 0.11 } as const;
/** A shot throws the gun back, in meters, and the whole scarecrow a little, in radians. */
const RECOIL = { seconds: 0.2, back: 0.2, tip: 0.14 } as const;
/** Straw and cloth are never quite still. */
const SWAY = { tip: 0.035, rate: 1.7 } as const;
const BLINK = { every: 3.7, seconds: 0.13 } as const;
/** Calm eyes are golden and hunting eyes red. Bright enough to glow after dark. */
const EYES = { calm: new Color(PALETTE.gold), hunting: new Color(PALETTE.red).lerp(new Color(PALETTE.carrot), 0.3), day: 1.1, night: 3.4 } as const;

type Part = "TurretBase" | "TurretBody" | "TurretGun" | "TurretHead";

interface Scene {
  readonly slugs: readonly Point[];
  /** How bright lanterns are, from 0 to 1. */
  readonly lamps: number;
  readonly clock: number;
  /** Draws the blueprint's fitting on the head, given where the head is. */
  readonly fit?: (head: Matrix4) => void;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const matrix = new Matrix4();
const part = new Matrix4();
const root = new Matrix4();
const place = new Vector3();
const turn = new Quaternion();
const euler = new Euler();
const size = new Vector3();
const color = new Color();

/** The slug the rules would shoot: the nearest one in range. */
export function targetOf({ x, z }: Point, slugs: readonly Point[]): Point | null {
  let target: Point | null = null;
  let gap: number = TURRET.range;
  for (const slug of slugs) {
    const away = Math.hypot(slug.x - x, slug.z - z);
    if (away <= gap) [target, gap] = [slug, away];
  }
  return target;
}

/** One Scarecrow Turret. Angles are the rules' own: 0 is +x. */
export function createTurret(at: Point, id: number) {
  let facing = Math.PI / 2;
  let recoil = 0;
  let alert = 0;

  const offset = (kind: Part, up: number, ahead: number, yaw: number, tip: number, draw: (kind: Part, at: Matrix4) => void): void => {
    turn.setFromEuler(euler.set(tip, yaw, 0, "YXZ"));
    part.compose(place.set(0, up, ahead), turn, size.set(1, 1, 1));
    draw(kind, matrix.multiplyMatrices(root, part));
  };

  return {
    /** Throws the gun back. The shot left along `angle`, so it points exactly there. */
    shoot(angle: number): void {
      recoil = 1;
      facing += wrap(angle - facing) * 0.8;
    },
    /** Puts the end of the gun into `target`, and returns where it points. */
    muzzle(target: Vector3): number {
      target.set(at.x + Math.cos(facing) * GUN.muzzle * SCALE, (GUN.up + GUN.middle) * SCALE, at.z + Math.sin(facing) * GUN.muzzle * SCALE);
      return facing;
    },
    draw(
      { wide, tall }: { readonly wide: number; readonly tall: number },
      draw: (kind: Part, at: Matrix4) => void,
      eyes: InstancedMesh,
      { slugs, lamps, clock, fit }: Scene,
      seconds: number,
    ): void {
      const target = targetOf(at, slugs);
      const own = clock + id * 3.1;
      // Looks to one side, rests, and looks to the other.
      const glance = Math.tanh(Math.sin(own * Math.PI * 2 * LOOK.pace) * 3);
      const wanted = target ? Math.atan2(target.z - at.z, target.x - at.x) : Math.PI / 2 + glance * LOOK.body;
      facing += wrap(wanted - facing) * (1 - Math.exp(-(target ? TURN.hunting : TURN.idle) * seconds));
      alert += (Number(target !== null) - alert) * (1 - Math.exp(-6 * seconds));
      recoil = Math.max(0, recoil - seconds / RECOIL.seconds);

      size.set(wide * SCALE, tall * SCALE, wide * SCALE);
      draw("TurretBase", matrix.compose(place.set(at.x, 0, at.z), turn.identity(), size));
      const kick = recoil * recoil;
      const sway = Math.sin(own * SWAY.rate) * SWAY.tip;
      turn.setFromEuler(euler.set(-kick * RECOIL.tip, Math.PI / 2 - facing, sway * (1 - alert), "YXZ"));
      root.compose(place.set(at.x, 0, at.z), turn, size);
      offset("TurretBody", BODY, 0, 0, 0, draw);
      offset("TurretGun", GUN.up, GUN.ahead - kick * RECOIL.back, 0, 0, draw);
      const look = Math.sin(own * Math.PI * 2 * LOOK.pace * 2.3) * LOOK.head * (1 - alert);
      offset("TurretHead", HEAD, 0, look, 0.06 + sway * 1.5 + kick * 0.2, draw);
      fit?.(matrix);

      const isBlinking = own % BLINK.every < BLINK.seconds;
      if (isBlinking) return;
      roomFor(eyes, eyes.count);
      eyes.setMatrixAt(eyes.count, matrix);
      eyes.setColorAt(eyes.count, color.lerpColors(EYES.calm, EYES.hunting, alert).multiplyScalar(EYES.day + (EYES.night - EYES.day) * lamps));
      eyes.count += 1;
      eyes.instanceMatrix.needsUpdate = true;
      if (eyes.instanceColor) eyes.instanceColor.needsUpdate = true;
    },
  };
}

export type Turret = ReturnType<typeof createTurret>;
