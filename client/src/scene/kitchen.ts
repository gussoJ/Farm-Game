import { Group, Vector3 } from "three";
import type { DishCounts, Point, Pot } from "../../../shared/state";
import { CHOP_SECONDS, KITCHEN } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { createCrate } from "./crate";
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

export interface KitchenState {
  readonly stoves: readonly (Pot | null)[];
  readonly crate: DishCounts;
  readonly chopping: Pot | null;
  readonly vanIsThere: boolean;
  /** How bright lanterns are, from 0 to 1. */
  readonly lamps: number;
  /** The hands closest to a place, if anyone is near. */
  readonly handsNear: (place: Point) => Vector3 | null;
}

export function createKitchen(models: Models) {
  const group = new Group();
  const set = createKitchenSet(models);
  const items = createItems(models);
  const flames = createFlames();
  const stoves = KITCHEN.stoves.map(createStove);
  const chopRing = createRing();
  const crate = createCrate();
  const board = new Vector3(KITCHEN.board.x, BOARD_TOP, KITCHEN.board.z);
  group.add(set.mesh, items.group, flames.mesh, chopRing.mesh, ...stoves.map(({ ring }) => ring));
  let onBoard: Pot | null = null;
  let boardSize = 0;

  return {
    group,
    items,
    set,
    reset(): void {
      crate.reset();
      for (const stove of stoves) stove.reset();
    },
    burn: (stove: number) => stoves[stove]?.burn(),
    /** Must run first each frame. Everyone who draws a small item does so after this. */
    begin(seconds: number): void {
      items.clear();
      flames.clear(seconds);
    },
    update({ stoves: pots, crate: dishes, chopping, vanIsThere, lamps, handsNear }: KitchenState, seconds: number): void {
      for (const { x, z } of TORCHES) flames.draw(x, TORCH_FIRE.y, z, TORCH_FIRE.height * (DAY_FIRE + (1 - DAY_FIRE) * lamps), TORCH_FIRE.width);
      stoves.forEach((stove, index) => {
        const spot = KITCHEN.stoves[index];
        stove.update(pots[index] ?? null, () => (spot ? handsNear(spot) : null), items, flames, index, seconds);
      });
      crate.update(dishes, vanIsThere, () => handsNear(KITCHEN.crate), items, seconds);

      if (chopping) onBoard = chopping;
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
