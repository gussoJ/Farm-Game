import { expect, test } from "vitest";
import { BOLT_THROWER, CROW_RATTLE, MORTAR_TURRET, TURRET } from "../../../shared/tuning";
import { RING_REACH, reachOf } from "./buildPreview";

test("while a turret is placed, a ring shows how far its make reaches; the mortar turret's has the hole it cannot aim into", () => {
  expect(reachOf("turret")).toEqual({ outer: TURRET.range, hole: 0 });
  expect(reachOf("mortarTurret")).toEqual({ outer: MORTAR_TURRET.range, hole: MORTAR_TURRET.nearest });
  expect(reachOf("boltThrower")).toEqual({ outer: BOLT_THROWER.range, hole: 0 });
  expect(reachOf("crowRattle")).toEqual({ outer: CROW_RATTLE.range, hole: 0 });
});

test("nothing else that is built has a reach to show as a ring", () => {
  for (const item of ["wall", "sprinkler", "glueTrap", "shellWall", "thornbush"] as const) expect(reachOf(item)).toBeNull();
});

test("the ring's mark is wide enough for the make that reaches furthest", () => {
  for (const item of ["turret", "mortarTurret", "boltThrower", "crowRattle"] as const) expect(RING_REACH).toBeGreaterThan(reachOf(item)?.outer ?? 0);
});
