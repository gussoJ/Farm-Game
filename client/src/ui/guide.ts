import { DISH_IDS, isOrderMet } from "../../../shared/economy";
import { isReady, tileCenter } from "../../../shared/field";
import { hasCropsFor, stoveStage } from "../../../shared/kitchen";
import type { View } from "../../../shared/snapshot";
import { distance, nearest, type Player, type Point, type Tile, type Tool } from "../../../shared/state";
import { CAN_USES, KITCHEN, PLAYER_SLOTS, START_PLANTED, TILE_REACH, WELL } from "../../../shared/tuning";
import { DISH_NAMES } from "../names";
import { underWay } from "../recipe";
import type { Pixel } from "../scene/stage";
import { onChange, play } from "./draw";
import { element, setText } from "./elements";
import { edgePointer } from "./partnerArrow";

/** Planting is understood after one canful of new plants. */
const ENOUGH_PLANTED = START_PLANTED + CAN_USES;
/** How far over a place in view the arrow floats, in pixels. */
const ABOVE_GOAL = 72;

export interface Hint {
  readonly title: string;
  /** Keys stand in square brackets. */
  readonly detail: string;
  /** Where to go, while it is out of reach. */
  readonly goal: Point | null;
}

/** An arrow to something a player can already touch would only be in the way. */
function hint(self: Player, title: string, detail: string, goal?: Point): Hint {
  return { title, detail, goal: goal && distance(self, goal) > TILE_REACH ? goal : null };
}

function nearestTile({ tiles }: View, self: Player, fits: (tile: Tile) => boolean): Point | undefined {
  return nearest(self, tiles.flatMap((tile, index) => (fits(tile) ? [tileCenter(index)] : [])));
}

function waterHint(self: Player, title: string, detail: string, plant: Point): Hint {
  return self.water === 0 ? hint(self, "Fill your can", "Press [E] at the well.", WELL) : hint(self, title, detail, plant);
}

function kitchenHint(view: View, self: Player): Hint | null {
  if (self.carrying?.cooked) return hint(self, "Put it in the crate", "Press [E] there. The van pays when it comes.", KITCHEN.crate);
  if (self.carrying) {
    const free = KITCHEN.stoves.find((_, index) => !view.stoves[index]);
    return hint(self, "Put it on a stove", "Press [E] at a free one.", free);
  }
  const done = view.stoves.findIndex((pot) => pot && stoveStage(pot.seconds) !== "cooking");
  const pot = view.stoves[done];
  return pot ? hint(self, `Take the ${DISH_NAMES[pot.dish]} off`, "Press [E] at the stove before it burns.", KITCHEN.stoves[done]) : null;
}

function firstDay(view: View, self: Player): Hint | null {
  const isDry = (tile: Tile) => tile.crop !== null && !tile.watered && !isReady(tile);
  const growing = nearestTile(view, self, (tile) => isDry(tile) && tile.grown > 0);
  if (growing) return waterHint(self, "Water the carrots", "Press [2], then click each plant.", growing);
  const soil = nearestTile(view, self, (tile) => tile.crop === null);
  const planted = view.tiles.filter((tile) => tile.crop).length;
  if (soil && view.seeds.carrot > 0 && planted < ENOUGH_PLANTED) {
    return hint(self, "Plant more carrots", "Press [1], then click bare soil.", soil);
  }
  const missing = DISH_IDS.some((dish) => underWay(view, dish) < view.order[dish] && hasCropsFor(view.crops, dish));
  if (missing && !isOrderMet(view)) return hint(self, "Cook the first order", "Hold [E] at the cutting board.", KITCHEN.board);
  const dry = nearestTile(view, self, isDry);
  return dry ? waterHint(self, "Water the new plants", "Dry plants do not grow overnight.", dry) : null;
}

function secondDay(view: View, self: Player): Hint | null {
  const ripe = nearestTile(view, self, isReady);
  if (ripe && view.report.harvested === 0) return hint(self, "The carrots are ripe", "Stand close and press [E].", ripe);
  const dry = nearestTile(view, self, (tile) => tile.crop !== null && !isReady(tile));
  if (!dry || view.tiles.some((tile) => tile.watered)) return null;
  return waterHint(self, "Water every day", "Dry plants do not grow overnight.", dry);
}

/** The next thing a new pair has not done yet. Read from the farm itself, so it is right after a reload too. */
export function hintFor(view: View, self: Player, tool: Tool, hasFought: boolean): Hint | null {
  if (view.day > 2 || self.hp === 0 || view.players.length < PLAYER_SLOTS.length) return null;
  switch (view.phase) {
    case "morning":
      return null;
    case "day":
      return kitchenHint(view, self) ?? (view.day === 1 ? firstDay(view, self) : secondDay(view, self));
    case "dusk":
      return view.day > 1 || tool === "shooter" ? null : hint(self, "Night is coming", "Press [3] for the Seed Shooter.");
    case "night":
      if (view.day > 1 || hasFought) return null;
      return hint(self, "Guard the plants", tool === "shooter" ? "Aim at a slug and hold the mouse button." : "Press [3] for the Seed Shooter.");
  }
}

/** Turns "Press [E] here" into text with a key cap in it. */
function withKeys(text: string): (string | Node)[] {
  return text.split(/\[(.)\]/).map((piece, index) => {
    if (index % 2 === 0) return piece;
    const key = document.createElement("kbd");
    key.textContent = piece;
    return key;
  });
}

/** A short note on the side, and a gold arrow toward the place it talks about. */
export function createGuide() {
  const sign = element("#guide", HTMLElement);
  const title = element("#guide-title", HTMLElement);
  const detail = element("#guide-detail", HTMLElement);
  const arrow = element("#goal", HTMLElement);
  const shape = element("#goal svg", SVGElement);
  let hasFought = false;

  const draw = onChange<string | null>((text) => {
    sign.hidden = text === null;
    const [first = "", second = ""] = text?.split("\n") ?? [];
    setText(title, first);
    detail.replaceChildren(...withKeys(second));
    play(sign, [{ opacity: 0, transform: "translateX(-16px)" }, { opacity: 1, transform: "none" }], 280);
  });

  return {
    fought: (): void => {
      hasFought = true;
    },
    update(view: View, self: Player, tool: Tool, screenAt: (spot: Point) => Pixel): void {
      const next = hintFor(view, self, tool, hasFought);
      draw(next && `${next.title}\n${next.detail}`);
      arrow.hidden = !next?.goal;
      if (!next?.goal) return;
      const at = screenAt(next.goal);
      const edge = edgePointer(at, window.innerWidth, window.innerHeight);
      const { x, y, turn } = edge ?? { x: at.x, y: at.y - ABOVE_GOAL, turn: 90 };
      arrow.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%)`;
      shape.style.transform = `rotate(${turn.toFixed(0)}deg)`;
    },
  };
}
