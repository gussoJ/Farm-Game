import { BatchedMesh, type BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, type Matrix4 } from "three";
import type { DishId } from "../../../shared/state";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { paint, toonMaterial } from "../art/toon";
import { TOY_PIECES } from "../art/toy";
import { wholeMake, wholeTurret } from "./buildPreview";
import { batchable, instancesOf } from "./garden";

/** Small things that move between hands, stoves, board, crate, workbench and van. */
const KINDS = [
  ...(["ChoppedSoup", "ChoppedSauce", "ChoppedPie"] as const),
  ...(["Pot", "WateringCan", "BigWateringCan", "Knife", "SeedBag", "SoupTop", "SauceTop"] as const),
  ...(["Crossbow", "CrossbowII", "CrossbowIII", "CarrotBolt", "Mortar", "MortarII", "MortarIII", "TomatoShot", "WallWhole", "Turret", "SprinklerHead"] as const),
  ...(["Blunderbuss", "BlunderbussII", "BlunderbussIII", "SeedLoad"] as const),
] as const;
/** Newer things, all drawn together in one batch: each kind costs no draw of its own. */
const BATCHED = [
  ...(["DishSoup", "DishSauce", "DishPie", "DishStew", "DishSkillet", "DishFeast", "ChoppedStew", "ChoppedSkillet", "ChoppedFeast", "StewTop", "FeastTop"] as const),
  ...(["DropSlime", "DropFeathers", "DropShell", "GlueTray", "GlueGoo", "ShellWall", "ShellWallCracked", "ShellWallBroken"] as const),
  ...(["FitTwinBolts", "FitBarbed", "FitSticky", "FitTriple", "FitSlugShot", "FitSpringStock", "FitRapid", "FitMarker"] as const),
  ...(["FitWatchman", "FitGrumpy", "FitSlowCooker", "RainBarrel", "Beehives"] as const),
  ...(["BootLight", "BootGrippy", "BootMuddy", "BeltMedic", "BeltAmmo", "BeltChef", "BeltBuilder", "Weeds", "MillBin", "CompostHeap", "CompostBasket"] as const),
  ...(["Stove", "CuttingBoard", "Counter"] as const),
  // The held weapons in the pieces that move when they are fired and loaded.
  ...(["CrossbowFrame", "CrossbowString", "BlunderbussStock", "BlunderbussBarrel"] as const),
  // The other makes of turret in one piece each, as they are carried to where they will stand.
  ...(["MortarTurret", "BoltThrower", "CrowRattle"] as const),
  // The Pink Wobbler, in the pieces it bends by, and the crate with something to wear.
  ...TOY_PIECES,
  "RibbonCrate",
] as const;
export type ItemKind = (typeof KINDS)[number] | (typeof BATCHED)[number];
/** Room for this many batched things at first. */
const START_ROOM = 400;

export const DISH_ITEMS: Readonly<Record<DishId, { readonly chopped: ItemKind; readonly cooked: ItemKind }>> = {
  soup: { chopped: "ChoppedSoup", cooked: "DishSoup" },
  sauce: { chopped: "ChoppedSauce", cooked: "DishSauce" },
  pie: { chopped: "ChoppedPie", cooked: "DishPie" },
  stew: { chopped: "ChoppedStew", cooked: "DishStew" },
  skillet: { chopped: "ChoppedSkillet", cooked: "DishSkillet" },
  feast: { chopped: "ChoppedFeast", cooked: "DishFeast" },
};

/** The surface of what simmers in a pot: eight-sided, like everything else here. */
const surface = (color: number): BufferGeometry => paint(new CylinderGeometry(0.31, 0.31, 0.02, 8).toNonIndexed(), color);
const TOPS: Partial<Record<ItemKind, number>> = { SoupTop: PALETTE.carrot, SauceTop: PALETTE.red, StewTop: PALETTE.wood, FeastTop: PALETTE.gold };
/** Things put together from several models, which no file holds whole. */
const WHOLE: Partial<Record<ItemKind, (models: Models) => BufferGeometry>> = {
  Turret: wholeTurret,
  MortarTurret: (models) => wholeMake(models, "mortar"),
  BoltThrower: (models) => wholeMake(models, "bolt"),
  CrowRattle: (models) => wholeMake(models, "rattle"),
};
function geometryOf(models: Models, kind: ItemKind): BufferGeometry {
  const top = TOPS[kind];
  if (top !== undefined) return surface(top);
  return WHOLE[kind]?.(models) ?? models.prop(kind);
}

/** One draw for every batched kind, refilled each frame like the rest. */
function createBatch(models: Models) {
  const geometries = BATCHED.map((kind) => batchable(geometryOf(models, kind)));
  const vertices = geometries.reduce((sum, each) => sum + each.getAttribute("position").count, 0);
  const indices = geometries.reduce((sum, each) => sum + (each.index?.count ?? 0), 0);
  const mesh = new BatchedMesh(START_ROOM, vertices, indices, toonMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Its bounds would be measured once, before anything stands anywhere; each instance is still culled on its own.
  mesh.frustumCulled = false;
  const ids = new Map<ItemKind, number>(geometries.map((geometry, index) => [BATCHED[index] ?? "Pot", mesh.addGeometry(geometry)]));
  const instances = instancesOf(mesh);
  let used = 0;
  return {
    mesh,
    has: (kind: ItemKind): boolean => ids.has(kind),
    clear(): void {
      instances.hideFrom(0);
      used = 0;
    },
    draw(kind: ItemKind, matrix: Matrix4, tint: Color): void {
      const geometry = ids.get(kind);
      if (geometry === undefined) return;
      const instance = instances.at(used);
      used += 1;
      mesh.setGeometryIdAt(instance, geometry);
      mesh.setMatrixAt(instance, matrix);
      mesh.setColorAt(instance, tint);
      mesh.setVisibleAt(instance, true);
    },
  };
}

/** Most of one kind at once that is not in the batch: every stove, every board and both pairs of hands. Dishes pile up in the crate without end, so they are batched. */
const ROOM = 16;
const PLAIN = new Color(1, 1, 1);

/** Every small item on the farm, drawn with one call per kind. Filled afresh each frame. */
export function createItems(models: Models) {
  const group = new Group();
  const material = toonMaterial();
  const batch = createBatch(models);
  group.add(batch.mesh);
  const meshes = new Map<ItemKind, InstancedMesh>(
    KINDS.map((kind) => {
      const mesh = new InstancedMesh(geometryOf(models, kind), material, ROOM);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.setColorAt(0, PLAIN);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
      return [kind, mesh];
    }),
  );

  return {
    group,
    /** Takes everything away, ready for the next frame. */
    clear(): void {
      for (const mesh of meshes.values()) mesh.count = 0;
      batch.clear();
    },
    draw(kind: ItemKind, matrix: Matrix4, tint: Color = PLAIN): void {
      if (batch.has(kind)) {
        batch.draw(kind, matrix, tint);
        return;
      }
      const mesh = meshes.get(kind);
      if (!mesh || mesh.count === ROOM) return;
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count, tint);
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose(): void {
      material.dispose();
      for (const mesh of meshes.values()) mesh.dispose();
      batch.mesh.dispose();
    },
  };
}

export type Items = ReturnType<typeof createItems>;
