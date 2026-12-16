import { type Action, interactionFor } from "../../shared/actions";
import { isReady, tileAt, tileCenter } from "../../shared/field";
import type { View } from "../../shared/snapshot";
import { distance, nearest, type Player, type Point, type Tool } from "../../shared/state";
import { AIM_HZ, TILE_REACH } from "../../shared/tuning";
import { wouldWork } from "./net/farmClient";

export const TOOLS: readonly Tool[] = ["seeds", "can", "shooter"];
/** Smallest turn worth sending, in radians. */
const AIM_STEP = 0.04;
/** How long to wait for the server before trying the same tile again, in milliseconds. */
const REPEAT_MS = 600;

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
  readonly prompt: string;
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
  let shooting = false;
  let sentAngle: number | null = null;
  let sentAngleAt = 0;
  let lastUse = { tool: "", tile: -1, at: 0 };
  let paused = false;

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
    if (next === tool) return;
    shooting = false;
    tool = next;
    send({ type: "tool", tool });
  };
  const releaseInteract = () => {
    if (!interactHeld) return;
    interactHeld = false;
    send({ type: "interact", down: false, tile: null });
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
    if (paused || event.repeat || event.metaKey || event.ctrlKey) return;
    const picked = /^Digit[1-3]$/.test(event.code) ? TOOLS[Number(event.code.slice(-1)) - 1] : undefined;
    if (picked) pick(picked);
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

  function promptFor(view: View, self: Player, tile: number | null): string {
    const partner = view.players.find((player) => player.slot !== self.slot);
    switch (interactionFor(view.players, view.tiles, self, tile)) {
      case "revive":
        return `Hold E to help ${partner?.name ?? "your partner"}`;
      case "refill":
        return "E: Refill the can";
      case "harvest":
        return "E: Harvest";
      case null:
        return "";
    }
  }

  return {
    pick,
    /** While paused, keys do nothing and everything held is let go. An open screen already keeps the mouse off the farm. */
    setPaused(next: boolean): void {
      paused = next;
      releaseAll();
    },
    /** Sends everything again after a reconnect, because the server starts from scratch. */
    resend(): void {
      shooting = false;
      sentAngle = null;
      send({ type: "tool", tool });
    },
    /** Runs once a frame. Sends whatever the mouse and keys now mean. */
    update(view: View, self: Player, at: Point, now: number): Pointing {
      const aim = pointer && groundAt(pointer.x, pointer.y);
      const angle = aim ? Math.atan2(aim.z - at.z, aim.x - at.x) : null;
      if (angle !== null && self.hp > 0 && view.phase !== "morning") sendAim(angle, now);

      const working = mouseHeld || clicked;
      clicked = false;
      const hovered = aim ? tileAt(aim) : null;
      let highlight: number | null = null;
      if (tool === "shooter") {
        if (working && self.hp > 0 && view.phase !== "morning") startShooting(angle, now);
        else shoot(false);
      } else if (hovered !== null) {
        const use = { type: "use", tool, tile: hovered } as const;
        if (wouldWork(view, self, use)) {
          highlight = hovered;
          // Keeps working while the button is held, so a row can be planted in one sweep.
          if (working) sendUse(use, now);
        }
      }

      const interact = { type: "interact", down: true, tile: ripeTile(view, at, hovered) } as const;
      const offered = wouldWork(view, self, interact);
      if (interactWanted && offered) {
        send(interact);
        // The key was already let go, so a tap must not leave the server thinking it is held.
        if (!interactHeld) send({ ...interact, down: false });
      }
      // Holding the key keeps asking until something is in reach. A tap asks once.
      if (offered || !interactHeld) interactWanted = false;
      return { aim, angle, tool, highlight, prompt: offered ? promptFor(view, self, interact.tile) : "" };
    },
  };
}
