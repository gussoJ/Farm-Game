import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("no two elements of the page share an id, so the code never finds the wrong one", () => {
  const ids = [...readFileSync("client/index.html", "utf8").matchAll(/\sid="([^"]+)"/g)].map((found) => found[1]);

  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
});
