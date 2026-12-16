import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CLOSE_IDLE } from "../../../shared/protocol";
import { HEARTBEAT_MS, RECONNECT_MAX_MS } from "../../../shared/tuning";
import { fakeSockets, restoreSockets, sockets } from "../testSocket";
import { fakeWindow } from "../testWindow";
import { connect } from "./connection";

beforeEach(fakeSockets);
afterEach(restoreSockets);

function setUp() {
  const keys = fakeWindow();
  const game = new AbortController();
  const onStatus = vi.fn();
  connect({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: true, onMessage: vi.fn(), onStatus, signal: game.signal });
  const [socket] = sockets;
  if (!socket) throw new Error("No socket was opened");
  return { keys, game, onStatus, socket };
}

test("leaving hangs up, and never pings or reconnects again", () => {
  const { game, socket, onStatus } = setUp();
  socket.accept();

  game.abort();
  socket.drop(1005);
  vi.advanceTimersByTime(HEARTBEAT_MS * 3 + RECONNECT_MAX_MS);

  expect(socket.close).toHaveBeenCalledExactlyOnceWith(1000);
  expect(socket.send).toHaveBeenCalledOnce();
  expect(sockets).toHaveLength(1);
  expect(onStatus).toHaveBeenCalledExactlyOnceWith("connecting");
  expect(vi.getTimerCount()).toBe(0);
});

test("leaving while waiting to reconnect cancels the next try", () => {
  const { game, socket } = setUp();
  socket.drop(1006);

  game.abort();
  vi.advanceTimersByTime(RECONNECT_MAX_MS);

  expect(sockets).toHaveLength(1);
});

test("leaving while paused for being away stops a key press from coming back", () => {
  const { keys, game, socket } = setUp();
  socket.accept();
  socket.drop(CLOSE_IDLE);

  game.abort();
  keys.press("KeyW");

  expect(sockets).toHaveLength(1);
});

test("leaving before the server answers hangs up as soon as it does, without joining", () => {
  const { game, socket } = setUp();

  game.abort();
  expect(socket.close).not.toHaveBeenCalled();
  socket.accept();

  expect(socket.close).toHaveBeenCalledExactlyOnceWith(1000);
  expect(socket.send).not.toHaveBeenCalled();
});
