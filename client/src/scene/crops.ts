import { DynamicDrawUsage, Group, InstancedMesh, Matrix4 } from "three";
import type { GrowthStage } from "../../../shared/field";
import type { CropId } from "../../../shared/state";
import { CROPS, FIELD_COLUMNS, FIELD_ROWS } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { toonMaterial } from "../art/toon";
import type { Outlined } from "./glow";

const CROP_IDS = Object.keys(CROPS) as readonly CropId[];
const STAGES: readonly GrowthStage[] = [1, 2, 3, 4];
// shortcut: mushrooms grow as small pumpkins until p3-models draws them.
const MODEL: Readonly<Record<CropId, string>> = { carrot: "Carrot", tomato: "Tomato", pumpkin: "Pumpkin", mushroom: "Pumpkin" };

interface Look {
  readonly scale: number;
  readonly lift: number;
}

/** Size and height of each stage, so each one is clearly bigger than the last and a ripe carrot pokes out. */
export const LOOK: Readonly<Record<CropId, Readonly<Record<GrowthStage, Look>>>> = {
  carrot: { 1: { scale: 1, lift: 0.04 }, 2: { scale: 3.1, lift: 0.05 }, 3: { scale: 2.3, lift: 0.06 }, 4: { scale: 1.5, lift: 0.26 } },
  tomato: { 1: { scale: 2.5, lift: 0.04 }, 2: { scale: 1.05, lift: 0.04 }, 3: { scale: 0.8, lift: 0.04 }, 4: { scale: 0.88, lift: 0.04 } },
  pumpkin: { 1: { scale: 1.1, lift: 0.04 }, 2: { scale: 1.35, lift: 0.06 }, 3: { scale: 1.15, lift: 0.08 }, 4: { scale: 1.05, lift: 0.09 } },
  mushroom: { 1: { scale: 0.5, lift: 0.04 }, 2: { scale: 0.6, lift: 0.04 }, 3: { scale: 0.6, lift: 0.04 }, 4: { scale: 0.55, lift: 0.04 } },
};

/** Every plant on the field, one draw per kind and stage in use. Filled afresh each frame. */
export function createCrops(models: Models) {
  const group = new Group();
  const meshes = new Map(
    CROP_IDS.flatMap((crop) =>
      STAGES.map((stage) => {
        const mesh = new InstancedMesh(models.prop(`${MODEL[crop]}_${stage}`), toonMaterial(), FIELD_COLUMNS * FIELD_ROWS);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.count = 0;
        group.add(mesh);
        return [`${crop}${stage}`, mesh] as const;
      }),
    ),
  );
  /** Which tile each plant of the last frame stands on. */
  let plants = new Map<number, Outlined>();

  return {
    group,
    clear(): void {
      for (const mesh of meshes.values()) mesh.count = 0;
      plants = new Map();
    },
    draw(tile: number, crop: CropId, stage: GrowthStage, matrix: Matrix4): void {
      const mesh = meshes.get(`${crop}${stage}`);
      if (!mesh) return;
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
      if (stage === 4) plants.set(tile, { geometry: mesh.geometry, matrix: matrix.clone() });
    },
    /** The ripe plant on a tile, for the outline around it. */
    ripeAt: (tile: number): Outlined | null => plants.get(tile) ?? null,
  };
}
