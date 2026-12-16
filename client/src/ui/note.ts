import { squareCenter, tileAt } from "../../../shared/field";
import type { View } from "../../../shared/snapshot";
import type { Player, Tool } from "../../../shared/state";
import { canPickUp, canPlace, inStock } from "../../../shared/structures";
import { PLAYER_SLOTS, WALL } from "../../../shared/tuning";
import { ammoFor, isWeapon } from "../../../shared/weapons";
import type { BuildSpot } from "../controls";
import { BUILD_NAMES } from "../names";
import { worldOf } from "../net/farmClient";
import { isBuildable } from "../toolbelt";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { ammoName } from "./hotbar";

export interface Note {
  /** A click does what the text says. Otherwise the text explains why it does nothing. */
  readonly click: boolean;
  readonly text: string;
  /** How many of the thing in hand can still be placed. Null if that is not the point. */
  readonly left: number | null;
}

/** Why nothing can be built or picked up here. Asks the real rule what would work from closer by. */
function whyNot(view: View, self: Player, { item, square }: BuildSpot): string {
  const world = worldOf(view);
  const closer = { ...self, ...squareCenter(square) };
  const standing = view.structures.find((each) => each.square === square);
  const isOnSoil = tileAt(squareCenter(square)) !== null;
  if (view.players.length < PLAYER_SLOTS.length) return "Building waits for your partner";
  if (standing && canPickUp(world, closer, square)) return "Too far away. Walk closer";
  if (view.phase === "night" && (standing?.kind ?? item) !== "wall") return "Only walls can be moved at night";
  if (inStock(view, item) === 0) return "None left to place. Click one to move it";
  if (canPlace(world, closer, item, square)) return "Too far away. Walk closer";
  if (item === "sprinkler") return "Sprinklers go on the field";
  if (isOnSoil) return "Keep the field free for crops";
  return canPlace({ ...world, players: [] }, closer, item, square) ? "Someone is standing there" : "There is no room here";
}

function buildNote(view: View, self: Player, item: Tool & BuildSpot["item"], spot: BuildSpot | null): Note {
  const left = inStock(view, item);
  if (!spot) return { click: false, text: "Point at a square close to you", left };
  const standing = view.structures.find((each) => each.square === spot.square);
  if (spot.click === "place") return { click: true, text: `Place the ${BUILD_NAMES[item]}`, left };
  if (spot.click === "nothing" || !standing || view.players.length < PLAYER_SLOTS.length) return { click: false, text: whyNot(view, self, spot), left };
  const isDamaged = standing.kind === "wall" && standing.hp < WALL.hp;
  return { click: true, text: isDamaged ? "Tear down the damaged wall. Nothing is left of it" : `Pick up the ${BUILD_NAMES[standing.kind]}`, left };
}

/** What the mouse does with the thing in hand, when that is not obvious: building, and a weapon with nothing to shoot. */
export function noteFor(view: View, self: Player, tool: Tool, spot: BuildSpot | null): Note | null {
  if (view.phase === "morning" || self.hp === 0 || self.carrying || self.chopping) return null;
  if (isBuildable(tool)) return buildNote(view, self, tool, spot);
  if (!isWeapon(tool) || ammoFor(tool, view.byproducts) > 0) return null;
  const others = tool === "shooter" ? "Every harvest leaves some" : "Press 3 for another weapon";
  return { click: false, text: `Out of ${ammoName(tool)}. ${others}`, left: null };
}

/** Sits where the E prompt is, or right above it when both have something to say. */
export function createNote() {
  const sign = element("#note", HTMLElement);
  const how = element("#note-how", HTMLElement);
  const text = element("#note-text", HTMLElement);
  const left = element("#note-left", HTMLElement);
  const drawKind = onChange<boolean>((click) => {
    sign.dataset["kind"] = click ? "click" : "hint";
    setText(how, click ? "Click: " : "");
  });
  return (note: Note | null, isPrompting: boolean): void => {
    sign.classList.toggle("shown", note !== null);
    sign.classList.toggle("raised", isPrompting);
    // The last words stay while the sign fades away.
    if (!note) return;
    drawKind(note.click);
    setText(text, note.text);
    setText(left, note.left === null ? "" : `${note.left} left`);
  };
}
