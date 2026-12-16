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
import { element } from "./elements";
import { type Covered, pointTo } from "./partnerArrow";

/** Planting is understood after one canful of new plants. */
const ENOUGH_PLANTED = START_PLANTED + CAN_USES;
/** How far over a place in view the arrow floats, in pixels. */
const ABOVE_GOAL = 72;
/** Less room than this over a place, and the arrow goes below it and points up. In pixels. */
const ROOM_ABOVE = 40;
/** Having gone this far, in meters, a player knows how to walk. */
const WALKED = 1;

/** What a player has shown they can do. */
export interface Learned {
  readonly walked: boolean;
  readonly fought: boolean;
}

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

/** Two people, two jobs: the first player heads for the kitchen, the second one for the field. Both end up knowing both. */
function firstDay(view: View, self: Player): Hint | null {
  const isDry = (tile: Tile) => tile.crop !== null && !tile.watered && !isReady(tile);
  const growing = nearestTile(view, self, (tile) => isDry(tile) && tile.grown > 0);
  const soil = nearestTile(view, self, (tile) => tile.crop === null);
  const planted = view.tiles.filter((tile) => tile.crop).length;
  const missing = DISH_IDS.some((dish) => underWay(view, dish) < view.order[dish] && hasCropsFor(view.crops, dish));

  const waterRow = growing ? waterHint(self, "Water the carrots", "Press [2], then click each plant.", growing) : null;
  const canPlant = soil !== undefined && view.seeds.carrot > 0 && planted < ENOUGH_PLANTED;
  const plant = canPlant ? hint(self, "Plant more carrots", "Press [1], then click bare soil.", soil) : null;
  const cook = missing && !isOrderMet(view) ? hint(self, "Cook the first order", "Hold [E] at the cutting board.", KITCHEN.board) : null;
  const dry = nearestTile(view, self, isDry);
  const waterNew = dry ? waterHint(self, "Water the new plants", "Dry plants do not grow overnight.", dry) : null;
  return self.slot === 0 ? (cook ?? waterRow ?? plant ?? waterNew) : (waterRow ?? plant ?? waterNew ?? cook);
}

function secondDay(view: View, self: Player): Hint | null {
  const ripe = nearestTile(view, self, isReady);
  if (ripe && view.report.harvested === 0) return hint(self, "The carrots are ripe", "Stand close and press [E].", ripe);
  const dry = nearestTile(view, self, (tile) => tile.crop !== null && !isReady(tile));
  if (!dry || view.tiles.some((tile) => tile.watered)) return null;
  return waterHint(self, "Water every day", "Dry plants do not grow overnight.", dry);
}

/** The next thing a new pair has not done yet. Read from the farm itself, so it is right after a reload too. */
export function hintFor(view: View, self: Player, tool: Tool, { walked, fought }: Learned): Hint | null {
  if (view.phase !== "morning" && view.players.length < PLAYER_SLOTS.length) {
    return hint(self, "Time is stopped", "The farm waits until your partner is here.");
  }
  if (view.day > 2 || self.hp === 0 || view.players.length < PLAYER_SLOTS.length) return null;
  // Said while it happens, because any other advice would tempt them to let go.
  if (self.chopping) return hint(self, "Keep holding [E]", "Let go and the chopping stops.");
  switch (view.phase) {
    case "morning":
      return null;
    case "day":
      if (view.day === 1 && !walked) return hint(self, "Walk around", "Use [W] [A] [S] [D]. Aim with the mouse.");
      return kitchenHint(view, self) ?? (view.day === 1 ? firstDay(view, self) : secondDay(view, self));
    case "dusk":
      return view.day > 1 || tool === "shooter" ? null : hint(self, "Night is coming", "Press [3] for the Seed Shooter.");
    case "night":
      if (view.day > 1 || fought) return null;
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
  let learned: Learned = { walked: false, fought: false };
  let start: Point | null = null;

  const draw = onChange<string | null>((text) => {
    sign.hidden = text === null;
    const [first = "", second = ""] = text?.split("\n") ?? [];
    title.replaceChildren(...withKeys(first));
    detail.replaceChildren(...withKeys(second));
    play(sign, [{ opacity: 0, transform: "translateX(-16px)" }, { opacity: 1, transform: "none" }], 280);
  });

  return {
    fought: (): void => {
      learned = { ...learned, fought: true };
    },
    update(view: View, self: Player, tool: Tool, screenAt: (spot: Point) => Pixel, signs: readonly Covered[]): void {
      start ??= { x: self.x, z: self.z };
      if (!learned.walked && distance(start, self) > WALKED) learned = { ...learned, walked: true };
      const next = hintFor(view, self, tool, learned);
      draw(next && `${next.title}\n${next.detail}`);
      arrow.hidden = !next?.goal;
      if (!next?.goal) return;
      const at = screenAt(next.goal);
      const isRoomAbove = at.y - ABOVE_GOAL > ROOM_ABOVE;
      const close = isRoomAbove ? { x: at.x, y: at.y - ABOVE_GOAL, turn: 90 } : { x: at.x, y: at.y + ABOVE_GOAL, turn: -90 };
      const { x, y, turn } = pointTo(at, window.innerWidth, window.innerHeight, signs) ?? close;
      arrow.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%)`;
      shape.style.transform = `rotate(${turn.toFixed(0)}deg)`;
    },
  };
}
