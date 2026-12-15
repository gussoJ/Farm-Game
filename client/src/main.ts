import type { PlayerState, ServerMessage, Slot } from "../../shared/protocol";
import { createDebugOverlay } from "./debugOverlay";
import { currentFarmCode } from "./farmCode";
import { trackMovement } from "./input";
import { connectToFarm, type Status } from "./net";
import { createScene } from "./scene";
import "./style.css";

/** Longest step the visuals ease over, so a tab that was hidden does not jump. */
const MAX_FRAME_SECONDS = 0.1;

function element<T extends HTMLElement>(selector: string, type: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`index.html is missing ${selector}`);
  return found;
}

const players = new Map<Slot, PlayerState>();
let self: Slot | null = null;
let status: Status = "connecting";

const statusText = element("#status", HTMLElement);
const code = currentFarmCode();
element("#farm-code", HTMLElement).textContent = code;

function showStatus(): void {
  const text = {
    connecting: "Connecting to the farm",
    full: "This farm already has two players",
    idle: "Paused while you were away. Press any key to come back",
    connected: players.size > 1 ? "Your partner is here" : "Waiting for your partner",
  }[status];
  if (statusText.textContent !== text) statusText.textContent = text;
}

function receive(message: ServerMessage): void {
  switch (message.type) {
    case "welcome":
      self = message.slot;
      players.clear();
      for (const player of message.players) players.set(player.slot, player);
      // Keys may already be held when a dropped connection comes back.
      connection.send({ type: "move", ...movement() });
      break;
    case "snapshot":
      for (const player of message.players) players.set(player.slot, player);
      break;
    case "left":
      players.delete(message.slot);
      break;
    case "pong":
      return;
  }
  showStatus();
}

const connection = connectToFarm(code, {
  onMessage: receive,
  onStatus: (next) => {
    status = next;
    showStatus();
  },
});
const movement = trackMovement((input) => {
  connection.send({ type: "move", ...input });
});

function describe(player: PlayerState | undefined): string {
  return player ? `${player.x.toFixed(2)}, ${player.z.toFixed(2)}` : "away";
}

let sentBefore = 0;
let sentAt = performance.now();
const overlay = createDebugOverlay(element("#debug", HTMLElement), () => {
  const now = performance.now();
  const perSecond = ((connection.sentCount() - sentBefore) * 1000) / (now - sentAt);
  sentBefore = connection.sentCount();
  sentAt = now;
  const ping = connection.ping();
  return {
    ping: ping === null ? "none" : `${ping.toFixed(0)} ms`,
    sent: `${perSecond.toFixed(1)}/s`,
    you: describe(self === null ? undefined : players.get(self)),
    partner: describe([...players.values()].find((player) => player.slot !== self)),
  };
});

const scene = createScene(element("#game", HTMLCanvasElement));
let lastFrame = performance.now();
function frame(now: number): void {
  const seconds = Math.min(MAX_FRAME_SECONDS, (now - lastFrame) / 1000);
  lastFrame = now;
  scene.render(players, self, seconds);
  overlay.countFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
