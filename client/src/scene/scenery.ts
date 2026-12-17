import { type BufferGeometry, Color, Group, Mesh, type Object3D } from "three";
import { ENTRANCES, FENCE_LINE as FENCES } from "../../../shared/world";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { copies, matrixOf } from "./chunks";
import { createFireflies } from "./effects/fireflies";
import type { Outlined } from "./glow";
import { landPlan, type Plan, splitRustlers } from "./land";
import { BELL, type Placement, SOLIDS } from "./layout";
import { blow, createWindmill, swaying } from "./wind";

/** The east fence line, where the van's gateway is. Kept for the kitchen's torches and the van's tests. */
export const FENCE_LINE = FENCES.east;
const GATEWAY_WAY = ENTRANCES.find(({ id }) => id === "gateway") ?? { z: 0, width: 0 };
export const GATEWAY = { z: GATEWAY_WAY.z, half: GATEWAY_WAY.width / 2 } as const;
/** Whether the east fence is open here, so the crate can be loaded into the van. */
export const isGateway = (z: number): boolean => Math.abs(z - GATEWAY.z) <= GATEWAY.half;

const FLOWER_COLORS = [PALETTE.blue, PALETTE.cream, PALETTE.gold] as const;
/** Plants that bend in the wind and are too many to give each an outline. */
const SWAYING = new Set(["Grass_Short", "Grass", "Wheat_4", "Corn_4", "Plant_1", "Plant_3"]);
/** Small things whose shadows nobody would miss. */
const NO_SHADOW = new Set(["Grass_Short", "Grass", "Wheat_4", "Plant_1", "Plant_3", "Mushroom_4", "Flowers", "Rock_1", "Rock_2"]);

/** Every tree of the plan, for the van's test: none may stand on its road. */
export function woods(): readonly Placement[] {
  return Object.entries(landPlan())
    .filter(([model]) => /Tree|Willow/.test(model))
    .flatMap(([, spots]) => spots);
}

/** The flower model with its blue petals in another color. */
function withPetals(flower: BufferGeometry, hex: number): BufferGeometry {
  const recolored = flower.clone();
  const colors = recolored.getAttribute("color");
  const { r, g, b } = new Color(hex);
  for (let index = 0; index < colors.count; index += 1) if (colors.getZ(index) > colors.getX(index)) colors.setXYZ(index, r, g, b);
  return recolored;
}

/** Stands something in its place, with shadows. */
function placed(mesh: Mesh, spot: Placement): Mesh {
  mesh.applyMatrix4(matrixOf(mesh.geometry, spot));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** One instanced draw (in blocks) for every model in the plan. */
function planted(models: Models, plan: Plan): Object3D[] {
  const wind = swaying(toonMaterial());
  // Drawn last and left out of the depth buffer, so thousands of blades do not each get an outline.
  wind.depthWrite = false;
  const still = toonMaterial();
  return Object.entries(plan).flatMap(([model, spots]) => {
    const castShadow = !NO_SHADOW.has(model);
    if (model === "Flowers") {
      return FLOWER_COLORS.map((color, kind) => copies(withPetals(models.prop(model), color), spots.filter((_, index) => index % FLOWER_COLORS.length === kind), wind, { castShadow }));
    }
    const group = copies(models.prop(model), spots, SWAYING.has(model) ? wind : still, { castShadow });
    if (SWAYING.has(model)) group.children.forEach((each) => (each.renderOrder = 1));
    return [group];
  });
}

export function createScenery(models: Models) {
  const { rest: still, byWay } = splitRustlers(landPlan());
  const { Windmill: windmills = [], ...rest } = still;
  const windmill = createWindmill(models.prop("Windmill"));
  const [mill] = windmills;
  if (mill) windmill.root.applyMatrix4(matrixOf(models.prop("Windmill"), mill));
  windmill.root.traverse((each) => (each.castShadow = each.receiveShadow = true));
  const fireflies = createFireflies();
  const solids = SOLIDS.map((solid) => placed(new Mesh(models.prop(solid.model), toonMaterial()), solid.scale ? { ...solid, size: undefined } : solid));
  const well = solids[SOLIDS.findIndex(({ kind }) => kind === "well")];
  if (!well) throw new Error("The well is missing from the layout");
  well.updateMatrix();
  const objects: readonly Object3D[] = [
    new Group().add(...solids, placed(new Mesh(models.prop("Bell"), toonMaterial()), BELL)),
    windmill.root,
    ...planted(models, rest),
    fireflies.points,
  ];
  return {
    objects,
    /** The plants around where pests gather, for each way in, drawn by the omens. */
    rustlers: byWay,
    well: { geometry: well.geometry, matrix: well.matrix } satisfies Outlined,
    /** Wind in the grass and the windmill, and fireflies after dark. */
    update(isNight: boolean, seconds: number): void {
      blow(seconds);
      windmill.turn(seconds);
      fireflies.update(isNight, seconds);
    },
  };
}
