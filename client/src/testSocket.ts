import { vi } from "vitest";

/** Every connection opened since the last `fakeSockets()`, oldest first. */
export let sockets: readonly FakeSocket[] = [];

/** Stands in for the browser's WebSocket. Tests decide when it opens, hears something, or drops. */
export class FakeSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  readyState = FakeSocket.CONNECTING;
  readonly send = vi.fn();
  readonly close = vi.fn();
  constructor() {
    super();
    sockets = [...sockets, this];
  }
  accept(): void {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }
  hear(message: unknown): void {
    this.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(message) }));
  }
  drop(code: number): void {
    this.readyState = 3;
    this.dispatchEvent(Object.assign(new Event("close"), { code }));
  }
}

/** Call before each test. Also puts the test in charge of time. */
export function fakeSockets(): void {
  sockets = [];
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubEnv("VITE_SERVER_URL", "ws://test");
}

export function restoreSockets(): void {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
}
