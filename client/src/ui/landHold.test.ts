import { expect, test, vi } from "vitest";
import type { Prompt } from "../prompts";
import { createLandHold } from "./landHold";

const sign: Prompt = { text: "Buy the South Paddock for 600", hold: true, usable: true, progress: 0, land: "south" };
const hint: Prompt = { text: "South Paddock for sale: 600", hold: false, usable: false, progress: 0 };

test("holding E at the sign fills its ring and buys the land once, after a second", () => {
  const onBuy = vi.fn();
  const hold = createLandHold(onBuy);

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
