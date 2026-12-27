import { type BufferGeometry, Color, Group, Mesh, type Object3D } from "three";
import type { LandId } from "../../../shared/state";
import { ENTRANCES, FENCE_LINE as FENCES, HOME_ONLY, LAND_IDS, type Owned } from "../../../shared/world";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { baked, matrixOf } from "./chunks";
import { createFireflies } from "./effects/fireflies";
import type { Outlined } from "./glow";
import { fencePatches, flowerPatches, SCENES } from "./dressing";
import { join, landPlan, type Plan, ringPlan, zonePlan } from "./land";
import { createLandmarks } from "./landmarks";
import { BELL, BUYING_SECONDS, eased, type Placement, SOLIDS } from "./layout";
import { shakingApart } from "./omens";
import { withNight, withSeeThrough } from "./seeThrough";
import { createWater } from "./water";
import { blow, swayingBaked } from "./wind";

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

/** Every tree there can ever be, for the van's test: none may stand on its road. Wild land has them all. */
export function woods(): readonly Placement[] {
  return Object.entries(landPlan(HOME_ONLY))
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

/** The plants of a plan that shake for the omens, baked by way in. */
type Shaken = (byWay: readonly Plan[]) => Object3D;

/**
 * The whole plan baked into a few meshes per block: one for what stands still, with and without shadows, and one for what sways.
 * Only the home farm has `flowers`: its patches, one kind of flower in one color each. A plan not `chunked` is one block.
 */
function planted(models: Models, plan: Plan, { flowers = false, chunked = true }: { readonly flowers?: boolean; readonly chunked?: boolean } = {}): Object3D[] {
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
    ...(flowers ? flowerPatches(FLOWER_COLORS.length) : []).map((spots, kind) => {
      const model = FLOWER_MODELS[kind] ?? "Flowers";
      return { model: "Flowers", geometry: withPetals(models.prop(model), FLOWER_COLORS[kind] ?? PALETTE.cream), spots };
    }),
  ];
  const kind = (sways: boolean, shadow: boolean) => parts.filter(({ model }) => (SWAYING.has(model) || model === "Flowers") === sways && !NO_SHADOW.has(model) === shadow);
  const swayed = baked([...kind(true, true), ...kind(true, false)], wind, { castShadow: false, chunked });
  swayed.children.forEach((each) => (each.renderOrder = 1));
  const still = withNight(withSeeThrough(toonMaterial()));
  return [baked(kind(false, true), still, { chunked }), baked(kind(false, false), still, { castShadow: false, chunked }), swayed];
}

/** A plan in one group: its still and swaying plants, and those that shake for the omens. */
function grow(models: Models, plan: Plan, shaken: Shaken, options: Parameters<typeof planted>[2] = {}): Group {
  const { still, byWay } = shakingApart(plan);
  return new Group().add(...planted(models, still, options), shaken(byWay));
}

/** One piece of land as it is while wild and as it is once tended, and how far it has gone from one to the other. */
interface Zone {
  readonly id: LandId;
  readonly wild: Group;
  readonly tended: Group;
  /** 0 wild, 1 tended. */
  shown: number;
  owned: boolean;
}

/** A piece of land halfway between wild and tended: the wild plants sink into the ground as the tended ones come up. */
function showZone(zone: Zone): void {
  const tended = eased(zone.shown);
  zone.wild.visible = tended < 1;
  zone.tended.visible = tended > 0;
  zone.wild.scale.y = Math.max(1e-3, 1 - tended);
  zone.tended.scale.y = Math.max(1e-3, tended);
}

export function createScenery(models: Models, shaken: Shaken) {
  const ring = grow(models, join(ringPlan(), fencePatches(), byModel(SCENES)), shaken, { flowers: true });
  const zones: Zone[] = LAND_IDS.map((id) => ({ id, wild: grow(models, zonePlan(id, false), shaken, { chunked: false }), tended: grow(models, zonePlan(id, true), shaken, { chunked: false }), shown: 0, owned: false }));
  zones.forEach(showZone);
  const landmarks = createLandmarks(models);
  const fireflies = createFireflies();
  const shapeOf = (model: string) => (model === "WoodLog" ? mossy(models.prop(model)) : models.prop(model));
  const solids = SOLIDS.map((solid) => placed(new Mesh(shapeOf(solid.model), withNight(solid.whole ? toonMaterial() : withSeeThrough(toonMaterial()))), solid.scale ? { ...solid, size: undefined } : solid));
  const well = solids[SOLIDS.findIndex(({ kind }) => kind === "well")];
  if (!well) throw new Error("The well is missing from the layout");
  well.updateMatrix();
  const pond = SOLIDS.find(({ kind }) => kind === "pond");
  if (!pond?.size) throw new Error("The pond is missing from the layout");
  const water = createWater({ ...pond, size: pond.size });
  const objects: readonly Object3D[] = [
    water.mesh,
    new Group().add(...solids, placed(new Mesh(models.prop("Bell"), toonMaterial()), BELL)),
    landmarks.group,
    ring,
    ...zones.flatMap(({ wild, tended }) => [wild, tended]),
    fireflies.points,
  ];
  return {
    objects,
    well: { geometry: well.geometry, matrix: well.matrix } satisfies Outlined,
    /** Each piece of land wild or tended as it is owned. `instant` skips the wild growth sinking away. */
    setLand(land: Owned, instant: boolean): void {
      for (const zone of zones) {
        zone.owned = land[zone.id];
        if (instant) zone.shown = Number(zone.owned);
        showZone(zone);
      }
      landmarks.setLand(land, instant);
    },
    /** Wind in the grass, the windmill and the barn's doors, land changing hands, and fireflies after dark. */
    update(isNight: boolean, seconds: number): void {
      blow(seconds);
      for (const zone of zones) {
        const goal = Number(zone.owned);
        if (zone.shown === goal) continue;
        zone.shown = Math.min(1, Math.max(0, zone.shown + (Math.sign(goal - zone.shown) * seconds) / BUYING_SECONDS));
        showZone(zone);
      }
      landmarks.update(seconds);
      fireflies.update(isNight, seconds);
      water.tick(seconds);
    },
  };
}
