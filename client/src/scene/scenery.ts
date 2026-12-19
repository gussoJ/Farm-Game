import { type BufferGeometry, Color, Group, Mesh, type Object3D } from "three";
import { ENTRANCES, FENCE_LINE as FENCES } from "../../../shared/world";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { baked, matrixOf } from "./chunks";
import { createFireflies } from "./effects/fireflies";
import type { Outlined } from "./glow";
import { fencePatches, flowerPatches, SCENES } from "./dressing";
import { join, landPlan, type Plan, splitRustlers } from "./land";
import { BELL, type Placement, SOLIDS } from "./layout";
import { withNight, withSeeThrough } from "./seeThrough";
import { createWater } from "./water";
import { blow, createWindmill, swayingBaked } from "./wind";

/** The east fence line, where the van's gateway is. Kept for the kitchen's torches and the van's tests. */
export const FENCE_LINE = FENCES.east;
const GATEWAY_WAY = ENTRANCES.find(({ id }) => id === "gate") ?? { z: 0, width: 0 };
export const GATEWAY = { z: GATEWAY_WAY.z, half: GATEWAY_WAY.width / 2 } as const;
/** Whether the east fence is open here, so the crate can be loaded into the van. */
export const isGateway = (z: number): boolean => Math.abs(z - GATEWAY.z) <= GATEWAY.half;

const FLOWER_COLORS = [PALETTE.blue, PALETTE.cream, PALETTE.gold] as const;
/** How much bluer than red a petal is, so dark green stems are left alone. */
const PETAL_BLUE = 0.25;
/** The flower models, one to each color, so the patches differ in shape as well. */
const FLOWER_MODELS = ["Flower_3", "Flowers", "Flower_4"] as const;
/** Plants that bend in the wind and are too many to give each an outline. */
const SWAYING = new Set(["Grass_Short", "Grass", "Wheat_4", "Corn_4", "Plant_1", "Plant_3"]);
/** How much a face must look up to carry moss, and how green the moss makes it. */
const MOSS_FACING = 0.6;
const MOSS_SHARE = 0.55;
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
  for (let index = 0; index < colors.count; index += 1) if (colors.getZ(index) > colors.getX(index) + PETAL_BLUE) colors.setXYZ(index, r, g, b);
  return recolored;
}

/** Moss on the faces that look up, so the log reads as old bark and not new timber. */
function mossy(log: BufferGeometry): BufferGeometry {
  const grown = log.clone();
  const colors = grown.getAttribute("color");
  const normals = grown.getAttribute("normal");
  const moss = new Color(PALETTE.pine);
  const bark = new Color();
  for (let index = 0; index < colors.count; index += 1) {
    if (normals.getY(index) < MOSS_FACING) continue;
    bark.fromBufferAttribute(colors, index).lerp(moss, MOSS_SHARE);
    colors.setXYZ(index, bark.r, bark.g, bark.b);
  }
  return grown;
}

/** Placements grouped by model, as a plan. */
function byModel(props: readonly (Placement & { readonly model: string })[]): Plan {
  return Object.fromEntries([...new Set(props.map(({ model }) => model))].map((model) => [model, props.filter((each) => each.model === model)]));
}

/** Stands something in its place, with shadows. */
function placed(mesh: Mesh, spot: Placement): Mesh {
  mesh.applyMatrix4(matrixOf(mesh.geometry, spot));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The whole plan baked into a few meshes per block: one for what stands still, with and without shadows, and one for what sways. */
function planted(models: Models, plan: Plan): Object3D[] {
  const wind = withNight(swayingBaked(toonMaterial()));
  // Drawn last and left out of the depth buffer, so thousands of blades do not each get an outline.
  wind.depthWrite = false;
  const parts = [
    ...Object.entries(plan).flatMap(([model, spots]) =>
      model === "Flowers"
        ? FLOWER_COLORS.map((color, kind) => ({ model, geometry: withPetals(models.prop(model), color), spots: spots.filter((_, index) => index % FLOWER_COLORS.length === kind) }))
        : [{ model, geometry: models.prop(model), spots }],
    ),
    // Inside the fence, each patch is one kind of flower in one color.
    ...flowerPatches(FLOWER_COLORS.length).map((spots, kind) => {
      const model = FLOWER_MODELS[kind] ?? "Flowers";
      return { model: "Flowers", geometry: withPetals(models.prop(model), FLOWER_COLORS[kind] ?? PALETTE.cream), spots };
    }),
  ];
  const kind = (sways: boolean, shadow: boolean) => parts.filter(({ model }) => (SWAYING.has(model) || model === "Flowers") === sways && !NO_SHADOW.has(model) === shadow);
  const swayed = baked([...kind(true, true), ...kind(true, false)], wind, { castShadow: false });
  swayed.children.forEach((each) => (each.renderOrder = 1));
  const still = withNight(withSeeThrough(toonMaterial()));
  return [baked(kind(false, true), still), baked(kind(false, false), still, { castShadow: false }), swayed];
}

export function createScenery(models: Models) {
  const { rest: still, byWay } = splitRustlers(landPlan());
  const { Windmill: windmills = [], ...rest } = join(still, fencePatches(), byModel(SCENES));
  const windmill = createWindmill(models.prop("Windmill"));
  const [mill] = windmills;
  if (mill) windmill.root.applyMatrix4(matrixOf(models.prop("Windmill"), mill));
  windmill.root.traverse((each) => (each.castShadow = each.receiveShadow = true));
  const fireflies = createFireflies();
  const shapeOf = (model: string) => (model === "WoodLog" ? mossy(models.prop(model)) : models.prop(model));
  const solids = SOLIDS.map((solid) => placed(new Mesh(shapeOf(solid.model), withNight(withSeeThrough(toonMaterial()))), solid.scale ? { ...solid, size: undefined } : solid));
  const well = solids[SOLIDS.findIndex(({ kind }) => kind === "well")];
  if (!well) throw new Error("The well is missing from the layout");
  well.updateMatrix();
  const pond = SOLIDS.find(({ kind }) => kind === "pond");
  if (!pond?.size) throw new Error("The pond is missing from the layout");
  const water = createWater({ ...pond, size: pond.size });
  const objects: readonly Object3D[] = [
    water.mesh,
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
      water.tick(seconds);
    },
  };
}
