import { Euler, Matrix4, type Object3D, Quaternion, Vector3 } from "three";
import type { BlueprintId, Carried, Farm, Holder, Point, Pot, Tool } from "../../../shared/state";
import { KITCHEN } from "../../../shared/tuning";
import { isBuildable } from "../toolbelt";
import { createArm } from "./arms";
import type { Shape } from "./growth";
import { CARRIED, createHeld, FIT_ITEMS, isCrafted, isHeldItem } from "./held";
import { advance, type Hop, hopFrom, hopMatrix, LANDED } from "./hop";
import { DISH_ITEMS, type ItemKind, type Items } from "./items";
import { type Pose, READY } from "./reload";
import type { SwingPose } from "./swing";
import { createToyInHand } from "./toy";

/** Everything here is measured from the chest, in meters: to the farmer's left, up, and ahead. */
type Offset = readonly [left: number, up: number, ahead: number];

/** Held out in front. Walking away from the camera it is lifted over the hat, or nobody would see it. */
const DISH = { at: [0, 0.1, 0.56], lifted: [0, 0.82, 0.5], scale: 0.78, hands: 0.24 } as const;
const CAN = { at: [-0.3, -0.5, 0.2], pouring: [-0.16, -0.2, 0.46], tilt: 0.85, handle: 0.5, scale: 0.95 } as const;
/** The big one is wider, so it hangs further out and lower. */
const BIG_CAN = { ...CAN, at: [-0.38, -0.66, 0.2], pouring: [-0.18, -0.3, 0.5], handle: 0.7, scale: 0.86 } as const;
const BAG = { at: [0.17, -0.42, 0.33], scale: 0.85 } as const;
/** The free hand while sowing: into the bag, then out over the soil. */
const SOW = { bag: [0.08, 0.02, 0.36], out: [-0.34, -0.12, 0.5] } as const;
/** On the board: how far before its middle each hand works, how far to the side, and how high the knife goes. `tip` is how far the blade rocks, in radians. */
const CHOP = { before: 0.2, aside: 0.15, height: 1.06, lift: 0.2, perSecond: 3.2, tip: 0.5, scale: 1.25 } as const;
/** Both hands on a partner's back: how far apart, how high, and how they push, in meters and times a second. */
const HELP = { apart: 0.17, height: 0.42, push: 0.07, perSecond: 1.6 } as const;
/** Crawling: the hands take turns reaching ahead along the ground and pulling back. `ground` is in meters above it. */
const CRAWL = { out: 0.3, ahead: 0.52, stroke: 0.22, ground: 0.1, lift: 0.14 } as const;
const ARM_RATE = 13;
/** Seconds the hands take to go from one grip to the next, instead of jumping. */
const REGRIP_SECONDS = 0.24;
const SWAP_RATE = 16;
/** Seconds one pour or one throw of seeds takes. */
const WORK_SECONDS = 0.55;
/** A Seed Shooter's fitting is a little smaller than a crafted weapon's. */
const SHOOTER_FIT = 0.8;

export interface HandsState {
  readonly tool: Tool;
  readonly downed: boolean;
  readonly carrying: Carried | null;
  readonly chopping: Pot | null;
  /** Where the partner lies who is being helped up, if anyone. */
  readonly helping: Point | null;
  /** The farm has the Big Watering Can. */
  readonly bigCan: boolean;
  /** Levels of the crafted weapons. */
  readonly weapons: Farm["weapons"];
  /** Holds something to build, but the farm has none left to place. */
  readonly emptyHanded: boolean;
  /** How far through one left and one right pull of a crawl, in radians. */
  readonly stroke: number;
  /** Which way the farmer faces, in radians, as in the game rules. */
  readonly facing: number;
  /** The blueprint each weapon holds. Missing means none. */
  readonly fits?: Partial<Record<Holder, BlueprintId | null>>;
  /** How the farmer is stretched once the hands are done: they work on one of the usual size. */
  readonly shape: Shape;
  /** How far the Pink Wobbler is through its swing. Missing means at rest. */
  readonly swing?: SwingPose;
}

type Grip = "dish" | "can" | "bag" | "chop" | "help" | "weapon" | "toy" | "crawl" | "none";
/** The toy's own drawing takes all its pieces; its foot stands for it here. */
const TOY: ItemKind = "Wobbler1";

function gripFor({ tool, downed, carrying, chopping, helping, emptyHanded }: HandsState): Grip {
  if (downed) return "crawl";
  if (helping) return "help";
  if (carrying) return "dish";
  if (chopping) return "chop";
  if (isCrafted(tool)) return "weapon";
  if (tool === "wobbler") return "toy";
  // Something to build is carried like a dish.
  if (isBuildable(tool)) return emptyHanded ? "none" : "dish";
  return tool === "can" ? "can" : tool === "seeds" ? "bag" : "none";
}

/** Food that was cooked or chopped, whatever it is. It is never drawn by two people at once. */
const isFood = (item: ItemKind | null): boolean => item?.startsWith("Dish") === true || item?.startsWith("Chopped") === true;

function itemFor(grip: Grip, { carrying, tool, bigCan }: HandsState): ItemKind | null {
  if (grip === "can") return bigCan ? "BigWateringCan" : "WateringCan";
  if (grip === "bag") return "SeedBag";
  if (grip === "chop") return "Knife";
  if (grip === "toy") return TOY;
  if (grip === "weapon") return tool === "mortar" ? "Mortar" : (tool as string) === "blunderbuss" ? "Blunderbuss" : "Crossbow";
  if (grip !== "dish") return null;
  if (carrying) return DISH_ITEMS[carrying.dish][carrying.cooked ? "cooked" : "chopped"];
  return isBuildable(tool) ? CARRIED[tool].item : null;
}

const blend = (from: Offset, to: Offset, t: number): Offset => [
  from[0] + (to[0] - from[0]) * t,
  from[1] + (to[1] - from[1]) * t,
  from[2] + (to[2] - from[2]) * t,
];
const swell = (t: number): number => Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.7;

/** What a farmer holds, and the arms that hold it. The legs keep doing whatever they were doing. */
export function createHands(root: Object3D) {
  const arms = { left: createArm(root, "L"), right: createArm(root, "R") };
  const chest = root.getObjectByName("Chest") ?? root;
  const middle = new Vector3();
  const spot = new Vector3();
  const point = new Vector3();
  const there = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler();
  const matrix = new Matrix4();
  const wanted = { left: new Vector3(), right: new Vector3() };
  const weight = { left: 0, right: 0 };
  /** Where each hand was last frame, from the chest, and where it was when the grip changed. */
  const was = { left: new Vector3(), right: new Vector3() };
  const from = { left: new Vector3(), right: new Vector3() };
  let grip: Grip = "none";
  /** From 0 when the grip changes to 1 once the hands are there. */
  let regrip = 1;
  /** How much the elbows stick out as on the ground, from 0 to 1. */
  let flat = 0;
  let yaw = 0;
  let shown: ItemKind | null = null;
  let size = 0;
  let fit: ItemKind | null = null;
  let shooting = false;
  let hop: Hop = LANDED;
  let started = false;
  /** Seconds left of the current pour or throw. */
  let work = 0;
  let clock = 0;
  /** How far a dish is lifted over the hat, from 0 to 1. */
  let lift = 0;
  let shape: Shape = { wide: 1, tall: 1 };

  const locate = ([left, up, ahead]: Offset, into: Vector3): Vector3 =>
    into.set(middle.x + left * Math.cos(yaw) + ahead * Math.sin(yaw), middle.y + up, middle.z - left * Math.sin(yaw) + ahead * Math.cos(yaw));
  const held = createHeld(locate);
  const toy = createToyInHand(locate);
  let toyLevel = 1;
  const canOf = (item: ItemKind | null) => (item === "BigWateringCan" ? BIG_CAN : CAN);
  /** How high the knife is, from 0 on the board to 1. */
  const raised = () => Math.abs(Math.sin(clock * Math.PI * CHOP.perSecond));
  const dishAt = (): Offset => blend(DISH.at, DISH.lifted, lift);

  function crawlArm(side: 1 | -1, phase: number, into: Vector3): void {
    const pull = Math.sin(phase) * CRAWL.stroke;
    locate([side * CRAWL.out, 0, CRAWL.ahead + pull], into).setY(CRAWL.ground + Math.max(0, Math.cos(phase)) * CRAWL.lift);
  }

  /** Beside a place in the world, seen by someone who faces it: where the hand must reach before the farmer is stretched, to end up there. */
  function around({ x, z }: Point, facing: number, left: number, before: number, height: number, into: Vector3): void {
    into.set(x - Math.cos(facing) * before + Math.sin(facing) * left, height, z - Math.sin(facing) * before - Math.cos(facing) * left);
    into.sub(root.position).divide(there.set(shape.wide, shape.tall, shape.wide)).add(root.position);
  }

  function aimArms(grip: Grip, { tool, bigCan, weapons, stroke, facing, helping }: HandsState, pose: Pose): void {
    const pour = swell(1 - work / WORK_SECONDS);
    if (grip === "weapon" && isCrafted(tool)) held.aim(tool, weapons, yaw, wanted, pose);
    else if (grip === "crawl") {
      crawlArm(1, stroke, wanted.left);
      crawlArm(-1, stroke + Math.PI, wanted.right);
    } else if (grip === "dish") {
      const [, up, ahead] = dishAt();
      locate([DISH.hands, up + 0.03, ahead - 0.06], wanted.left);
      locate([-DISH.hands, up + 0.03, ahead - 0.06], wanted.right);
    } else if (grip === "chop") {
      around(KITCHEN.board, facing, CHOP.aside, CHOP.before, CHOP.height, wanted.left);
      around(KITCHEN.board, facing, -CHOP.aside * 0.6, CHOP.before + 0.06, CHOP.height + 0.06 + raised() * CHOP.lift, wanted.right);
    } else if (grip === "help" && helping) {
      const push = Math.sin(clock * Math.PI * 2 * HELP.perSecond) * HELP.push;
      around(helping, facing, HELP.apart, 0.1 - push, HELP.height + push, wanted.left);
      around(helping, facing, -HELP.apart, 0.1 - push, HELP.height + push, wanted.right);
    } else if (grip === "can") {
      const can = bigCan ? BIG_CAN : CAN;
      const [left, up, ahead] = blend(can.at, can.pouring, pour);
      locate([left, up + can.handle, ahead], wanted.right);
    } else if (grip === "bag") {
      locate([BAG.at[0] + 0.1, BAG.at[1] + 0.14, BAG.at[2] + 0.04], wanted.left);
      const done = 1 - work / WORK_SECONDS;
      locate(blend(SOW.bag, SOW.out, swell(done * 1.4 - 0.4)), wanted.right);
    }
  }

  return {
    /** Must run before the animation moves on. */
    release(): void {
      arms.left.release();
      arms.right.release();
    },

    /** One pour or one throw of seeds. */
    work(): void {
      work = WORK_SECONDS;
    },

    /** Puts the end of a big weapon into `target`. */
    muzzle: held.muzzle,
    /** Puts the end of the Pink Wobbler into `target`. */
    tip: toy.tip,

    /** Where the dish is, or would be. */
    at: (): Vector3 => locate(dishAt(), point),

    /** Runs after the animation, so it has the last word on the arms. `source` is where a new dish comes from, and `pose` how far a weapon is through its shot and reload. */
    update(state: HandsState, source: (cooked: boolean) => Vector3, seconds: number, pose: Pose = READY): void {
      const next = gripFor(state);
      if (next !== grip && started) {
        from.left.copy(was.left);
        from.right.copy(was.right);
        regrip = 0;
      }
      grip = next;
      ({ shape } = state);
      regrip = Math.min(1, regrip + seconds / REGRIP_SECONDS);
      clock += seconds;
      work = Math.max(0, work - seconds);
      yaw = root.rotation.y;
      root.updateMatrixWorld(true);
      chest.getWorldPosition(middle);

      const ease = 1 - Math.exp(-ARM_RATE * seconds);
      lift += (Math.min(1, Math.max(0, -Math.cos(yaw) * 1.4 - 0.1)) - lift) * ease;
      const uses = { left: grip !== "none" && grip !== "can" && grip !== "toy", right: grip !== "none" && (grip !== "bag" || work > 0) };
      weight.left += (Number(uses.left) - weight.left) * ease;
      weight.right += (Number(uses.right) - weight.right) * ease;
      flat += (Number(grip === "crawl") - flat) * ease;
      aimArms(grip, state, pose);
      if (grip === "toy") toy.aim(yaw, wanted.right, seconds, state.swing);
      toyLevel = state.weapons.wobbler ?? 1;
      const share = regrip * regrip * (3 - 2 * regrip);
      for (const side of ["left", "right"] as const) {
        if (share < 1) wanted[side].lerp(there.copy(from[side]).add(middle), 1 - share);
        arms[side].reach(wanted[side], yaw, weight[side], flat);
        arms[side].wrist(was[side]).sub(middle);
      }

      const { carrying } = state;
      const holder = state.tool === "shooter" || isCrafted(state.tool) ? state.tool : null;
      const blueprint = holder && state.fits?.[holder];
      fit = blueprint ? FIT_ITEMS[blueprint] : null;
      shooting = grip === "weapon" && state.tool === "shooter";
      const item = itemFor(grip, state);
      if (item !== shown && carrying) {
        // Food is taken from somewhere, unless it was already in hand on joining.
        hop = started ? hopFrom(source(carrying.cooked)) : LANDED;
        shown = item;
        size = 1;
      } else if (item !== shown) {
        // A dish handed over is drawn by whoever took it. Tools shrink away before the next one grows.
        size = isFood(shown) ? 0 : size * Math.exp(-SWAP_RATE * seconds);
        if (size < 0.06) {
          shown = item;
          size = 0;
        }
      } else size += (1 - size) * (1 - Math.exp(-SWAP_RATE * seconds));
      hop = advance(hop, seconds);
      started = true;
    },

    draw(items: Items): void {
      // The Seed Shooter is part of the body, so its fitting goes on at the hand.
      if (shooting && fit) {
        turn.setFromEuler(euler.set(0, yaw, 0, "YXZ"));
        items.draw(fit, matrix.compose(arms.right.wrist(spot), turn, point.setScalar(SHOOTER_FIT)));
      }
      if (!shown || size < 0.02) return;
      if (shown === "WateringCan" || shown === "BigWateringCan") {
        const { at, pouring, tilt, handle, scale } = canOf(shown);
        const pour = swell(1 - work / WORK_SECONDS);
        const [left, up, ahead] = blend(at, pouring, pour);
        // Tips around the handle, where the hand is.
        turn.setFromEuler(euler.set(tilt * pour, yaw, 0, "YXZ"));
        locate([left, up + handle, ahead], spot).add(point.set(0, -handle * scale * size, 0).applyQuaternion(turn));
        items.draw(shown, matrix.compose(spot, turn, point.setScalar(scale * size)));
      } else if (shown === "SeedBag") {
        turn.setFromEuler(euler.set(0, yaw, 0, "YXZ"));
        items.draw(shown, matrix.compose(locate(BAG.at, spot), turn, point.setScalar(BAG.scale * size)));
      } else if (shown === "Knife") {
        // Down flat on the food, and up with the tip first.
        turn.setFromEuler(euler.set(0.12 - raised() * CHOP.tip, yaw, 0, "YXZ"));
        items.draw(shown, matrix.compose(arms.right.wrist(spot), turn, point.setScalar(CHOP.scale * size)));
      } else if (shown === TOY) toy.draw(items, arms.right.wrist(spot), toyLevel, size);
      else if (isHeldItem(shown)) held.draw(items, shown, size, fit);
      else if (isFood(shown)) items.draw(shown, hopMatrix(hop, locate(dishAt(), spot), yaw, DISH.scale));
      else {
        const { scale } = Object.values(CARRIED).find(({ item }) => item === shown) ?? CARRIED.wall;
        items.draw(shown, hopMatrix(LANDED, locate(dishAt(), spot), yaw, scale * size));
      }
    },

    /** Forgets everything, for a farmer who was away. */
    reset(): void {
      started = false;
      shown = null;
      size = 0;
      work = 0;
      weight.left = 0;
      weight.right = 0;
      regrip = 1;
      flat = 0;
      grip = "none";
      toy.reset();
    },
  };
}
