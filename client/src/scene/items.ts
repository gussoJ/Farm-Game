import { type BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, type Matrix4 } from "three";
import type { DishId } from "../../../shared/state";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { paint, toonMaterial } from "../art/toon";
import { wholeTurret } from "./buildPreview";

/** Small things that move between hands, stoves, board, crate, workbench and van. */
const KINDS = [
  ...(["DishSoup", "DishSauce", "DishPie", "ChoppedSoup", "ChoppedSauce", "ChoppedPie"] as const),
  ...(["Pot", "WateringCan", "BigWateringCan", "Knife", "SeedBag", "SoupTop", "SauceTop"] as const),
  ...(["Crossbow", "CrossbowII", "CrossbowIII", "CarrotBolt", "Mortar", "MortarII", "MortarIII", "TomatoShot", "WallWhole", "Turret", "SprinklerHead"] as const),
  ...(["Blunderbuss", "BlunderbussII", "BlunderbussIII", "SeedLoad"] as const),
] as const;
export type ItemKind = (typeof KINDS)[number];

export const DISH_ITEMS: Readonly<Record<DishId, { readonly chopped: ItemKind; readonly cooked: ItemKind }>> = {
  soup: { chopped: "ChoppedSoup", cooked: "DishSoup" },
  sauce: { chopped: "ChoppedSauce", cooked: "DishSauce" },
  pie: { chopped: "ChoppedPie", cooked: "DishPie" },
  // shortcut: phase 4 dishes look like the nearest old one until p3-models draws them.
  stew: { chopped: "ChoppedSoup", cooked: "DishSoup" },
  skillet: { chopped: "ChoppedPie", cooked: "DishPie" },
  feast: { chopped: "ChoppedPie", cooked: "DishPie" },
};

/** The surface of what simmers in a pot: eight-sided, like everything else here. */
const surface = (color: number): BufferGeometry => paint(new CylinderGeometry(0.31, 0.31, 0.02, 8).toNonIndexed(), color);
const geometryOf = (models: Models, kind: ItemKind): BufferGeometry =>
  kind === "SoupTop" ? surface(PALETTE.carrot) : kind === "SauceTop" ? surface(PALETTE.red) : kind === "Turret" ? wholeTurret(models) : models.prop(kind);

/** Most of one kind at once: a full crate, both stoves and both pairs of hands. */
const ROOM = 16;
const PLAIN = new Color(1, 1, 1);

/** Every small item on the farm, drawn with one call per kind. Filled afresh each frame. */
export function createItems(models: Models) {
  const group = new Group();
  const material = toonMaterial();
  const meshes = new Map(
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
    },
    draw(kind: ItemKind, matrix: Matrix4, tint: Color = PLAIN): void {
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
    },
  };
}

export type Items = ReturnType<typeof createItems>;
