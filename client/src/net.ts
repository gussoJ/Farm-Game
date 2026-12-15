import { CLOSE_FARM_FULL, type ClientMessage, type ServerMessage } from "../../shared/protocol";
import { HEARTBEAT_MS, RECONNECT_MAX_MS, RECONNECT_MIN_MS } from "../../shared/tuning";

export type Status = "connecting" | "connected" | "full";

interface Handlers {
  readonly onMessage: (message: ServerMessage) => void;
  readonly onStatus: (status: Status) => void;
}

export interface FarmConnection {
  /** Sends if connected. Anything sent while offline is dropped, because joining again resets it. */
  readonly send: (message: ClientMessage) => void;
  readonly sentCount: () => number;
  /** Round trip in milliseconds, or null before the first reply. */
  readonly ping: () => number | null;
}

export function connectToFarm(code: string, { onMessage, onStatus }: Handlers): FarmConnection {
  const server = import.meta.env.VITE_SERVER_URL;
  if (!server) throw new Error("VITE_SERVER_URL is not set, so there is no game server to join");

  let socket: WebSocket;
  let failures = 0;
  let sent = 0;
  let ping: number | null = null;

  const send = (message: ClientMessage) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
    sent += 1;
  };
  const heartbeat = () => {
    send({ type: "ping", t: performance.now() });
  };

  const open = () => {
    onStatus("connecting");
    socket = new WebSocket(`${server}/parties/farm/${code}`);
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage;
      if (message.type === "pong") ping = performance.now() - message.t;
      if (message.type === "welcome") {
        failures = 0;
        onStatus("connected");
        heartbeat();
      }
      onMessage(message);
    });
    socket.addEventListener("close", (event) => {
      ping = null;
      if (event.code === CLOSE_FARM_FULL) {
        onStatus("full");
        return;
      }
      onStatus("connecting");
      setTimeout(open, Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** failures));
      failures += 1;
    });
  };

  open();
  setInterval(heartbeat, HEARTBEAT_MS);
  return { send, sentCount: () => sent, ping: () => ping };
}
