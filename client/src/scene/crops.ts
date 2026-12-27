import { DynamicDrawUsage, Group, type InstancedBufferAttribute, InstancedMesh, Matrix4 } from "three";
import type { GrowthStage } from "../../../shared/field";
import type { CropId, Quality } from "../../../shared/state";
import { CROPS, FIELD_COLUMNS, FIELD_ROWS } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { cropMaterial, QUALITY_LOOK, withLooks } from "./cropLook";
import type { Outlined } from "./glow";

const CROP_IDS = Object.keys(CROPS) as readonly CropId[];
const STAGES: readonly GrowthStage[] = [1, 2, 3, 4];
const MODEL: Readonly<Record<CropId, string>> = { carrot: "Carrot", tomato: "Tomato", pumpkin: "Pumpkin", mushroom: "Mushroom" };

interface Look {
  readonly scale: number;
  readonly lift: number;
}

/** Size and height of each stage, so each one is clearly bigger than the last and a ripe carrot pokes out. */
export const LOOK: Readonly<Record<CropId, Readonly<Record<GrowthStage, Look>>>> = {
  carrot: { 1: { scale: 1, lift: 0.04 }, 2: { scale: 3.1, lift: 0.05 }, 3: { scale: 2.3, lift: 0.06 }, 4: { scale: 1.5, lift: 0.26 } },
  tomato: { 1: { scale: 2.5, lift: 0.04 }, 2: { scale: 1.05, lift: 0.04 }, 3: { scale: 0.8, lift: 0.04 }, 4: { scale: 0.88, lift: 0.04 } },
  pumpkin: { 1: { scale: 1.1, lift: 0.04 }, 2: { scale: 1.35, lift: 0.06 }, 3: { scale: 1.15, lift: 0.08 }, 4: { scale: 1.05, lift: 0.09 } },
  mushroom: { 1: { scale: 1.3, lift: 0.04 }, 2: { scale: 1.3, lift: 0.04 }, 3: { scale: 1.25, lift: 0.04 }, 4: { scale: 1.2, lift: 0.04 } },
};

/** Every plant on the field, one draw per kind and stage in use. Filled afresh each frame. */
export function createCrops(models: Models, time: { value: number }) {
  const group = new Group();
  const looks = new Map<InstancedMesh, InstancedBufferAttribute>();
  const meshes = new Map(
    CROP_IDS.flatMap((crop) =>
      STAGES.map((stage) => {
        const shared = withLooks(models.prop(`${MODEL[crop]}_${stage}`), FIELD_COLUMNS * FIELD_ROWS);
        const mesh = new InstancedMesh(shared.geometry, cropMaterial(shared.geometry, time), FIELD_COLUMNS * FIELD_ROWS);
        looks.set(mesh, shared.looks);
        // Mushrooms sit low in the shade of the trees, and their shadows would cost a draw for each stage.
        mesh.castShadow = crop !== "mushroom";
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
    /** `bitten`: how much of it a slug has eaten, from 0 to 1. */
    draw(tile: number, crop: CropId, stage: GrowthStage, matrix: Matrix4, quality: Quality | null, bitten: number): void {
      const mesh = meshes.get(`${crop}${stage}`);
      const look = mesh && looks.get(mesh);
      if (!mesh || !look) return;
      look.setXY(mesh.count, QUALITY_LOOK[quality ?? "normal"], bitten);
      look.needsUpdate = true;
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
      if (stage === 4) plants.set(tile, { geometry: mesh.geometry, matrix: matrix.clone() });
    },
    /** The ripe plant on a tile, for the outline around it. */
    ripeAt: (tile: number): Outlined | null => plants.get(tile) ?? null,
  };
}
