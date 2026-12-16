import { Euler, Matrix4, type Object3D, Quaternion, Vector3 } from "three";
import type { Carried, Pot, Tool } from "../../../shared/state";
import { createArm } from "./arms";
import { advance, type Hop, hopFrom, hopMatrix, LANDED } from "./hop";
import { DISH_ITEMS, type ItemKind, type Items } from "./items";

/** Everything here is measured from the chest, in meters: to the farmer's left, up, and ahead. */
type Offset = readonly [left: number, up: number, ahead: number];

/** Held out and high, so the food still shows over the hat when the farmer walks away from the camera. */
const DISH = { at: [0, 0.1, 0.56], scale: 0.78, hands: 0.24 } as const;
const CAN = { at: [-0.3, -0.5, 0.2], pouring: [-0.16, -0.2, 0.46], tilt: 0.85, handle: 0.5, scale: 0.95 } as const;
const BAG = { at: [0.17, -0.42, 0.33], scale: 0.85 } as const;
/** The free hand while sowing: into the bag, then out over the soil. */
const SOW = { bag: [0.08, 0.02, 0.36], out: [-0.34, -0.12, 0.5] } as const;
const CHOP = { hands: [0.15, -0.12, 0.44], lift: 0.22, perSecond: 3.2 } as const;
const ARM_RATE = 13;
const SWAP_RATE = 16;
/** Seconds one pour or one throw of seeds takes. */
const WORK_SECONDS = 0.55;

export interface HandsState {
  readonly tool: Tool;
  readonly downed: boolean;
  readonly carrying: Carried | null;
  readonly chopping: Pot | null;
}

type Grip = "dish" | "can" | "bag" | "chop" | "none";

function gripFor({ tool, downed, carrying, chopping }: HandsState): Grip {
  if (downed) return "none";
  if (carrying) return "dish";
  if (chopping) return "chop";
  return tool === "can" ? "can" : tool === "seeds" ? "bag" : "none";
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
  const turn = new Quaternion();
  const euler = new Euler();
  const matrix = new Matrix4();
  const wanted = { left: new Vector3(), right: new Vector3() };
  const weight = { left: 0, right: 0 };
  let yaw = 0;
  let shown: ItemKind | null = null;
  let size = 0;
  let hop: Hop = LANDED;
  let started = false;
  /** Seconds left of the current pour or throw. */
  let work = 0;
  let clock = 0;

  const locate = ([left, up, ahead]: Offset, into: Vector3): Vector3 =>
    into.set(middle.x + left * Math.cos(yaw) + ahead * Math.sin(yaw), middle.y + up, middle.z - left * Math.sin(yaw) + ahead * Math.cos(yaw));

  function aimArms(grip: Grip): void {
    const pour = swell(1 - work / WORK_SECONDS);
    if (grip === "dish") {
      locate([DISH.hands, DISH.at[1] + 0.03, DISH.at[2] - 0.06], wanted.left);
      locate([-DISH.hands, DISH.at[1] + 0.03, DISH.at[2] - 0.06], wanted.right);
    } else if (grip === "chop") {
      const knife = Math.abs(Math.sin(clock * Math.PI * CHOP.perSecond)) * CHOP.lift;
      locate(CHOP.hands, wanted.left);
      locate([-CHOP.hands[0] * 0.4, CHOP.hands[1] + knife, CHOP.hands[2] + 0.04], wanted.right);
    } else if (grip === "can") {
      const [left, up, ahead] = blend(CAN.at, CAN.pouring, pour);
      locate([left, up + CAN.handle, ahead], wanted.right);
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

    /** Where the dish is, or would be. */
    at: (): Vector3 => locate(DISH.at, point),

    /** Runs after the animation, so it has the last word on the arms. `source` is where a new dish comes from. */
    update(state: HandsState, source: (cooked: boolean) => Vector3, seconds: number): void {
      const grip = gripFor(state);
      clock += seconds;
      work = Math.max(0, work - seconds);
      yaw = root.rotation.y;
      root.updateMatrixWorld(true);
      chest.getWorldPosition(middle);

      const ease = 1 - Math.exp(-ARM_RATE * seconds);
      const uses = { left: grip === "dish" || grip === "chop" || grip === "bag", right: grip !== "none" && (grip !== "bag" || work > 0) };
      weight.left += (Number(uses.left) - weight.left) * ease;
      weight.right += (Number(uses.right) - weight.right) * ease;
      aimArms(grip);
      arms.left.reach(wanted.left, yaw, weight.left);
      arms.right.reach(wanted.right, yaw, weight.right);

      const { carrying } = state;
      const item = carrying ? DISH_ITEMS[carrying.dish][carrying.cooked ? "cooked" : "chopped"] : grip === "can" ? "WateringCan" : grip === "bag" ? "SeedBag" : null;
      if (item !== shown && carrying) {
        // Food is taken from somewhere, unless it was already in hand on joining.
        hop = started ? hopFrom(source(carrying.cooked)) : LANDED;
        shown = item;
        size = 1;
      } else if (item !== shown) {
        // A dish handed over is drawn by whoever took it. Tools shrink away before the next one grows.
        size = shown?.startsWith("Dish") || shown?.startsWith("Chopped") ? 0 : size * Math.exp(-SWAP_RATE * seconds);
        if (size < 0.06) {
          shown = item;
          size = 0;
        }
      } else size += (1 - size) * (1 - Math.exp(-SWAP_RATE * seconds));
      hop = advance(hop, seconds);
      started = true;
    },

    draw(items: Items): void {
      if (!shown || size < 0.02) return;
      if (shown === "WateringCan") {
        const pour = swell(1 - work / WORK_SECONDS);
        const [left, up, ahead] = blend(CAN.at, CAN.pouring, pour);
        // Tips around the handle, where the hand is.
        turn.setFromEuler(euler.set(CAN.tilt * pour, yaw, 0, "YXZ"));
        locate([left, up + CAN.handle, ahead], spot).add(point.set(0, -CAN.handle * CAN.scale * size, 0).applyQuaternion(turn));
        items.draw(shown, matrix.compose(spot, turn, point.setScalar(CAN.scale * size)));
      } else if (shown === "SeedBag") {
        turn.setFromEuler(euler.set(0, yaw, 0, "YXZ"));
        items.draw(shown, matrix.compose(locate(BAG.at, spot), turn, point.setScalar(BAG.scale * size)));
      } else items.draw(shown, hopMatrix(hop, locate(DISH.at, spot), yaw, DISH.scale));
    },

    /** Forgets everything, for a farmer who was away. */
    reset(): void {
      started = false;
      shown = null;
      size = 0;
      work = 0;
      weight.left = 0;
      weight.right = 0;
    },
  };
}
