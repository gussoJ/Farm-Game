import { BoxGeometry, Vector3 } from "three";
import { expect, test } from "vitest";
import { cutOut } from "./wind";

test("cutting a model in two keeps every triangle in exactly one part", () => {
  const box = new BoxGeometry(2, 2, 2, 4, 4, 4);

  const [right, rest] = cutOut(box, (x) => x >= 0.5);

  expect((right.getIndex()?.count ?? 0) + (rest.getIndex()?.count ?? 0)).toBe(box.getIndex()?.count);
  const index = right.getIndex();
  const position = right.getAttribute("position");
  expect(index?.count).toBeGreaterThan(0);
  for (let at = 0; at < (index?.count ?? 0); at += 1) {
    expect(new Vector3().fromBufferAttribute(position, index?.getX(at) ?? 0).x).toBeGreaterThanOrEqual(0.5);
  }
});
