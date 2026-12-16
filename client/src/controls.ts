import { type Action, type Interaction, interactionFor } from "../../shared/actions";
import { isReady, tileAt, tileCenter } from "../../shared/field";
import type { View } from "../../shared/snapshot";
import {
  type CropCounts,
  type CropId,
  type DishId,
  distance,
  nearest,
  NO_CROPS,
  type Player,
  type Point,
  type Tool,
} from "../../shared/state";
import { AIM_HZ, TILE_REACH } from "../../shared/tuning";
import { worldOf, wouldWork } from "./net/farmClient";
import { isTyping } from "./input";
import { isAtBoard, type Prompt, promptFor, TOO_FAR } from "./prompts";
import { nextCrop, nextDish, suggestDish } from "./recipe";

export const TOOLS: readonly Tool[] = ["seeds", "can", "shooter"];
/** Smallest turn worth sending, in radians. */
const AIM_STEP = 0.04;
/** How long to wait for the server before trying the same tile again, in milliseconds. */
const REPEAT_MS = 600;
/** How long "too far away" stays up after a click, in milliseconds. */
const TOO_FAR_MS = 1500;

interface Options {
  readonly canvas: HTMLCanvasElement;
  readonly send: (action: Action) => void;
  readonly groundAt: (clientX: number, clientY: number) => Point | null;
  /** Ends with the game. */
  readonly signal: AbortSignal;
}

export interface Pointing {
  readonly aim: Point | null;
  readonly angle: number | null;
  readonly tool: Tool;
  /** The tile a click would affect. */
  readonly highlight: number | null;
  /** Which seeds a click plants. */
  readonly crop: CropId;
  /** The recipe on offer, while standing at the cutting board. */
  readonly recipe: DishId | null;
  readonly prompt: Prompt | null;
  /** What the interact key would do right now. */
  readonly target: Interaction | null;
}

/** Whether the only thing wrong with an action is where the player stands. */
function wouldWorkCloser(view: View, self: Player, action: Action, spot: Point): boolean {
  const closer = { ...self, ...spot };
  return wouldWork({ ...view, players: view.players.map((each) => (each.slot === self.slot ? closer : each)) }, closer, action);
}

/** Mouse, tools and the interact key. Walking lives in input.ts. */
export function createControls({ canvas, send, groundAt, signal }: Options) {
  let pointer: { readonly x: number; readonly y: number } | null = null;
  let mouseHeld = false;
  /** Pressed since the last frame, so a click shorter than a frame still counts. */
  let clicked = false;
  let interactHeld = false;
  /** Pressed and not answered yet. Outlives the key itself, so a tap shorter than a frame still counts. */
  let interactWanted = false;
  let tool: Tool = "seeds";
  let crop: CropId = "carrot";
  let seeds: CropCounts = NO_CROPS;
  /** Picked by hand with Q. Null means the suggested one. */
  let chosenDish: DishId | null = null;
  let dish: DishId = "soup";
  let wasChopping = false;
  let shooting = false;
  let sentAngle: number | null = null;
  let sentAngleAt = 0;
  let lastUse = { tool: "", tile: -1, at: 0 };
  let paused = false;
  let tooFarUntil = 0;

  const shoot = (down: boolean) => {
    if (shooting === down) return;
    shooting = down;
    send({ type: "shoot", down });
  };
  /** Pulls the trigger, making sure the server knows exactly where the first seed should go. */
  const startShooting = (angle: number | null, now: number) => {
    if (shooting) return;
    if (angle !== null) {
      sentAngle = angle;
      sentAngleAt = now;
      send({ type: "aim", angle });
    }
    shoot(true);
  };
  const pick = (next: Tool) => {
    // Pressing the seeds key again moves on to the next kind of seed.
    if (next === tool) {
      if (tool === "seeds") crop = nextCrop(crop, seeds);
      return;
    }
    shooting = false;
    tool = next;
    send({ type: "tool", tool });
  };
  const releaseInteract = () => {
    if (!interactHeld) return;
    interactHeld = false;
    send({ type: "interact", down: false, tile: null, dish: null });
  };
  const releaseAll = () => {
    mouseHeld = false;
    shoot(false);
    releaseInteract();
  };

  canvas.addEventListener("pointermove", (event) => (pointer = { x: event.clientX, y: event.clientY }), { signal });
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointer = { x: event.clientX, y: event.clientY };
    mouseHeld = true;
    clicked = true;
  }, { signal });
  window.addEventListener("pointerup", () => {
    mouseHeld = false;
  }, { signal });
  window.addEventListener("blur", releaseAll, { signal });
  // The browser can take over mid-press, and then never reports the release.
  window.addEventListener("pointercancel", releaseAll, { signal });
  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    releaseAll();
  }, { signal });
  window.addEventListener("keydown", (event) => {
    if (paused || event.repeat || event.metaKey || event.ctrlKey || isTyping(event)) return;
    const picked = /^Digit[1-3]$/.test(event.code) ? TOOLS[Number(event.code.slice(-1)) - 1] : undefined;
    if (picked) pick(picked);
    if (event.code === "KeyQ") chosenDish = nextDish(dish);
    if (event.code === "KeyE") {
      interactHeld = true;
      interactWanted = true;
    }
  }, { signal });
  window.addEventListener("keyup", (event) => {
    if (event.code === "KeyE") releaseInteract();
  }, { signal });

  function sendAim(angle: number, now: number): void {
    if (now - sentAngleAt < 1000 / AIM_HZ) return;
    const turned = sentAngle === null ? Infinity : Math.abs(Math.sin((angle - sentAngle) / 2) * 2);
    if (turned < AIM_STEP) return;
    sentAngle = angle;
    sentAngleAt = now;
    send({ type: "aim", angle });
  }

  /** Sends once per tile, not once per frame, while the server's answer is on its way. */
  function sendUse(use: Extract<Action, { type: "use" }>, now: number): void {
    if (use.tool === lastUse.tool && use.tile === lastUse.tile && now - lastUse.at < REPEAT_MS) return;
    lastUse = { tool: use.tool, tile: use.tile, at: now };
    send(use);
  }

  /** The ripe crop the interact key should take: the one pointed at, or else the closest. */
  function ripeTile(view: View, at: Point, hovered: number | null): number | null {
    const ripe = view.tiles
      .flatMap((tile, index) => (isReady(tile) ? [{ ...tileCenter(index), index }] : []))
      .filter((each) => distance(at, each) <= TILE_REACH);
    return (ripe.find(({ index }) => index === hovered) ?? nearest(at, ripe))?.index ?? null;
  }

  return {
    pick,
    /** While paused, keys do nothing and everything held is let go. An open screen already keeps the mouse off the farm. */
    setPaused(next: boolean): void {
      paused = next;
      releaseAll();
    },
    pickCrop: (next: CropId): void => {
      pick("seeds");
      crop = next;
    },
    pickDish: (next: DishId): void => {
      chosenDish = next;
    },
    /** Sends everything again after a reconnect, because the server starts from scratch. */
    resend(): void {
      shooting = false;
      sentAngle = null;
      send({ type: "tool", tool });
    },
    /** Runs once a frame. Sends whatever the mouse and keys now mean. */
    update(view: View, self: Player, at: Point, now: number): Pointing {
      ({ seeds } = view);
      const aim = pointer && groundAt(pointer.x, pointer.y);
      const angle = aim ? Math.atan2(aim.z - at.z, aim.x - at.x) : null;
      if (angle !== null && self.hp > 0 && view.phase !== "morning") sendAim(angle, now);

      // An empty packet plants nothing, so take the next one that has something in it.
      if (seeds[crop] === 0) crop = nextCrop(crop, seeds);
      const pressed = clicked;
      const working = mouseHeld || clicked;
      clicked = false;
      const hovered = aim ? tileAt(aim) : null;
      let highlight: number | null = null;
      if (tool === "shooter") {
        if (working && self.hp > 0 && view.phase !== "morning") startShooting(angle, now);
        else shoot(false);
      } else if (hovered !== null) {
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
      const interact = { type: "interact", down: true, tile: ripeTile(view, at, hovered), dish } as const;
      const offered = wouldWork(view, self, interact);
      if (interactWanted && offered) {
        send(interact);
        // The key was already let go, so a tap must not leave the server thinking it is held.
        if (!interactHeld) send({ ...interact, down: false });
      }
      // Holding the key keeps asking until something is in reach. A tap asks once.
      if (offered || !interactHeld) interactWanted = false;
      const recipe = isAtBoard(view, self) && !self.carrying ? dish : null;
      const target = offered ? interactionFor(worldOf(view), self, interact.tile, dish) : null;
      return { aim, angle, tool, crop, recipe, highlight, target, prompt: now < tooFarUntil ? TOO_FAR : promptFor(view, self, interact.tile, dish) };
    },
  };
}
