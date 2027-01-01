import { Color, Euler, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { Point } from "../../../shared/state";
import { BOLT_THROWER, SPITTER, TURRET } from "../../../shared/tuning";
import type { TurretMake } from "../../../shared/turrets";
import { PALETTE } from "../art/palette";
import { roomFor } from "./room";

const SCALE = 0.95;
/** Where each part sits, in meters above the ground, and how far ahead the gun does. */
const BODY = 0.74;
const GUN = { up: 1.1, ahead: 0.1, muzzle: 1.12, middle: 0.14 } as const;
const HEAD = 1.42;
/** How quickly it turns toward a pest, and lazily when there is none, per second. */
const TURN = { hunting: 7, idle: 1.4 } as const;
/** With nothing to shoot it looks around: how far, in radians, and how many times a second. Another make only stirs, this share of that, about where it last aimed. */
const LOOK = { body: 0.8, head: 0.5, pace: 0.11, stir: 0.25 } as const;
/** A shot throws the gun back, in meters, and the whole scarecrow a little, in radians. */
const RECOIL = { seconds: 0.2, back: 0.2, tip: 0.14 } as const;
/** Straw and cloth are never quite still. */
const SWAY = { tip: 0.035, rate: 1.7 } as const;
const BLINK = { every: 3.7, seconds: 0.13 } as const;
/** Calm eyes are golden and hunting eyes red. Bright enough to glow after dark. */
const EYES = { calm: new Color(PALETTE.gold), hunting: new Color(PALETTE.red).lerp(new Color(PALETTE.carrot), 0.3), day: 1.1, night: 3.4 } as const;
/** A stopped turret hangs forward under the slime that stopped it, dark and still: how long, how far in radians, how quickly it sags and rises, and the slime's size. */
const STOPPED = { seconds: SPITTER.jamSeconds, hang: 0.42, rate: 9, goo: 0.8 } as const;

type NewMake = Exclude<TurretMake, "scarecrow">;
/** The one model each new make is. It stands on the base where the scarecrow's body does and points the way its gun would. */
export const MAKE_PARTS = { mortar: "TurretMortar", bolt: "TurretBolt", rattle: "TurretRattle" } as const satisfies Readonly<Record<NewMake, string>>;
export type Part = "TurretBase" | "TurretBody" | "TurretGun" | "TurretHead" | (typeof MAKE_PARTS)[NewMake];

/**
 * What differs from make to make: where a shot leaves it, ahead and up in meters; what a shot does to its one model, thrown back and down
 * in meters and tipped in radians over so many seconds; how far a clap whirls it; where slime lies on it; and how far it sees what it turns to.
 */
const MOVES: Readonly<Record<TurretMake, { readonly muzzle: readonly [ahead: number, up: number]; readonly seconds: number; readonly back: number; readonly sink: number; readonly tip: number; readonly whirl: number; readonly top: number; readonly sees: number }>> = {
  scarecrow: { muzzle: [GUN.muzzle, GUN.up + GUN.middle], seconds: RECOIL.seconds, back: RECOIL.back, sink: 0, tip: RECOIL.tip, whirl: 0, top: 1.74, sees: TURRET.range },
  // The barrel drives down into its cheeks.
  mortar: { muzzle: [0.8, 1.85], seconds: 0.4, back: 0.1, sink: 0.16, tip: 0.1, whirl: 0, top: 1.5, sees: 0 },
  bolt: { muzzle: [0.95, 1.45], seconds: 0.28, back: 0.24, sink: 0, tip: 0.07, whirl: 0, top: 1.42, sees: BOLT_THROWER.range },
  // A rattle is swung round its post: two whole turns, so it ends as it began.
  rattle: { muzzle: [0, 1.7], seconds: 0.55, back: 0, sink: 0, tip: 0, whirl: Math.PI * 4, top: 1.78, sees: 0 },
};

/** The scarecrow's pair of eyes again, small, as the lamp of each new make: how far up and ahead it sits on the model, how far it is tipped to face the sky, and its size. */
const LAMPS: Readonly<Record<NewMake, { readonly up: number; readonly ahead: number; readonly tip: number; readonly size: number }>> = {
  mortar: { up: 1.02, ahead: 0.63, tip: -0.9, size: 0.8 },
  bolt: { up: 0.72, ahead: -0.2, tip: -0.9, size: 0.8 },
  rattle: { up: 0.98, ahead: 0, tip: -0.9, size: 0.8 },
};

interface Scene {
  readonly slugs: readonly Point[];
  /** Beetles and spitters: all a bolt thrower turns to. */
  readonly brutes: readonly Point[];
  /** How bright lanterns are, from 0 to 1. */
  readonly lamps: number;
  readonly clock: number;
  /** Draws the blueprint's fitting on the head, given where the head is. */
  readonly fit?: (head: Matrix4) => void;
  /** Draws the slime that stopped it, given where it lies. */
  readonly goo: (at: Matrix4) => void;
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

/** What the rules would shoot: the nearest of these within `range` meters. */
export function targetOf({ x, z }: Point, pests: readonly Point[], range: number = TURRET.range): Point | null {
  let target: Point | null = null;
  let gap = range;
  for (const pest of pests) {
    const away = Math.hypot(pest.x - x, pest.z - z);
    if (away <= gap) [target, gap] = [pest, away];
  }
  return target;
}

/** One turret of any make. Angles are the rules' own: 0 is +x. */
export function createTurret(at: Point, id: number, make: TurretMake = "scarecrow") {
  const move = MOVES[make];
  let facing = Math.PI / 2;
  /** Where it rests between shots. A scarecrow looks out over the field; another make stays on where its last shot went, since the next comes from there too. */
  let home = facing;
  let recoil = 0;
  let alert = 0;
  /** Seconds left of being stopped, and how far it hangs for it, from 0 to 1. */
  let stopped = 0;
  let hang = 0;
  /** A glob stopped it, so slime lies on it. A beetle's blow leaves none. */
  let slimed = false;

  const offset = (kind: Part, up: number, ahead: number, yaw: number, tip: number, draw: (kind: Part, at: Matrix4) => void): void => {
    turn.setFromEuler(euler.set(tip, yaw, 0, "YXZ"));
    part.compose(place.set(0, up, ahead), turn, size.set(1, 1, 1));
    draw(kind, matrix.multiplyMatrices(root, part));
  };

  /** One pair of lights at `matrix`, golden, or red at the thing it hunts, and out as it hangs. */
  function light(eyes: InstancedMesh, lamps: number, at: Matrix4): void {
    roomFor(eyes, eyes.count);
    eyes.setMatrixAt(eyes.count, at);
    eyes.setColorAt(eyes.count, color.lerpColors(EYES.calm, EYES.hunting, alert).multiplyScalar((EYES.day + (EYES.night - EYES.day) * lamps) * (1 - hang)));
    eyes.count += 1;
    eyes.instanceMatrix.needsUpdate = true;
    if (eyes.instanceColor) eyes.instanceColor.needsUpdate = true;
  }

  /** A new make's one model, and its lamp unless it stands stopped. */
  function drawMake(kind: NewMake, draw: (kind: Part, at: Matrix4) => void, eyes: InstancedMesh, lamps: number): void {
    const kick = recoil * recoil;
    offset(MAKE_PARTS[kind], BODY - kick * move.sink, -kick * move.back, 0, 0, draw);
    if (hang > 0.5) return;
    const lamp = LAMPS[kind];
    turn.setFromEuler(euler.set(lamp.tip, 0, 0));
    light(eyes, lamps, matrix.multiply(part.compose(place.set(0, lamp.up, lamp.ahead), turn, size.setScalar(lamp.size))));
  }

  /** The scarecrow's own three parts on the root, and its eyes unless it blinks or stands stopped. */
  function drawScarecrow(draw: (kind: Part, at: Matrix4) => void, eyes: InstancedMesh, { lamps, fit }: Scene, own: number, sway: number): void {
    const kick = recoil * recoil;
    offset("TurretBody", BODY, 0, 0, 0, draw);
    offset("TurretGun", GUN.up, GUN.ahead - kick * move.back, 0, 0, draw);
    const look = Math.sin(own * Math.PI * 2 * LOOK.pace * 2.3) * LOOK.head * (1 - alert) * (1 - hang);
    offset("TurretHead", HEAD, 0, look, 0.06 + sway * 1.5 + kick * 0.2, draw);
    fit?.(matrix);
    if (own % BLINK.every < BLINK.seconds || hang > 0.5) return;
    light(eyes, lamps, matrix);
  }

  return {
    /** Throws it back, or whirls a rattle. The shot left along `angle`, so it points exactly there. */
    shoot(angle: number): void {
      recoil = 1;
      if (make === "scarecrow") facing += wrap(angle - facing) * 0.8;
      else home = facing = angle;
    },
    /** A glob or a beetle stopped it: it hangs until the rules let it fire again, under the glob's slime if it was one. */
    jam(byGlob = true, seconds: number = STOPPED.seconds): void {
      stopped = seconds;
      slimed = byGlob;
    },
    /** Puts the end of the gun into `target`, and returns where it points. */
    muzzle(target: Vector3): number {
      const [ahead, up] = move.muzzle;
      target.set(at.x + Math.cos(facing) * ahead * SCALE, up * SCALE, at.z + Math.sin(facing) * ahead * SCALE);
      return facing;
    },
    draw({ wide, tall }: { readonly wide: number; readonly tall: number }, draw: (kind: Part, at: Matrix4) => void, eyes: InstancedMesh, scene: Scene, seconds: number): void {
      stopped = Math.max(0, stopped - seconds);
      hang += (Number(stopped > 0) - hang) * (1 - Math.exp(-STOPPED.rate * seconds));
      // A stopped turret sees nothing.
      const target = stopped > 0 || move.sees === 0 ? null : targetOf(at, make === "scarecrow" ? scene.slugs : scene.brutes, move.sees);
      const own = scene.clock + id * 3.1;
      // Looks to one side, rests, and looks to the other.
      const glance = Math.tanh(Math.sin(own * Math.PI * 2 * LOOK.pace) * 3);
      const wanted = target ? Math.atan2(target.z - at.z, target.x - at.x) : home + glance * LOOK.body * (make === "scarecrow" ? 1 : LOOK.stir);
      if (stopped === 0) facing += wrap(wanted - facing) * (1 - Math.exp(-(target ? TURN.hunting : TURN.idle) * seconds));
      alert += (Number(target !== null) - alert) * (1 - Math.exp(-6 * seconds));
      recoil = Math.max(0, recoil - seconds / move.seconds);

      size.set(wide * SCALE, tall * SCALE, wide * SCALE);
      draw("TurretBase", matrix.compose(place.set(at.x, 0, at.z), turn.identity(), size));
      const kick = recoil * recoil;
      const sway = Math.sin(own * SWAY.rate) * SWAY.tip * (1 - hang);
      // A whirl is quick at first and runs out, like a rattle let go.
      const whirl = move.whirl * (recoil > 0 ? 1 - recoil ** 3 : 0);
      turn.setFromEuler(euler.set(hang * STOPPED.hang - kick * move.tip, Math.PI / 2 - facing - whirl, sway * (1 - alert), "YXZ"));
      root.compose(place.set(at.x, 0, at.z), turn, size);
      if (make === "scarecrow") drawScarecrow(draw, eyes, scene, own, sway);
      else drawMake(make, draw, eyes, scene.lamps);
      if (hang < 0.05 || !slimed) return;
      part.compose(place.set(0, move.top, 0.06), turn.identity(), size.setScalar(STOPPED.goo * hang));
      scene.goo(matrix.multiplyMatrices(root, part));
    },
  };
}

export type Turret = ReturnType<typeof createTurret>;
