import { squareCenter, tileAt } from "../../../shared/field";
import type { View } from "../../../shared/snapshot";
import { type Buildable, fullHp, type Player, type Recipe, type Slot, type Tool } from "../../../shared/state";
import { canBuildNow, canMove, canPickUp, canPlace, inStock, itemOf } from "../../../shared/structures";
import { PLAYER_SLOTS } from "../../../shared/tuning";
import { ammoFor, isWeapon } from "../../../shared/weapons";
import type { BuildSpot } from "../controls";
import { BUILD_NAMES, countCrops } from "../names";
import { worldOf } from "../net/farmClient";
import { takenFromOrder } from "../recipe";
import { reachOf } from "../scene/buildPreview";
import { isBuildable } from "../toolbelt";
import { onChange } from "./draw";
import { element, setText } from "./elements";
import { ammoName } from "./hotbar";

export interface Note {
  /** A click does what the text says, a hint explains why it does nothing, and a warning is about what E would do. */
  readonly kind: "click" | "hint" | "warning";
  readonly text: string;
  /** How many of the thing in hand can still be placed. Null if that is not the point. */
  readonly left: number | null;
}

/** Why nothing can be built or picked up here. Asks the real rule what would work from closer by. */
function whyNot(view: View, self: Player, item: Buildable, { square }: BuildSpot): string {
  const world = worldOf(view);
  const closer = { ...self, ...squareCenter(square) };
  const standing = view.structures.find((each) => each.square === square);
  const isOnSoil = tileAt(squareCenter(square)) !== null;
  if (standing && canPickUp(world, closer, square)) return "Too far away. Walk closer";
  if (!canBuildNow(view, standing?.kind ?? item)) return "Only walls can be moved at night";
  if (inStock(view, item) === 0) return "None left to place. Click one to move it";
  if (canPlace(world, closer, item, square)) return "Too far away. Walk closer";
  if (item === "sprinkler") return "Sprinklers go on the field";
  if (isOnSoil) return "Keep the field free for crops";
  const without = (slot?: Slot) => canPlace({ ...world, players: slot === undefined ? [] : world.players.filter((each) => each.slot !== slot) }, closer, item, square);
  if (without(self.slot)) return "You are standing there";
  const partner = view.players.find(({ slot }) => slot !== self.slot);
  return without() ? `${partner?.name ?? "Someone"} is standing there` : "There is no room here";
}

/** What the ring round a turret in hand means: "Reaches 3 to 10 m". Empty for what has none. */
function reachWords(item: Buildable): string {
  const reach = reachOf(item);
  return reach ? `. Reaches ${reach.hole > 0 ? `${reach.hole} to ` : ""}${reach.outer} m` : "";
}

function placeWords(view: View, item: Buildable): string {
  const isDamaged = worldOf(view).farm.chipped.some((each) => each.item === item);
  return `Place the ${isDamaged ? "damaged " : ""}${BUILD_NAMES[item]}${item === "sprinkler" ? ". It starts tomorrow" : reachWords(item)}`;
}

function buildNote(view: View, self: Player, item: Buildable, spot: BuildSpot | null): Note {
  const left = inStock(view, item);
  if (view.players.length < PLAYER_SLOTS.length) return { kind: "hint", text: "Building waits for your partner", left };
  if (!spot) return { kind: "hint", text: "Point at a square close to you", left };
  const standing = view.structures.find((each) => each.square === spot.square);
  if (spot.click === "place") return { kind: "click", text: placeWords(view, item), left };
  if (spot.click === "nothing" || !standing) return { kind: "hint", text: whyNot(view, self, item, spot), left };
  const isDamaged = standing.kind === "wall" && standing.hp < fullHp(standing);
  if (!isDamaged) return { kind: "click", text: `Pick up the ${BUILD_NAMES[itemOf(standing)]}`, left };
  return { kind: "click", text: canMove(view, standing) ? "Pick up the damaged wall. It stays damaged" : "Tear down the damaged wall. Nothing is left of it", left };
}

/** Crafting may take what the order needs, but not without saying so first. */
function orderWarning(view: View, recipe: Recipe): Note | null {
  const [short] = takenFromOrder(view, recipe);
  if (!short) return null;
  const { crop, needed, left } = short;
  const rest = left === 0 ? "none" : `only ${left}`;
  return { kind: "warning", text: `The order needs ${countCrops(crop, needed)}. This leaves ${rest}`, left: null };
}

/**
 * What is worth knowing before the next click or key: what crafting would cost the order,
 * what the mouse does while building, and a weapon with nothing to shoot. `craft` is what the workbench offers.
 */
export function noteFor(view: View, self: Player, tool: Tool, spot: BuildSpot | null, craft: Recipe | null): Note | null {
  if (view.phase === "morning" || self.hp === 0 || self.carrying || self.chopping) return null;
  const warning = craft && orderWarning(view, craft);
  if (warning) return warning;
  if (spot?.item === "thornbush") {
    const isFree = spot.click === "place";
    return { kind: isFree ? "click" : "hint", text: isFree ? "Plant a thornbush here" : "A thornbush needs a free square close by", left: view.seeds.thornbush };
  }
  if (isBuildable(tool)) return buildNote(view, self, tool, spot);
  if (!isWeapon(tool) || ammoFor(tool, view.byproducts) > 0) return null;
  return { kind: "hint", text: `Out of ${ammoName(tool)}. Press 3 for another weapon`, left: null };
}

/** How long a hint may say the same thing, in seconds. */
const HINT_SECONDS = 4;

/** A hint explains why a click does nothing. Once it has said the same for a while nobody is trying, so it goes until it has news. */
export function createHintFade() {
  let said = "";
  let since = 0;
  return (note: Note | null, seconds: number): Note | null => {
    const words = note ? `${note.kind} ${note.text}` : "";
    if (words !== said) [said, since] = [words, seconds];
    return note?.kind === "hint" && seconds - since > HINT_SECONDS ? null : note;
  };
}

/** Sits where the E prompt is, or right above it when both have something to say. */
export function createNote() {
  const sign = element("#note", HTMLElement);
  const how = element("#note-how", HTMLElement);
  const text = element("#note-text", HTMLElement);
  const left = element("#note-left", HTMLElement);
  const drawKind = onChange<Note["kind"]>((kind) => {
    sign.dataset["kind"] = kind;
    setText(how, kind === "click" ? "Click: " : "");
  });
  const fade = createHintFade();
  return (said: Note | null, isPrompting: boolean): void => {
    const note = fade(said, performance.now() / 1000);
    sign.classList.toggle("shown", note !== null);
    sign.classList.toggle("raised", isPrompting);
    // The last words stay while the sign fades away.
    if (!note) return;
    drawKind(note.kind);
    setText(text, note.text);
    setText(left, note.left === null ? "" : `${note.left} left`);
  };
}
