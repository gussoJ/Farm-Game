import { Euler, Group, Matrix4, Quaternion, Vector3 } from "three";
import { type BlueprintId, type DishCounts, distance, type Point, type Pot, STOVES } from "../../../shared/state";
import { BARN, CHOP_SECONDS, KITCHEN, WINDMILL } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { createCrate } from "./crate";
import { popScale } from "./effects/feel";
import { createFlames } from "./flames";
import { hopMatrix, LANDED } from "./hop";
import { createItems, DISH_ITEMS } from "./items";
import { createKitchenSet, TORCHES } from "./kitchenSet";
import { createRing } from "./ring";
import { createStove } from "./stove";

const BOARD_TOP = 0.93;
const CHOP_RING_HEIGHT = 1.95;
const TORCH_FIRE = { y: 1.5, height: 0.9, width: 1.25 } as const;
/** Torches burn low by day. */
const DAY_FIRE = 0.8;
/** Each cut makes the food jump a little. */
const CHOPS_PER_SECOND = 3.2;
/** The windmill's compost bin stands on the farm side of it, under its chute. */
const MILL_BIN = { x: WINDMILL.x, z: WINDMILL.z + 1.9 } as const;
/** Where the screen's prompts and rings hang over the barn's corner and the windmill's bin, in meters. */
export const ANCHORS = {
  barnStove: { ...BARN.stove, y: 2.2 },
  barnBoard: { ...BARN.board, y: CHOP_RING_HEIGHT },
  millBin: { ...MILL_BIN, y: 1.5 },
} as const;

export interface KitchenState {
  readonly stoves: readonly (Pot | null)[];
  readonly crate: DishCounts;
  readonly chopping: Pot | null;
  readonly vanIsThere: boolean;
  /** The farm has the Quick Stove. */
  readonly isQuick: boolean;
  /** How bright lanterns are, from 0 to 1. */
  readonly lamps: number;
  /** The hands closest to a place, if anyone is near. */
  readonly handsNear: (place: Point) => Vector3 | null;
  /** The north grounds are bought: the barn's corner and the windmill's bin stand. Missing means not. */
  readonly north?: boolean;
  /** The kitchen's blueprint. */
  readonly fit?: BlueprintId | null;
  /** Where whoever chops stands, so the food is drawn on the nearer board. */
  readonly chopper?: Point | null;
}

const placed = (x: number, y: number, z: number, turn = 0, scale = 1): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(scale, scale, scale));
/** The barn's corner and the windmill's bin never move, so they are placed once. */
const NORTH = [
  { item: "Counter", matrix: placed(BARN.board.x, 0, BARN.board.z) },
  { item: "CuttingBoard", matrix: placed(BARN.board.x, BOARD_TOP - 0.01, BARN.board.z) },
  { item: "Stove", matrix: placed(BARN.stove.x, 0, BARN.stove.z) },
  { item: "MillBin", matrix: placed(MILL_BIN.x, 0, MILL_BIN.z) },
  { item: "CompostBasket", matrix: placed(MILL_BIN.x, 0.05, MILL_BIN.z, 0, 1.8) },
] as const;

export function createKitchen(models: Models) {
  const group = new Group();
  const set = createKitchenSet(models);
  const items = createItems(models);
  const flames = createFlames();
  const stoves = STOVES.map(createStove);
  const chopRing = createRing();
  const crate = createCrate();
  const board = new Vector3(KITCHEN.board.x, BOARD_TOP, KITCHEN.board.z);
  const boards = [KITCHEN.board, BARN.board];
  group.add(set.mesh, set.upgrade, items.group, flames.mesh, chopRing.mesh, ...stoves.map(({ ring }) => ring));
  let onBoard: Pot | null = null;
  let boardSize = 0;
  /** Seconds since the stoves were upgraded, or null before that. What was there on joining is simply there. */
  let upgraded: number | null = null;
  let started = false;

  function showUpgrade(isQuick: boolean, seconds: number): void {
    set.upgrade.visible = isQuick;
    if (!isQuick) upgraded = null;
    else if (upgraded === null) upgraded = started ? 0 : 1;
    else if (upgraded > 1) return;
    started = true;
    if (upgraded === null) return;
    upgraded += seconds;
    set.fitUpgrade(popScale(upgraded));
  }

  return {
    group,
    items,
    set,
    reset(): void {
      crate.reset();
      started = false;
      upgraded = null;
      for (const stove of stoves) stove.reset();
    },
    burn: (stove: number) => stoves[stove]?.burn(),
    /** Must run first each frame. Everyone who draws a small item does so after this. */
    begin(seconds: number): void {
      items.clear();
      flames.clear(seconds);
    },
    update({ stoves: pots, crate: dishes, chopping, vanIsThere, isQuick, lamps, handsNear, north = false, fit = null, chopper = null }: KitchenState, seconds: number): void {
      if (north) for (const { item, matrix } of NORTH) items.draw(item, matrix);
      showUpgrade(isQuick, seconds);
      for (const { x, z } of TORCHES) flames.draw(x, TORCH_FIRE.y, z, TORCH_FIRE.height * (DAY_FIRE + (1 - DAY_FIRE) * lamps), TORCH_FIRE.width);
      stoves.forEach((stove, index) => {
        const spot = STOVES[index];
        stove.update(pots[index] ?? null, () => (spot ? handsNear(spot) : null), items, flames, index, seconds, fit);
      });
      crate.update(dishes, vanIsThere, () => handsNear(KITCHEN.crate), items, seconds);

      if (chopping) onBoard = chopping;
      const near = chopper ? boards.reduce((best, each) => (distance(each, chopper) < distance(best, chopper) ? each : best)) : KITCHEN.board;
      board.set(near.x, BOARD_TOP, near.z);
      // Gone at once when finished, because it is in someone's hands now. Given up halfway, it shrinks away.
      const finished = !chopping && onBoard !== null && onBoard.seconds > CHOP_SECONDS - 0.2;
      boardSize = finished ? 0 : boardSize + (Number(chopping !== null) - boardSize) * (1 - Math.exp(-12 * seconds));
      chopRing.update(chopping && { fill: chopping.seconds / CHOP_SECONDS, look: "busy" }, board.x, CHOP_RING_HEIGHT, board.z, seconds);
      if (!onBoard || boardSize < 0.02) return;
      const jump = Math.abs(Math.sin(onBoard.seconds * Math.PI * CHOPS_PER_SECOND));
      items.draw(DISH_ITEMS[onBoard.dish].chopped, hopMatrix(LANDED, board, 0, boardSize * (0.92 + 0.08 * jump)));
    },
    dispose(): void {
      set.dispose();
      items.dispose();
      flames.dispose();
      chopRing.dispose();
      for (const stove of stoves) stove.dispose();
    },
  };
}
