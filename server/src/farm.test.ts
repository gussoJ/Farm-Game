import type { Connection } from "partyserver";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CLOSE_BAD_MESSAGE, CLOSE_FARM_FULL, CLOSE_IDLE, type ClientMessage, type ServerMessage } from "../../shared/protocol";
import { HEARTBEAT_MS, IDLE_LIMIT_MS, MAX_MESSAGES_PER_SECOND, SILENT_LIMIT_MS } from "../../shared/tuning";
import { Farm } from "./farm";

interface FakeConnection {
  readonly id: string;
  readonly received: ServerMessage[];
  closedWith: number | null;
  send: (message: string) => void;
  close: (code: number) => void;
}

const connections = vi.hoisted(() => new Map<string, FakeConnection>());

// PartyServer only runs inside Cloudflare, so this stands in for the three things Farm uses.
vi.mock("partyserver", () => ({
  Server: class {
    getConnection(id: string) {
      return connections.get(id);
    }
    broadcast(message: string, without: string[] = []) {
      for (const [id, connection] of connections) if (!without.includes(id)) connection.send(message);
    }
  },
}));

let farm: Farm;

function join(id: string): FakeConnection {
  const connection: FakeConnection = {
    id,
    received: [],
    closedWith: null,
    send: (message) => connection.received.push(JSON.parse(message) as ServerMessage),
    close: (code) => {
      connection.closedWith = code;
      connections.delete(id);
    },
  };
  connections.set(id, connection);
  farm.onConnect(connection as unknown as Connection);
  return connection;
}

function say(connection: FakeConnection, message: ClientMessage): void {
  farm.onMessage(connection as unknown as Connection, JSON.stringify(message));
}

function leave(connection: FakeConnection): void {
  connections.delete(connection.id);
  farm.onClose(connection as unknown as Connection);
}

/** Lets time pass while the given players keep sending heartbeats. */
function wait(ms: number, heartbeats: readonly FakeConnection[]): void {
  for (let passed = 0; passed < ms; passed += HEARTBEAT_MS) {
    for (const connection of heartbeats) say(connection, { type: "ping", t: 0 });
    vi.advanceTimersByTime(HEARTBEAT_MS);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  connections.clear();
  farm = new Farm(undefined as never, undefined as never);
});
afterEach(() => {
  vi.useRealTimers();
});

test("seats two players, turns away a third, and reuses a freed seat", () => {
  const one = join("one");
  const two = join("two");
  const three = join("three");

  expect(one.received[0]).toMatchObject({ type: "welcome", slot: 0 });
  expect(two.received[0]).toMatchObject({ type: "welcome", slot: 1 });
  expect(three.closedWith).toBe(CLOSE_FARM_FULL);

  leave(one);
  expect(two.received.at(-1)).toEqual({ type: "left", slot: 0 });
  expect(join("four").received[0]).toMatchObject({ type: "welcome", slot: 0 });
});

test("only ticks while someone is on the farm", () => {
  const one = join("one");
  const two = join("two");
  expect(vi.getTimerCount()).toBe(1);

  leave(one);
  expect(vi.getTimerCount()).toBe(1);
  leave(two);
  expect(vi.getTimerCount()).toBe(0);
});

test("sends snapshots to both players while one moves, and nothing once they stop", () => {
  const one = join("one");
  const two = join("two");

  say(one, { type: "move", x: 1, z: 0 });
  vi.advanceTimersByTime(500);
  expect(two.received.at(-1)).toMatchObject({ type: "snapshot", players: [{ slot: 0 }] });

  say(one, { type: "move", x: 0, z: 0 });
  const count = two.received.length;
  vi.advanceTimersByTime(500);
  expect(two.received).toHaveLength(count);
});

test("frees the seat of a player who went silent, and keeps the one still there", () => {
  const gone = join("gone");
  const here = join("here");

  wait(SILENT_LIMIT_MS + HEARTBEAT_MS, [here]);

  expect(gone.closedWith).toBe(CLOSE_IDLE);
  expect(here.closedWith).toBeNull();
  expect(here.received).toContainEqual({ type: "left", slot: 0 });
});

test("disconnects a forgotten tab that only sends heartbeats, so the farm stops running", () => {
  const forgotten = join("forgotten");

  wait(IDLE_LIMIT_MS - HEARTBEAT_MS, [forgotten]);
  expect(forgotten.closedWith).toBeNull();

  wait(HEARTBEAT_MS * 2, [forgotten]);
  expect(forgotten.closedWith).toBe(CLOSE_IDLE);
  expect(vi.getTimerCount()).toBe(0);
});

test("cuts off a connection that floods the server", () => {
  const flooder = join("flooder");

  for (let sent = 0; sent < MAX_MESSAGES_PER_SECOND; sent += 1) say(flooder, { type: "ping", t: 0 });
  expect(flooder.closedWith).toBeNull();

  say(flooder, { type: "ping", t: 0 });
  expect(flooder.closedWith).toBe(CLOSE_BAD_MESSAGE);
});
