import {
  CLOSE_FARM_FULL,
  CLOSE_IDLE,
  CLOSE_NO_FARM,
  CLOSE_REPLACED,
  type ClientMessage,
  type ServerMessage,
} from "../../../shared/protocol";
import { HEARTBEAT_MS, RECONNECT_MAX_MS, RECONNECT_MIN_MS, STABLE_CONNECTION_MS } from "../../../shared/tuning";

export type Status = "connecting" | "connected" | "full" | "idle" | "missing" | "replaced";

export interface Identity {
  readonly token: string;
  readonly name: string;
}

interface Options {
  readonly code: string;
  readonly identity: Identity;
  /** Allows starting a farm that does not exist yet. */
  readonly create: boolean;
  readonly onMessage: (message: ServerMessage) => void;
  readonly onStatus: (status: Status) => void;
}

export interface Connection {
  /** Sends if connected. Anything sent while offline is dropped, because joining again resets it. */
  readonly send: (message: ClientMessage) => void;
  readonly sentCount: () => number;
  /** Round trip in milliseconds, or null before the first reply. */
  readonly ping: () => number | null;
}

/** Why a connection ended for good. Anything else is worth another try. */
const FINAL: Readonly<Partial<Record<number, Status>>> = {
  [CLOSE_NO_FARM]: "missing",
  [CLOSE_REPLACED]: "replaced",
};

export function connect({ code, identity, create, onMessage, onStatus }: Options): Connection {
  const server = import.meta.env.VITE_SERVER_URL;
  if (!server) throw new Error("VITE_SERVER_URL is not set, so there is no game server to join");

  let socket: WebSocket;
  let failures = 0;
  let joinedAt = Infinity;
  let sent = 0;
  let ping: number | null = null;

  const send = (message: ClientMessage) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
    sent += 1;
  };

  const open = () => {
    joinedAt = Infinity;
    socket = new WebSocket(`${server}/parties/farm/${code}`);
    socket.addEventListener("open", () => {
      send({ type: "join", ...identity, create });
    });
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage;
      if (message.type === "pong") ping = performance.now() - message.t;
      onMessage(message);
      if (message.type === "welcome") {
        joinedAt = performance.now();
        onStatus("connected");
      }
    });
    socket.addEventListener("close", (event) => {
      ping = null;
      const final = FINAL[event.code];
      if (final) {
        onStatus(final);
        return;
      }
      if (event.code === CLOSE_IDLE) {
        onStatus("idle");
        window.addEventListener("keydown", start, { once: true });
        return;
      }
      // Keep trying even when full: a seat may free up.
      onStatus(event.code === CLOSE_FARM_FULL ? "full" : "connecting");
      if (performance.now() - joinedAt > STABLE_CONNECTION_MS) failures = 0;
      setTimeout(open, Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** failures));
      failures += 1;
    });
  };
  const start = () => {
    onStatus("connecting");
    open();
  };

  start();
  setInterval(() => {
    send({ type: "ping", t: performance.now() });
  }, HEARTBEAT_MS);
  return { send, sentCount: () => sent, ping: () => ping };
}
