import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("no two elements of the page share an id, so the code never finds the wrong one", () => {
  const ids = [...readFileSync("client/index.html", "utf8").matchAll(/\sid="([^"]+)"/g)].map((found) => found[1]);

  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
});

test("every tab opens a panel that is on the page", () => {
  const html = readFileSync("client/index.html", "utf8");
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((found) => found[1]));
  const panels = [...html.matchAll(/role="tab"[^>]*aria-controls="([^"]+)"/g)].map((found) => found[1]);

  expect(panels.filter((panel) => !ids.has(panel))).toEqual([]);
});

test("what a new pest does stands in the corner under the partner's sign, never on the farm over the pest", () => {
  const [, corner = ""] = /<div id="left">(.*?)<div id="overhead">/s.exec(readFileSync("client/index.html", "utf8")) ?? [];

  expect(corner.indexOf('id="meeting"')).toBeGreaterThan(corner.indexOf('id="farm"'));
});

test("the notice board's pages are today, the book, the tips already read and the mirror", () => {
  const [, pages = ""] = /id="board-pages"[^>]*>(.*?)<\/div>/s.exec(readFileSync("client/index.html", "utf8")) ?? [];

  expect([...pages.matchAll(/<button[^>]*>([^<]+)</g)].map((found) => found[1])).toEqual(["Today", "Book", "Tips", "Mirror"]);
});
