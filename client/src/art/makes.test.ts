import { readFileSync } from "node:fs";
import { Box3, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, test } from "vitest";
import { materialName, meshesIn } from "./models";
import { propColor } from "./palette";

/** PHASE17.md, section 6: each new make of turret is a model of its own on the scarecrow turret's base. */
const MAKES = ["TurretMortar", "TurretBolt", "TurretRattle"] as const;
const SCARECROW = ["TurretBody", "TurretGun", "TurretHead", "TurretEyes"] as const;

let models: ReadonlyMap<string, Object3D> = new Map();
beforeAll(async () => {
  const file = readFileSync(new URL("../../public/assets/models/defense.glb", import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer, "");
  models = new Map(scene.children.map((group) => [group.name, group]));
});

const modelOf = (name: string): Object3D => {
  const model = models.get(name);
  if (!model) throw new Error(`No model called ${name}`);
  return model;
};
const trianglesIn = (name: string): number => meshesIn(modelOf(name)).reduce((sum, { geometry }) => sum + (geometry.index?.count ?? geometry.getAttribute("position").count) / 3, 0);

describe("the three new makes of turret", () => {
  test.each(MAKES)("%s is drawn in the palette's colors", (make) => {
    const meshes = meshesIn(modelOf(make));
    expect(meshes.length).toBeGreaterThan(0);
    for (const mesh of meshes) expect(() => propColor(make, materialName(mesh))).not.toThrow();
  });

  test.each(MAKES)("%s has fewer triangles than what stands on a scarecrow turret's base, because a farm may own dozens", (make) => {
    const scarecrow = SCARECROW.reduce((sum, part) => sum + trianglesIn(part), 0);
    expect(trianglesIn(make)).toBeLessThan(scarecrow);
  });

  test.each(MAKES)("%s stands on the base where the scarecrow's body does: its foot is at its own origin, and it is no wider than a square and a half", (make) => {
    const box = new Box3().setFromObject(modelOf(make));
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.min.y).toBeLessThan(0.1);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(1.2);
  });
});
