import { type BufferGeometry, Color, Euler, InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from "three";
import { FARM_HALF_SIZE, KITCHEN, WELL, WORKBENCH } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { hash } from "../art/noise";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { createFireflies } from "./effects/fireflies";
import { BARN_DOOR, distanceToPath, isOnField } from "./ground";
import type { Outlined } from "./glow";
import { distanceToRoad, roadAt } from "./road";
import { blow, createWindmill, swaying } from "./wind";

interface Placement {
  readonly x: number;
  readonly z: number;
  readonly turn?: number;
  readonly scale?: number;
  readonly stretch?: number;
}

const FENCE_LENGTH = 5.89;
export const FENCE_LINE = FARM_HALF_SIZE + 0.7;
const FENCES_PER_SIDE = 5;
/** Half the width of the opening beside the pickup crate, in meters. It takes out half of two fence sections. */
const GATEWAY_HALF = (FENCE_LINE * 2) / FENCES_PER_SIDE / 2;
const GATEWAY_Z = -FENCE_LINE + GATEWAY_HALF * 2;
export const GATEWAY = { z: GATEWAY_Z, half: GATEWAY_HALF } as const;
/** Trees, bushes and rocks keep this far from the middle of the van's road, in meters. */
const ROAD_CLEARANCE = { tree: 3.6, low: 2.7, grass: 1.9 } as const;
/** The shares of the road that can be seen from inside the fence. */
const ROAD_IN_VIEW = [0.25, 0.75] as const;

/** Whether the right-hand fence is open here, so the crate can be loaded into the van. */
export const isGateway = (z: number): boolean => Math.abs(z - GATEWAY_Z) <= GATEWAY_HALF;
const GRASS_COUNT = 900;
const FLOWER_COUNT = 90;
const FLOWER_COLORS = [PALETTE.blue, PALETTE.cream, PALETTE.gold] as const;

/** The flower model with its blue petals in another color. */
function withPetals(flower: BufferGeometry, hex: number): BufferGeometry {
  const recolored = flower.clone();
  const colors = recolored.getAttribute("color");
  const { r, g, b } = new Color(hex);
  for (let index = 0; index < colors.count; index += 1) if (colors.getZ(index) > colors.getX(index)) colors.setXYZ(index, r, g, b);
  return recolored;
}

/** Many copies of one model in a single draw. */
function copies(geometry: BufferGeometry, places: readonly Placement[], castShadow: boolean): InstancedMesh {
  const mesh = new InstancedMesh(geometry, toonMaterial(), places.length);
  places.forEach(({ x, z, turn = 0, scale = 1, stretch = 1 }, index) => {
    mesh.setMatrixAt(
      index,
      new Matrix4().compose(
        new Vector3(x, 0, z),
        new Quaternion().setFromEuler(new Euler(0, turn, 0)),
        new Vector3(scale * stretch, scale, scale),
      ),
    );
  });
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function fences(): Placement[] {
  const length = (FENCE_LINE * 2) / FENCES_PER_SIDE;
  return Array.from({ length: FENCES_PER_SIDE }, (_, index) => (index + 0.5) * length - FENCE_LINE).flatMap((along) => {
    const stretch = length / FENCE_LENGTH;
    const beside = [-length / 4, length / 4].map((step) => along + step);
    const right: Placement[] = beside.some(isGateway)
      ? beside.filter((z) => !isGateway(z)).map((z) => ({ x: FENCE_LINE, z, turn: Math.PI / 2, stretch: stretch / 2 }))
      : [{ x: FENCE_LINE, z: along, turn: Math.PI / 2, stretch }];
    const sides: Placement[] = [
      { x: along, z: FENCE_LINE, stretch },
      { x: -FENCE_LINE, z: along, turn: Math.PI / 2, stretch },
      ...right,
    ];
    // The back fence is open where the path leads to the barn.
    return Math.abs(along - BARN_DOOR.x) < length / 2 ? sides : [...sides, { x: along, z: -FENCE_LINE, stretch }];
  });
}

/** A ring of woods around the farm. Kept off the near side, where trees would block the view. */
export function woods(): readonly Placement[] {
  const ring = Array.from({ length: 150 }, (_, index): Placement => {
    const angle = hash(index, 1) * Math.PI * 2;
    const distance = 17.5 + hash(index, 2) * 17;
    return {
      x: Math.cos(angle) * distance * 1.15,
      z: Math.sin(angle) * distance,
      turn: hash(index, 3) * Math.PI * 2,
      scale: 1.15 + hash(index, 4) * 0.6,
    };
  }).filter(({ x, z }) => {
    const blocksView = z > 6 && Math.abs(x) < 22;
    const nearBarn = z < -12 && x > -1 && x < 17 && z > -24;
    const nearWindmill = Math.hypot(x + 11, z + 18) < 4;
    const insideFence = Math.abs(x) < FENCE_LINE + 2 && Math.abs(z) < FENCE_LINE + 2;
    return !blocksView && !nearBarn && !nearWindmill && !insideFence;
  });
  return [...ring, ...besideRoad(26, 100, ROAD_CLEARANCE.tree, 8)].filter((tree) => distanceToRoad(tree) > ROAD_CLEARANCE.tree);
}

/** Scattered spots along the near part of the van's road, outside the fence, at most `reach` meters from its middle. */
function besideRoad(count: number, seed: number, clearance: number, reach: number): Placement[] {
  return Array.from({ length: count }, (_, index): Placement => {
    const { x, z, heading } = roadAt(ROAD_IN_VIEW[0] + hash(index, seed) * (ROAD_IN_VIEW[1] - ROAD_IN_VIEW[0]));
    const out = (clearance + hash(index, seed + 1) * (reach - clearance)) * (hash(index, seed + 2) < 0.3 ? -1 : 1);
    return { x: x + Math.cos(heading) * out, z: z - Math.sin(heading) * out, turn: hash(index, seed + 3) * Math.PI * 2, scale: 0.75 + hash(index, seed + 4) * 0.6 };
  }).filter((spot) => spot.x > FENCE_LINE + 1.5 && distanceToRoad(spot) > clearance);
}

const isOutside = ({ x, z }: Placement): boolean => Math.max(Math.abs(x), Math.abs(z)) > FENCE_LINE + 0.8;

/** Behind and between the counter and the crate, where the ground is trodden. */
const isInKitchen = ({ x, z }: Placement): boolean => x > 1.8 && x < KITCHEN.crate.x + 1 && z > -9.6 && z < -6;

/** Under and around the workbench, where people stand all evening. */
const isAtWorkbench = ({ x, z }: Placement): boolean => Math.abs(x - WORKBENCH.x) < 1.9 && Math.abs(z - WORKBENCH.z - 0.3) < 1.4;

/** The open barn has a wooden floor, and nothing grows through that. */
const isInBarn = ({ x, z }: Placement): boolean => Math.abs(x - BARN_DOOR.x) < 3.2 && z < -13 && z > -19.8;

/** Scattered spots that keep clear of soil and paths. */
function scatter(count: number, seed: number, reach: number, clearance: number): Placement[] {
  return Array.from({ length: count }, (_, index): Placement => ({
    x: (hash(index, seed) * 2 - 1) * reach,
    z: (hash(index, seed + 1) * 2 - 1) * reach,
    turn: hash(index, seed + 2) * Math.PI * 2,
    scale: 0.6 + hash(index, seed + 3) * 0.5,
  })).filter((spot) => !isOnField(spot, 0.5) && distanceToPath(spot) > clearance && distanceToRoad(spot) > ROAD_CLEARANCE.low && !isInKitchen(spot) && !isAtWorkbench(spot) && !isInBarn(spot) && Math.hypot(spot.x - WELL.x, spot.z - WELL.z) > 1.4);
}

/** Stands something in its place, with shadows. */
function placed(root: Object3D, x: number, z: number, turn: number): Object3D {
  root.position.set(x, 0, z);
  root.rotation.y = turn;
  root.traverse((each) => {
    each.castShadow = true;
    each.receiveShadow = true;
  });
  return root;
}

export function createScenery(models: Models) {
  const single = (name: string, x: number, z: number, turn = 0) =>
    placed(new Mesh(models.prop(name), toonMaterial()), x, z, turn);
  const windmill = createWindmill(models.prop("Windmill"));
  const fireflies = createFireflies();
  const trees = ["CommonTree_1", "CommonTree_2", "CommonTree_3", "BirchTree_2", "PineTree_2"];
  const forest = woods();
  const grass = copies(models.prop("Grass_Short"), [...scatter(GRASS_COUNT, 20, 16.5, 0.95), ...besideRoad(320, 110, ROAD_CLEARANCE.grass, 10)], false);
  // Drawn last and left out of the depth buffer, so hundreds of blades do not each get an outline.
  grass.material = swaying(toonMaterial());
  grass.material.depthWrite = false;
  grass.renderOrder = 1;
  const flowerBeds = [...scatter(FLOWER_COUNT, 80, 16, 1), ...besideRoad(30, 140, ROAD_CLEARANCE.grass, 8)].map((spot) => ({ ...spot, scale: (spot.scale ?? 1) * 0.62 }));
  const petals = swaying(toonMaterial());
  const flowers = FLOWER_COLORS.map((color, kind) => {
    const mesh = copies(withPetals(models.prop("Flowers"), color), flowerBeds.filter((_, index) => index % FLOWER_COLORS.length === kind), false);
    mesh.material = petals;
    return mesh;
  });

  const edge = FENCE_LINE + 1.6;
  const hedge = Array.from({ length: 26 }, (_, index): Placement => {
    const along = (hash(index, 40) * 2 - 1) * (FENCE_LINE + 2);
    const side = index % 3;
    const out = edge + hash(index, 41) * 1.4;
    const spot = side === 0 ? { x: -out, z: along } : side === 1 ? { x: out, z: along } : { x: along, z: -out };
    return { ...spot, turn: hash(index, 42) * 6, scale: 0.8 + hash(index, 43) * 0.5 };
  }).filter((spot) => !(spot.z < -FENCE_LINE && Math.abs(spot.x - BARN_DOOR.x) < 4.5) && distanceToRoad(spot) > ROAD_CLEARANCE.low);

  const bushes = [...hedge, ...besideRoad(26, 120, ROAD_CLEARANCE.low, 9)];

  const well = new Mesh(models.prop("Well"), toonMaterial());
  placed(well, WELL.x, WELL.z, 0.5).updateMatrix();
  const objects: readonly Object3D[] = [
    well,
    single("OpenBarn", BARN_DOOR.x, -16.4, 0),
    single("Silo", 12, -17.5, 0.4),
    placed(windmill.root, -11, -18, 0.5),
    // Solid things stay outside the fence, because nothing inside it stops a player except the well.
    single("WoodLog", -15.4, 7.6, 0.5),
    single("TreeStump", 15.4, 8.8, 0.4),
    copies(models.prop("Fence"), fences(), true),
    ...trees.map((name, kind) => copies(models.prop(name), forest.filter((_, index) => index % trees.length === kind), true)),
    copies(models.prop("Bush_1"), bushes.filter((_, index) => index % 2 === 0), true),
    copies(models.prop("Bush_2"), bushes.filter((_, index) => index % 2 === 1), true),
    copies(models.prop("Rock_2"), [...scatter(60, 60, 17.5, 1.3).filter(isOutside), ...besideRoad(16, 130, ROAD_CLEARANCE.low, 8)], true),
    copies(models.prop("Rock_Moss_4"), [{ x: 15.2, z: 3.4, turn: 1 }, { x: -15, z: -4.2, turn: 2.2 }], true),
    ...flowers,
    grass,
    fireflies.points,
  ];
  return {
    objects,
    well: { geometry: well.geometry, matrix: well.matrix } satisfies Outlined,
    /** Wind in the grass and the windmill, and fireflies after dark. */
    update(isNight: boolean, seconds: number): void {
      blow(seconds);
      windmill.turn(seconds);
      fireflies.update(isNight, seconds);
    },
  };
}
