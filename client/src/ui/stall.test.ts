import { afterEach, expect, test, vi } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { playerIn, testWorld } from "../../../shared/testWorld";
import { KITCHEN } from "../../../shared/tuning";
import { fakeWindow } from "../testWindow";
import type { createShop } from "./shop";
import { createStall } from "./stall";

afterEach(() => vi.unstubAllGlobals());

/** As much of a page element as the stall touches. */
class FakeElement extends EventTarget {
  hidden = true;
  parentElement: FakeElement | null = null;
  readonly blur = vi.fn();
  append(child: FakeElement): void {
    child.parentElement = this;
  }
}

/** The shop at the crate, opened with E by a player who stands there by day. `focused` is the button the browser left the focus on. */
function openStall() {
  const keys = fakeWindow();
  const stall = new FakeElement();
  const shelf = new FakeElement();
  const focused = new FakeElement();
  shelf.parentElement = new FakeElement();
  const parts = new Map([["#stall", stall], ["#shop", shelf], ["#stall-close", new FakeElement()]]);
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("HTMLButtonElement", FakeElement);
  vi.stubGlobal("document", { querySelector: (selector: string) => parts.get(selector) ?? null, activeElement: focused });
  const world = testWorld({ one: KITCHEN.crate });
  const shop: ReturnType<typeof createShop> = { bought: vi.fn(), update: vi.fn() };
  const draw = createStall(shop, new AbortController().signal);
  const frame = () => {
    draw(viewOf(world, 0), playerIn(world, 0));
  };
  frame();
  keys.press("KeyE");
  frame();
  return { keys, stall, focused };
}

const click = (detail: number) => Object.assign(new Event("click"), { detail });

test("a mouse click in the shop at the crate gives Space back to the game, so it dodges and does not buy again", () => {
  const { stall, focused } = openStall();
  expect(stall.hidden).toBe(false);

  stall.dispatchEvent(click(1));

  expect(focused.blur).toHaveBeenCalledOnce();
});

test("a button pressed with the keyboard keeps the focus, so it can be pressed again", () => {
  const { stall, focused } = openStall();

  stall.dispatchEvent(click(0));

  expect(focused.blur).not.toHaveBeenCalled();
});

test("Tab is left to the browser while the shop at the crate is open, so it moves between the buy buttons and does not fold the order", () => {
  const { keys } = openStall();
  const heardByHud: string[] = [];
  window.addEventListener("keydown", (event) => heardByHud.push(event.code));

  keys.press("Tab");
  keys.press("KeyE");
  keys.press("Tab");

  expect(heardByHud).toEqual(["KeyE", "Tab"]);
});
