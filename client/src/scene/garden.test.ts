import { type BatchedMesh, BufferGeometry, Color, Float32BufferAttribute, type InstancedMesh, Matrix4, Vector3 } from "three";
import { expect, test } from "vitest";
import { squareCenter, tileCenter } from "../../../shared/field";
import { EMPTY_TILE, type Find, type Point, type Thorn, type Tile } from "../../../shared/state";
import { COMPOST_HEAP, DEFENSES, TILE_COUNT } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { createGarden, type GardenState } from "./garden";
import { createItems } from "./items";

const PRICKS = DEFENSES.thornbush.uses;
const BASKETS = 4;

function aTriangle(): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const name of ["position", "normal", "color"]) geometry.setAttribute(name, new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  return geometry;
}
const models = { prop: aTriangle } as unknown as Models;
const quiet = { steam: () => undefined, glint: () => undefined, scent: () => undefined, landed: () => undefined, flying: () => undefined };

const bushes = (count: number): readonly Thorn[] => Array.from({ length: count }, (_, square) => ({ id: square + 1, square, grown: DEFENSES.thornbush.days, uses: PRICKS }));
const guards: readonly Tile[] = Array.from({ length: TILE_COUNT }, () => ({ ...EMPTY_TILE, grown: DEFENSES.puffball.days, guard: { kind: "puffball", uses: 1 } }));
const finds: readonly Find[] = [1, 2, 3].map((id) => ({ id, kind: "crate", crop: "carrot", x: id, z: -20 }));
const full: GardenState = { tiles: guards, thorns: bushes(150), finds, compost: BASKETS, enemies: [] };

/** Where everything in the batch that shows stands. */
function shownIn(mesh: BatchedMesh): readonly Point[] {
  const matrix = new Matrix4();
  const at = new Vector3();
  return Array.from({ length: mesh.instanceCount }, (_, id) => id)
    .filter((id) => mesh.getVisibleAt(id))
    .map((id) => {
      const { x, z } = at.setFromMatrixPosition(mesh.getMatrixAt(id, matrix));
      return { x, z };
    });
}
const standsAt = (shown: readonly Point[], { x, z }: Point): boolean => shown.some((each) => Math.abs(each.x - x) < 1e-3 && Math.abs(each.z - z) < 1e-3);

test("a farm with 150 grown thornbushes and a full field of guards shows every one, and the heap, its baskets and the finds", () => {
  const garden = createGarden(models, quiet);

  garden.update(full, 0.016);
  const shown = shownIn(garden.mesh);

  expect(shown).toHaveLength(150 * (1 + PRICKS) + TILE_COUNT + 1 + BASKETS + finds.length);
  expect(full.thorns.filter(({ square }) => !standsAt(shown, squareCenter(square)))).toEqual([]);
  expect(guards.filter((_, tile) => !standsAt(shown, tileCenter(tile)))).toEqual([]);
  expect(standsAt(shown, COMPOST_HEAP)).toBe(true);
  expect(finds.filter((find) => !standsAt(shown, find))).toEqual([]);
});

test("what is gone from the garden no longer shows, also after the batch has grown", () => {
  const garden = createGarden(models, quiet);

  garden.update(full, 0.016);
  garden.update({ ...full, tiles: [], thorns: bushes(1), finds: [], compost: 0 }, 0.016);

  expect(shownIn(garden.mesh)).toHaveLength(1 + PRICKS + 1);
});

test("a farm with 300 glue traps shows each tray and its glue in the right color", () => {
  const items = createItems(models);
  const batch = items.group.children.find((each): each is BatchedMesh => "isBatchedMesh" in each);
  const tint = new Color(1.5, 1.5, 1.5);
  if (!batch) throw new Error("The items have no batch");

  for (let trap = 0; trap < 300; trap += 1) {
    items.draw("GlueTray", new Matrix4().setPosition(trap, 0, 0));
    items.draw("GlueGoo", new Matrix4().setPosition(trap, 0, 1), tint);
  }

  expect(shownIn(batch)).toHaveLength(600);
  // Glue drawn before the batch grew keeps its tint, as glue drawn after it has.
  expect(batch.getColorAt(1, new Color())).toEqual(tint);
  expect(batch.getColorAt(599, new Color())).toEqual(tint);
  items.clear();
  expect(shownIn(batch)).toHaveLength(0);
});

test("forty pies at once are all drawn: a full crate, the stoves and both pairs of hands", () => {
  const items = createItems(models);
  for (let pie = 0; pie < 40; pie += 1) items.draw("DishPie", new Matrix4().setPosition(pie, 0, 0));
  const drawn = items.group.children.reduce((sum, each) => sum + ("isBatchedMesh" in each ? shownIn(each as BatchedMesh).length : "isInstancedMesh" in each ? (each as InstancedMesh).count : 0), 0);
  expect(drawn).toBe(40);
});

test("a thrown mushroom is drawn on its way and gets its line only once it lies there", () => {
  const garden = createGarden(models, quiet);
  const thrown: Find = { id: 9, kind: "mushrooms", crop: "carrot", x: 4, z: 8, lands: 50 };
  const state: GardenState = { tiles: [], thorns: [], finds: [thrown], compost: 0, enemies: [] };
  garden.tossed({ x: 0, z: 8 }, thrown);

  garden.update(state, 0.1);
  expect(standsAt(shownIn(garden.mesh), thrown)).toBe(false);
  expect(garden.outlineAt(thrown)).toBeNull();

  garden.update(state, 1);
  expect(standsAt(shownIn(garden.mesh), thrown)).toBe(true);
  expect(garden.outlineAt(thrown)).not.toBeNull();
});
