import { expect, test, vi } from "vitest";
import type { Prompt } from "../prompts";
import { createLandHold } from "./landHold";

const sign: Prompt = { text: "Buy the South Paddock for 600", hold: true, usable: true, progress: 0, land: "south" };
const hint: Prompt = { text: "South Paddock for sale: 600", hold: false, usable: false, progress: 0 };

test("holding E at the sign fills its ring and buys the land once, after a second", () => {
  const onBuy = vi.fn();
  const hold = createLandHold(onBuy);
  hold(sign, false, 9.9);

  expect(hold(sign, true, 10)?.progress).toBe(0);
  expect(hold(sign, true, 10.5)?.progress).toBe(0.5);
  expect(onBuy).not.toHaveBeenCalled();
  hold(sign, true, 11);
  hold(sign, true, 12);

  expect(onBuy).toHaveBeenCalledExactlyOnceWith("south");
});

test("letting go, or walking off, starts the hold over", () => {
  const onBuy = vi.fn();
  const hold = createLandHold(onBuy);
  hold(sign, true, 0);
  hold(sign, false, 0.9);
  hold(sign, true, 1);
  hold(null, true, 1.5);

  expect(hold(sign, true, 1.6)?.progress).toBe(0);
  expect(onBuy).not.toHaveBeenCalled();
});

test("a quiet sign, one that cannot be paid, takes no hold", () => {
  const onBuy = vi.fn();
  const hold = createLandHold(onBuy);
  hold(hint, true, 0);

  expect(hold(hint, true, 5)).toBe(hint);
  expect(onBuy).not.toHaveBeenCalled();
});

test("E held from before the sign came up, say while mending a wall beside it, buys nothing until it is pressed again", () => {
  const onBuy = vi.fn();
  const hold = createLandHold(onBuy);
  hold(null, true, 0);
  hold(sign, true, 0.5);

  expect(hold(sign, true, 3)?.progress).toBe(0);
  expect(onBuy).not.toHaveBeenCalled();
  hold(sign, false, 3.1);
  hold(sign, true, 3.2);
  hold(sign, true, 4.2);
  expect(onBuy).toHaveBeenCalledExactlyOnceWith("south");
});

test("after buying, E still held buys nothing more at the next sign", () => {
  const onBuy = vi.fn();
  const hold = createLandHold(onBuy);
  hold(sign, false, 0);
  hold(sign, true, 0.1);
  hold(sign, true, 1.1);
  hold(null, true, 1.2);
  hold({ ...sign, land: "west" }, true, 1.3);
  hold({ ...sign, land: "west" }, true, 3);

  expect(onBuy).toHaveBeenCalledExactlyOnceWith("south");
});
