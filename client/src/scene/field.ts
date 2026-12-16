import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector3,
} from "three";
import { growthStage, type GrowthStage, tileCenter } from "../../../shared/field";
import type { Tile } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS, TILE_SIZE } from "../../../shared/tuning";
import type { Models } from "../art/models";
import { hash } from "../art/noise";
import { PALETTE } from "../art/palette";
import { paint, toonMaterial } from "../art/toon";
import { popScale } from "./effects/feel";

const TILE_COUNT = FIELD_COLUMNS * FIELD_ROWS;
const STAGES: readonly GrowthStage[] = [1, 2, 3, 4];
/** Size and height of each stage, so each one is clearly bigger than the last and a ripe carrot pokes out. */
const LOOK: Readonly<Record<GrowthStage, { readonly scale: number; readonly lift: number }>> = {
  1: { scale: 1, lift: 0.04 },
  2: { scale: 2.6, lift: 0.05 },
  3: { scale: 2.1, lift: 0.06 },
  4: { scale: 1.5, lift: 0.26 },
};
/** How quickly soil darkens, per second. */
const SOAK_RATE = 9;
/** Share of the pop to skip when a plant only grew, because it was already there. */
const GROWN_HEAD_START = 0.09;
/** How a crop shivers while something eats it: how far in radians, how fast, and for how long after each bite. */
const SHIVER = { turn: 0.12, rate: 38, seconds: 0.15 } as const;

/** One tile of plowed soil: three rounded ridges with rough, hand-dug edges. */
function furrows(): BufferGeometry {
  const size = TILE_SIZE * 0.95;
  const plane = new PlaneGeometry(size, size, 6, 12).rotateX(-Math.PI / 2);
  const position = plane.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const z = position.getZ(index);
    const edge = Math.max(Math.abs(x), Math.abs(z)) > size / 2 - 0.01;
    const ridge = 0.5 - 0.5 * Math.cos((z / size + 0.5) * Math.PI * 6);
    const rough = hash(index, 7);
    position.setXYZ(index, x + (rough - 0.5) * 0.06, edge ? 0.005 : 0.04 + ridge * 0.085 + rough * 0.02, z + (hash(index, 8) - 0.5) * 0.04);
  }
  const faceted = plane.toNonIndexed();
  faceted.computeVertexNormals();
  const soil = new BufferGeometry();
  soil.setAttribute("position", faceted.getAttribute("position"));
  soil.setAttribute("normal", faceted.getAttribute("normal"));
  paint(soil, 0xffffff);
  // Light alone is too even to show the furrows, so the hollows are painted darker.
  const height = soil.getAttribute("position");
  const shade = soil.getAttribute("color");
  for (let index = 0; index < height.count; index += 1) {
    const value = 0.58 + 0.42 * Math.min(1, height.getY(index) / 0.12);
    shade.setXYZ(index, value, value, value);
  }
  return soil;
}

/** A rounded frame that shows which tile a click will affect. */
function frame(): Mesh {
  const rounded = (half: number, radius: number) =>
    new Shape()
      .moveTo(-half + radius, -half)
      .lineTo(half - radius, -half)
      .quadraticCurveTo(half, -half, half, -half + radius)
      .lineTo(half, half - radius)
      .quadraticCurveTo(half, half, half - radius, half)
      .lineTo(-half + radius, half)
      .quadraticCurveTo(-half, half, -half, half - radius)
      .lineTo(-half, -half + radius)
      .quadraticCurveTo(-half, -half, -half + radius, -half);
  const shape = rounded(TILE_SIZE * 0.5, 0.22);
  shape.holes.push(rounded(TILE_SIZE * 0.5 - 0.07, 0.17));
  const mesh = new Mesh(new ShapeGeometry(shape), new MeshBasicMaterial({ color: PALETTE.cream }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.17;
  return mesh;
}

export function createField(models: Models) {
  const group = new Group();
  const soil = new InstancedMesh(furrows(), toonMaterial(), TILE_COUNT);
  soil.receiveShadow = true;
  const crops = STAGES.map((stage) => {
    const mesh = new InstancedMesh(models.prop(`Carrot_${stage}`), toonMaterial(), TILE_COUNT);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    return { stage, mesh };
  });
  const highlight = frame();
  group.add(soil, ...crops.map(({ mesh }) => mesh), highlight);

  const dry = new Color(PALETTE.soil);
  const wet = new Color(PALETTE.mud);
  const color = new Color();
  const matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);
  const at = new Vector3();
  const scale = new Vector3();
  const lean = new Quaternion();
  const sideways = new Vector3(0, 0, 1);
  let time = 0;
  const tiles = Array.from({ length: TILE_COUNT }, (_, index) => {
    const { x, z } = tileCenter(index);
    soil.setMatrixAt(index, matrix.makeTranslation(x, 0, z));
    soil.setColorAt(index, dry);
    // Each plant stands a little differently, so a row does not look stamped.
    const turn = new Quaternion().setFromAxisAngle(up, hash(index, 5) * Math.PI * 2);
    return { x: x + (hash(index, 3) - 0.5) * 0.16, z: z + (hash(index, 4) - 0.5) * 0.12, turn, wetness: 0, stage: 0, age: 0, shiver: 0 };
  });

  function placeCrop(drawn: (typeof tiles)[number], stage: GrowthStage, index: number): void {
    const { scale: size, lift } = LOOK[stage];
    const { wide, tall } = popScale(drawn.age);
    lean.setFromAxisAngle(sideways, drawn.shiver > 0 ? Math.sin(time * SHIVER.rate) * SHIVER.turn : 0).multiply(drawn.turn);
    matrix.compose(at.set(drawn.x, lift, drawn.z), lean, scale.set(size * wide, size * tall, size * wide));
    crops[stage - 1]?.mesh.setMatrixAt(index, matrix);
  }

  return {
    group,
    /** Something is eating this crop. Call every frame while it lasts. */
    shiver(tile: number): void {
      const drawn = tiles[tile];
      if (drawn) drawn.shiver = SHIVER.seconds;
    },
    update(current: readonly Tile[], highlighted: number | null, seconds: number): void {
      const ease = 1 - Math.exp(-SOAK_RATE * seconds);
      time += seconds;
      const counts: Record<GrowthStage, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      current.forEach((tile, index) => {
        const drawn = tiles[index];
        if (!drawn) return;
        drawn.wetness += (Number(tile.watered) - drawn.wetness) * ease;
        soil.setColorAt(index, color.lerpColors(dry, wet, drawn.wetness));
        if (!tile.crop) {
          drawn.stage = 0;
          return;
        }
        const stage = growthStage(tile);
        if (stage !== drawn.stage) Object.assign(drawn, { stage, age: drawn.stage === 0 ? 0 : GROWN_HEAD_START });
        drawn.age += seconds;
        drawn.shiver -= seconds;
        placeCrop(drawn, stage, counts[stage]);
        counts[stage] += 1;
      });
      if (soil.instanceColor) soil.instanceColor.needsUpdate = true;
      for (const { stage, mesh } of crops) {
        mesh.count = counts[stage];
        mesh.instanceMatrix.needsUpdate = true;
      }
      highlight.visible = highlighted !== null;
      if (highlighted !== null) {
        const { x, z } = tileCenter(highlighted);
        highlight.position.set(x, highlight.position.y, z);
      }
    },
  };
}
