import { type Action, type Interaction, interactionFor } from "../../shared/actions";
import { isAtWorkbench } from "../../shared/crafting";
import { squareAt, tileAt, tileCenter } from "../../shared/field";
import { ripeInReach } from "../../shared/harvest";
import { bodyIn } from "../../shared/skills";
import type { View } from "../../shared/snapshot";
import {
  type BlueprintId,
  type Buildable,
  type CraftedWeapon,
  type DishId,
  distance,
  type Player,
  type Point,
  type Recipe,
  type Sowable,
  type Tool,
  type Weapon,
} from "../../shared/state";
import { canPickUp, canPlace, itemOf } from "../../shared/structures";
import { AIM_HZ, MUSHROOMS, PLAYER_SLOTS, TICK_HZ } from "../../shared/tuning";
import { ammoFor, gunOf, handOver, isWeapon, loadsInDodge } from "../../shared/weapons";
import { owedChoices, specialsOf } from "../../shared/workshop";
import { worldOf, wouldWork } from "./net/farmClient";
import { isOnButton, isTyping } from "./input";
import { createTrigger } from "./net/trigger";
import { isAtBoard, type Prompt, promptFor, TOO_FAR } from "./prompts";
import { aimAt, type PointedAt, standingAt } from "./pointing";
import { nextCrop, nextDish, nextRecipe, stockOf, suggestDish, suggestRecipe } from "./recipe";
import { isBuildable, nextTool, slotOf, TOOL_SLOTS, type ToolSlot } from "./toolbelt";

/** Smallest turn worth sending, in radians. */
const AIM_STEP = 0.04;
/** Smallest change in distance worth sending while the mortar is in hand, in meters. Nothing else cares how far. */
const FAR_STEP = 0.3;
/** How long to wait for the server before trying the same tile again, in milliseconds. */
const REPEAT_MS = 600;
/** A second click on the same square this soon is the rest of a double-click, in milliseconds. */
const DOUBLE_CLICK_MS = 450;
/** How long "too far away" stays up after a click, in milliseconds. */
const TOO_FAR_MS = 1500;
/** Between taking one weapon's special and being offered the next weapon's. */
const NEXT_CHOICE_MS = 900;

interface Options {
  readonly canvas: HTMLCanvasElement;
  readonly send: (action: Action) => void;
  /** Where a spot on the screen is at a height above the ground. */
  readonly groundAt: (clientX: number, clientY: number, height: number) => Point | null;
  /** Dodge-rolls, facing this way. */
  readonly roll: (facing: number) => void;
  /** Ends with the game. */
  readonly signal: AbortSignal;
}

/** Where something would be built, and what a click there does. */
export interface BuildSpot {
  /** A thornbush goes on open ground like something built. */
  readonly item: Buildable | "thornbush";
  readonly square: number;
  readonly click: "place" | "pickUp" | "nothing";
}

export interface Pointing {
  readonly aim: Point | null;
  readonly angle: number | null;
  readonly tool: Tool;
  /** The tile a click would affect. */
  readonly highlight: number | null;
  /** The tile under the pointer, whatever is in hand. */
  readonly hovered: number | null;
  /** Which seeds, or compost, a click puts down. */
  readonly crop: Sowable;
  /** The recipe on offer, while standing at the cutting board. */
  readonly recipe: DishId | null;
  readonly prompt: Prompt | null;
  /** What the interact key would do right now. */
  readonly target: Interaction | { readonly kind: "craft" } | null;
  /** What the workbench offers, while standing at it. */
  readonly craft: Recipe | null;
  /** The free special still to pick, while standing at the workbench by day. It takes the place of crafting until one is taken. */
  readonly choice: SpecialChoice | null;
  /** Where the thing in hand would go, while building. */
  readonly build: BuildSpot | null;
  /** The player's own shot went off this frame, as the server will fire it too. */
  readonly fired: boolean;
  /** Tumble load: a perfect dodge just loaded the weapon in hand, which had some waiting left. */
  readonly loaded: boolean;
}

/** A weapon's two specials, and the one being looked at: looking is one step and taking another, so nothing is taken by accident. */
export interface SpecialChoice {
  readonly weapon: CraftedWeapon;
  readonly options: readonly BlueprintId[];
  readonly picked: BlueprintId | null;
}

/** Whether a shot would go off now: not mid-dodge, not with hands full, and with ammo left. */
function canFire(view: View, self: Player, weapon: Weapon): boolean {
  const isOpen = view.phase !== "morning" && view.players.length === PLAYER_SLOTS.length;
  const isFree = self.hp > 0 && self.roll === 0 && !self.carrying && !self.chopping;
  return isOpen && isFree && ammoFor(weapon, view.byproducts) > 0;
}

function canCraftHere(view: View, self: Player): boolean {
  const isOpen = view.phase !== "morning" && view.players.length === PLAYER_SLOTS.length;
  return isOpen && self.hp > 0 && !self.carrying && !self.chopping && isAtWorkbench(self);
}

/** Q at the choice of a special: the first of the two, then the other. */
function otherSpecial(weapon: CraftedWeapon, looked: BlueprintId | null): BlueprintId | null {
  const options = specialsOf(weapon);
  return options[(looked === null ? 0 : options.indexOf(looked) + 1) % options.length] ?? null;
}

/** Whether the only thing wrong with an action is where the player stands. */
function wouldWorkCloser(view: View, self: Player, action: Action, spot: Point): boolean {
  const closer = { ...self, ...spot };
  return wouldWork({ ...view, players: view.players.map((each) => (each.slot === self.slot ? closer : each)) }, closer, action);
}

/** Mouse, tools and the keys that do things. Walking lives in input.ts. */
export function createControls({ canvas, send, groundAt, roll, signal }: Options) {
  let pointer: { readonly x: number; readonly y: number } | null = null;
  let mouseHeld = false;
  /** Pressed since the last frame, so a click shorter than a frame still counts. */
  let clicked = false;
  let interactHeld = false;
  /** Pressed and not answered yet. Outlives the key itself, so a tap shorter than a frame still counts. */
  let interactWanted = false;
  let tool: Tool = "seeds";
  let crop: Sowable = "carrot";
  /** The tool last held from each key, to come back to. */
  const remembered = new Map<ToolSlot, Tool>();
  /** The farm as of the last frame. */
  let known: View | null = null;
  /** Picked by hand with Q. Null means the suggested one. */
  let chosenDish: DishId | null = null;
  let dish: DishId = "soup";
  let wasChopping = false;
  /** Picked by hand with Q at the workbench. Null means the suggested one. */
  let chosenRecipe: Recipe | null = null;
  let craft: Recipe | null = null;
  /** The weapon whose free special is on offer, as of the last frame. */
  let choosing: CraftedWeapon | null = null;
  /** The next weapon's choice opens now, not sooner. */
  let choiceFrom = 0;
  /** The special being looked at. */
  let special: BlueprintId | null = null;
  /** E went down while one was looked at: a key held from before can never take one. */
  let takeWanted = false;
  let rollWanted = false;
  let pingWanted = false;
  let tossWanted = false;
  /** The button went down to build, so holding it lays a row. Not after picking up, or that would put it right back. */
  let laying = false;
  /** Where the button last went down to build. */
  let lastBuild = { square: -1, at: -Infinity };
  let shooting = false;
  /** When the player's own trigger last went off. */
  let firedAt = -Infinity;
  /** A tool change held back until the server has fired the shot just shown. */
  let toolDue = false;
  let sentAngle: number | null = null;
  let sentAngleAt = 0;
  let sentFar = 0;
  let lastUse = { tool: "", tile: -1, at: 0 };
  let paused = false;
  let tooFarUntil = 0;
  const trigger = createTrigger();

  const shoot = (down: boolean) => {
    if (shooting === down) return;
    shooting = down;
    send({ type: "shoot", down });
  };
  /** Pulls the trigger, making sure the server knows exactly where the first seed should go. */
  const startShooting = (angle: number | null, far: number, now: number) => {
    if (shooting) return;
    // An aim the server already has is not worth one of the few messages it allows each second.
    if (angle !== null && (angle !== sentAngle || far !== sentFar)) {
      sentAngle = angle;
      sentAngleAt = now;
      sentFar = far;
      send({ type: "aim", angle, distance: far });
    }
    shoot(true);
  };
  const pick = (next: Tool) => {
    if (next === tool) return;
    shooting = false;
    trigger.release();
    // The server drops a remembered click when the tool changes. One it has yet to hear of belongs to the new tool.
    if (!clicked) trigger.forget();
    tool = next;
    remembered.set(slotOf(tool), tool);
    // The server fires up to a tick after the shot is shown here. Told sooner of the new tool, it would drop that shot.
    toolDue = performance.now() - firedAt < 1000 / TICK_HZ;
    if (!toolDue) send({ type: "tool", tool });
  };
  /** Pressing the key of what is already in hand moves on to the next thing behind that key. */
  const pickSlot = (slot: ToolSlot) => {
    if (slot === "seeds" && tool === "seeds" && known) crop = nextCrop(crop, known);
    const next = slot === "seeds" || slot === "can" ? slot : known && nextTool(slot, tool, remembered.get(slot) ?? null, known);
    if (next) pick(next);
  };
  const releaseInteract = () => {
    if (!interactHeld) return;
    interactHeld = false;
    send({ type: "interact", down: false, tile: null, dish: null });
  };
  const releaseAll = () => {
    mouseHeld = false;
    trigger.release();
    shoot(false);
    releaseInteract();
  };

  canvas.addEventListener("pointermove", (event) => (pointer = { x: event.clientX, y: event.clientY }), { signal });
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointer = { x: event.clientX, y: event.clientY };
    mouseHeld = true;
    clicked = true;
    if (isWeapon(tool) && !paused) trigger.press(performance.now());
  }, { signal });
  window.addEventListener("pointerup", () => {
    mouseHeld = false;
    trigger.release();
  }, { signal });
  window.addEventListener("blur", releaseAll, { signal });
  // The browser can take over mid-press, and then never reports the release.
  window.addEventListener("pointercancel", releaseAll, { signal });
  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    releaseAll();
  }, { signal });
  // With seeds in hand, the wheel goes through them.
  canvas.addEventListener("wheel", (event) => {
    if (paused || tool !== "seeds" || !known || event.deltaY === 0) return;
    event.preventDefault();
    crop = nextCrop(crop, known, event.deltaY > 0 ? 1 : -1);
  }, { signal, passive: false });
  window.addEventListener("keydown", (event) => {
    if (paused || event.repeat || event.metaKey || event.ctrlKey || isTyping(event)) return;
    const picked = /^Digit[1-4]$/.test(event.code) ? TOOL_SLOTS[Number(event.code.slice(-1)) - 1] : undefined;
    if (picked) pickSlot(picked);
    if (event.code === "KeyQ" && choosing) special = otherSpecial(choosing, special);
    else if (event.code === "KeyQ" && craft && known) chosenRecipe = nextRecipe(craft, known);
    else if (event.code === "KeyQ") chosenDish = nextDish(dish);
    if (event.code === "KeyF") pingWanted = true;
    if (event.code === "KeyG") tossWanted = true;
    if (event.code === "Space" && !isOnButton(event)) {
      event.preventDefault();
      rollWanted = true;
    }
    if (event.code === "KeyE") {
      interactHeld = true;
      interactWanted = true;
      takeWanted = special !== null;
    }
  }, { signal });
  window.addEventListener("keyup", (event) => {
    if (event.code === "KeyE") releaseInteract();
  }, { signal });

  function sendAim(angle: number, far: number, now: number): void {
    if (now - sentAngleAt < 1000 / AIM_HZ) return;
    const turned = sentAngle === null ? Infinity : Math.abs(Math.sin((angle - sentAngle) / 2) * 2);
    const moved = tool === "mortar" && Math.abs(far - sentFar) >= FAR_STEP;
    if (turned < AIM_STEP && !moved) return;
    sentAngle = angle;
    sentAngleAt = now;
    sentFar = far;
    send({ type: "aim", angle, distance: far });
  }

  /** Sends once per tile, not once per frame, while the server's answer is on its way. */
  function sendUse(use: Extract<Action, { type: "use" }>, now: number): void {
    if (use.tool === lastUse.tool && use.tile === lastUse.tile && now - lastUse.at < REPEAT_MS) return;
    lastUse = { tool: use.tool, tile: use.tile, at: now };
    send(use);
  }

  /** What a click would do with the thing in hand, at the square under the pointer. */
  function buildSpot(view: View, self: Player, pointed: PointedAt): (BuildSpot & { readonly item: Buildable }) | null {
    const ground = pointed(0);
    const square = ground && squareAt(ground);
    if (square === null || !isBuildable(tool) || self.hp === 0 || self.carrying) return null;
    const world = worldOf(view);
    if (canPlace(world, self, tool, square) && view.players.length === PLAYER_SLOTS.length) return { item: tool, square, click: "place" };
    // Tall things cover the squares behind them, so pointing at a turret's hat has to mean the turret.
    const standing = standingAt(pointed, view.structures) ?? square;
    return canPickUp(world, self, standing) ? { item: tool, square: standing, click: "pickUp" } : { item: tool, square, click: "nothing" };
  }

  /** Where a thornbush in hand would go on open ground, off the field. */
  function thornSpot(view: View, self: Player, pointed: PointedAt): BuildSpot | null {
    const ground = pointed(0);
    const square = ground && squareAt(ground);
    if (tool !== "seeds" || crop !== "thornbush" || !ground || square === null || tileAt(ground) !== null || self.hp === 0 || self.carrying) return null;
    return { item: "thornbush", square, click: wouldWork(view, self, { type: "sowThorn", square }) ? "place" : "nothing" };
  }

  /** `pressed` is true only on the frame the button went down. */
  function useBuildSpot({ item, square, click }: BuildSpot & { readonly item: Buildable }, pressed: boolean, now: number): void {
    if (pressed) {
      const isDouble = square === lastBuild.square && now - lastBuild.at < DOUBLE_CLICK_MS;
      lastBuild = { square, at: now };
      laying = click === "place" && !isDouble;
      // Otherwise a double-click would undo itself.
      if (isDouble) return;
    }
    if (pressed && click === "pickUp") {
      send({ type: "pickUp", square });
      const lifted = known?.structures.find((each) => each.square === square);
      if (lifted) pick(itemOf(lifted));
    }
    if (laying && click === "place") send({ type: "place", item, square });
  }

  /** Keeps the choice of a special for one frame: opens or closes it, and takes the one looked at if E asked for it. */
  function chooseSpecial(owed: CraftedWeapon | null, now: number): SpecialChoice | null {
    // Two in a row look as if the first was not taken, so the sign goes away for a moment in between.
    if (owed && choosing && owed !== choosing) choiceFrom = now + NEXT_CHOICE_MS;
    const isBetween = now < choiceFrom;
    // Coming back to it, or going on to the next weapon, starts with neither looked at.
    if (owed !== choosing || isBetween) special = null;
    choosing = owed;
    if (owed && special && takeWanted) send({ type: "choose", blueprint: special });
    takeWanted = false;
    if (!owed) return null;
    // The key belongs to the sign while it is up, or an E still held would craft the moment the sign closes.
    interactWanted = false;
    if (isBetween) return null;
    return { weapon: owed, options: specialsOf(owed), picked: special };
  }

  return {
    pick,
    pickSlot,
    pickRecipe: (next: Recipe): void => {
      chosenRecipe = next;
    },
    /** Looks at one of the two specials on offer. */
    pickSpecial: (next: BlueprintId): void => {
      if (choosing && specialsOf(choosing).includes(next)) special = next;
    },
    /** Takes the special being looked at. */
    takeSpecial: (): void => {
      if (choosing && special) send({ type: "choose", blueprint: special });
    },
    /** While paused, keys do nothing and everything held is let go. An open screen already keeps the mouse off the farm. */
    setPaused(next: boolean): void {
      paused = next;
      releaseAll();
    },
    pickCrop: (next: Sowable): void => {
      pick("seeds");
      crop = next;
    },
    pickDish: (next: DishId): void => {
      chosenDish = next;
    },
    /** Takes up whatever the player held before the page was closed. */
    takeUp(held: Tool): void {
      tool = held;
      remembered.set(slotOf(tool), tool);
    },
    /** Sends everything again after a reconnect, because the server starts from scratch. */
    resend(): void {
      shooting = false;
      sentAngle = null;
      toolDue = false;
      send({ type: "tool", tool });
      // A release the server missed would leave it chopping, mending or reviving with nobody at the key; a held key is pressed again.
      if (interactHeld) interactWanted = true;
      else send({ type: "interact", down: false, tile: null, dish: null });
    },
    /** Runs once a frame. Sends whatever the mouse and keys now mean. */
    update(view: View, self: Player, at: Point, now: number): Pointing {
      known = view;
      // The server puts an empty weapon away by the same rule, so nothing is sent.
      if (isWeapon(tool) && handOver(tool, view.byproducts) !== tool) {
        tool = "shooter";
        remembered.set(slotOf(tool), tool);
      }
      if (toolDue && now - firedAt >= 1000 / TICK_HZ) {
        toolDue = false;
        send({ type: "tool", tool });
      }
      const mouse = pointer;
      const pointed: PointedAt = (height) => mouse && groundAt(mouse.x, mouse.y, height);
      const ground = pointed(0);
      const marked = aimAt(pointed, view.crows);
      const aim = isWeapon(tool) ? marked : ground;
      const angle = aim ? Math.atan2(aim.z - at.z, aim.x - at.x) : null;
      const far = aim ? distance(at, aim) : 0;
      if (angle !== null && self.hp > 0 && view.phase !== "morning") sendAim(angle, far, now);

      if (rollWanted && self.hp > 0) roll(angle ?? self.angle);
      rollWanted = false;
      // Someone who is down points at themselves, whatever the mouse is over.
      const spot = (self.hp > 0 && marked) || at;
      if (pingWanted) send({ type: "ping", x: spot.x, z: spot.z });
      pingWanted = false;
      const toss: Action = { type: "toss", angle: angle ?? self.angle, distance: aim ? far : MUSHROOMS.meters };
      if (tossWanted && wouldWork(view, self, toss)) send(toss);
      tossWanted = false;

      // An empty packet plants nothing, so take the next one that has something in it.
      if (stockOf(crop, view) === 0) crop = nextCrop(crop, view);
      const pressed = clicked;
      const working = mouseHeld || clicked;
      clicked = false;
      const hovered = ground ? tileAt(ground) : null;
      let highlight: number | null = null;
      const tileWorks = hovered !== null && tool === "seeds" && wouldWork(view, self, { type: "use", tool, tile: hovered, crop });
      const thorn = tileWorks ? null : thornSpot(view, self, pointed);
      const built = thorn ? null : buildSpot(view, self, pointed);
      const build = thorn ?? built;
      if (thorn && pressed && thorn.click === "place") send({ type: "sowThorn", square: thorn.square });
      if (built && working) useBuildSpot(built, pressed, now);
      let fired = false;
      const loaded = loadsInDodge(self, bodyIn(view)) && trigger.load(now) && isWeapon(tool);
      if (isWeapon(tool)) {
        // Pulled before the server knows the new weapon, the trigger would be let go by it: kept for the frame it is told.
        if (working && toolDue) clicked ||= pressed;
        else if (working && self.hp > 0 && view.phase !== "morning") startShooting(angle, far, now);
        // The server fires up to a tick after the shot is shown here. Told sooner that the trigger is up, it would never fire it.
        else if (now - firedAt >= 1000 / TICK_HZ) shoot(false);
        const gun = gunOf(tool, view);
        const able = canFire(view, self, tool);
        // The server never takes a click it cannot fire, except in a dodge, which only makes it wait.
        if (!able && self.roll === 0) trigger.forget();
        fired = gun !== null && trigger.frame(now, able, gun.cooldown);
        if (fired) firedAt = now;
      } else if (hovered !== null && (tool === "seeds" || tool === "can")) {
        const use: Action & { type: "use" } =
          tool === "seeds" ? { type: "use", tool, tile: hovered, crop } : { type: "use", tool, tile: hovered };
        if (wouldWork(view, self, use)) {
          highlight = hovered;
          // Keeps working while the button is held, so a row can be planted in one sweep.
          if (working) sendUse(use, now);
        } else if (pressed && wouldWorkCloser(view, self, use, tileCenter(hovered))) {
          tooFarUntil = now + TOO_FAR_MS;
        }
      }

      // A finished chop goes back to the suggestion, so the next dish is the next one needed.
      if (wasChopping && !self.chopping) chosenDish = null;
      wasChopping = self.chopping !== null;
      dish = chosenDish ?? suggestDish(view);
      const interact = { type: "interact", down: true, tile: ripeInReach(worldOf(view), { ...self, ...at }, hovered), dish } as const;
      const offered = wouldWork(view, self, interact);
      if (interactWanted && offered) {
        send(interact);
        // The key was already let go, so a tap must not leave the server thinking it is held.
        if (!interactHeld) send({ ...interact, down: false });
      }
      const isAtBench = canCraftHere(view, self);
      // Walking away goes back to the suggestion. A weapon that is as good as it gets stays, so E never spends crops on the next one.
      if (!isAtBench) chosenRecipe = null;
      const owed = !offered && isAtBench && view.phase !== "night" ? (owedChoices(view)[0] ?? null) : null;
      const choice = chooseSpecial(owed, now);
      craft = !offered && isAtBench && !owed ? (chosenRecipe ?? suggestRecipe(view)) : null;
      const canCraft = craft !== null && wouldWork(view, self, { type: "craft", recipe: craft });
      if (interactWanted && craft && canCraft) {
        send({ type: "craft", recipe: craft });
        // Stays on what was just made, so pressing twice never spends crops on something else.
        chosenRecipe = craft;
      }
      // Holding the key keeps asking until something is in reach. A tap asks once.
      if (offered || canCraft || !interactHeld) interactWanted = false;
      const recipe = isAtBoard(view, self) && !self.carrying ? dish : null;
      const use = offered ? interactionFor(worldOf(view), self, interact.tile, dish) : null;
      const target = use ?? (canCraft ? ({ kind: "craft" } as const) : null);
      // While a special is owed, E is its sign's button's: the bench says nothing of crafting.
      const prompt = now < tooFarUntil ? TOO_FAR : owed ? null : promptFor(view, self, interact.tile, dish, craft);
      return { aim, angle, tool, crop, recipe, highlight, hovered, target, craft, choice, build, prompt, fired, loaded };
    },
  };
}
