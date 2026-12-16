import { vi } from "vitest";

/** Stands in for the browser window, so key handling can be tested without a browser. */
export function fakeWindow() {
  const target = new EventTarget();
  vi.stubGlobal("window", target);
  return {
    press: (code: string) => target.dispatchEvent(Object.assign(new Event("keydown"), { code })),
    /** The same key, but typed into a text field. */
    type: (code: string) => {
      const event = Object.assign(new Event("keydown"), { code });
      Object.defineProperty(event, "target", { value: { matches: () => true } });
      target.dispatchEvent(event);
    },
    release: (code: string) => target.dispatchEvent(Object.assign(new Event("keyup"), { code })),
  };
}
