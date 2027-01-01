import {
  BufferGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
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
import { type CropId, EMPTY_TILE, type Point, type Quality, type Tile } from "../../../shared/state";
import { FIELD_COLUMNS, FIELD_ROWS, TILE_SIZE } from "../../../shared/tuning";
import { HOME_ONLY, isTileOpen, type Owned } from "../../../shared/world";
import type { Models } from "../art/models";
import { hash } from "../art/noise";
import { PALETTE } from "../art/palette";
import { paint } from "../art/toon";
import { QUALITY_SIZE } from "./cropLook";
import { createCrops, LOOK } from "./crops";
import { popScale } from "./effects/feel";
import { soilColor, soilMaterial } from "./soilLook";

const TILE_COUNT = FIELD_COLUMNS * FIELD_ROWS;
/** How quickly soil darkens, per second. */
const SOAK_RATE = 9;
/** How quickly soil changes from one level to the next, and compost fades in, per second. */
const SOIL_RATE = 2.5;
/** Share of the pop to skip when a plant only grew, because it was already there. */
const GROWN_HEAD_START = 0.09;
/** How a crop shivers while something eats it: how far in radians, how fast, and for how long after each bite. */
const SHIVER = { turn: 0.12, rate: 38, seconds: 0.15 } as const;
/** How far a crop ducks that stands before something to be seen, as a share of its height, and how quickly, per second. */
const DUCK = { share: 0.65, rate: 14 } as const;
/** Sparks a second off a golden crop. */
const GOLDEN_SPARKS = 2.2;
/** How quickly a plot's soil comes up once its land is bought or its weeds are cleared, per second. */
const RISE_RATE = 3;
/** Seconds a crop takes to look whole again once nothing eats it, as the meal stays with the slug. */
const BITE_FADE_SECONDS = 1;

/** How eaten a crop looks: what the slug on it has eaten, or `eaten` null and fading back to whole. */
export function bittenNow(bitten: number, eaten: number | null, seconds: number): number {
  return eaten === null ? Math.max(0, bitten - seconds / BITE_FADE_SECONDS) : Math.max(bitten, Math.min(1, eaten));
}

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

/** `sparkle` puts a spark at a golden crop. */
export function createField(models: Models, sparkle: (at: Point) => void) {
  const group = new Group();
  const soilTime = { value: 0 };
  const soil = new InstancedMesh(furrows(), soilMaterial(soilTime), TILE_COUNT);
  const ground = new InstancedBufferAttribute(new Float32Array(TILE_COUNT * 4), 4);
  soil.geometry.setAttribute("_ground", ground);
  soil.receiveShadow = true;
  const crops = createCrops(models, soilTime);
  const highlight = frame();
  group.add(soil, crops.group, highlight);

  const color = new Color();
  const matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);
  const at = new Vector3();
  const scale = new Vector3();
  const lean = new Quaternion();
  const sideways = new Vector3(0, 0, 1);
  let time = 0;
  let frameSeconds = 0;
  const tiles = Array.from({ length: TILE_COUNT }, (_, index) => {
    const { x, z } = tileCenter(index);
    soil.setMatrixAt(index, matrix.makeTranslation(x, 0, z));
    soil.setColorAt(index, soilColor(EMPTY_TILE.soil, 0, new Color()));
    ground.setXYZW(index, EMPTY_TILE.soil, 0, 0, hash(index, 11));
    // Each plant stands a little differently, so a row does not look stamped.
    const turn = new Quaternion().setFromAxisAngle(up, hash(index, 5) * Math.PI * 2);
    // `shown`: how far the soil is up, from 0 (not drawn: land not owned, or still overgrown) to 1; below 0 until first drawn.
    return { x: x + (hash(index, 3) - 0.5) * 0.16, z: z + (hash(index, 4) - 0.5) * 0.12, turn, wetness: 0, level: EMPTY_TILE.soil, compost: 0, look: "", age: 0, shiver: 0, ducks: false, low: 0, bitten: 0, eaten: null as number | null, shown: -1 };
  });

  function placeCrop(drawn: (typeof tiles)[number], { crop, quality }: { readonly crop: CropId; readonly quality: Quality | null }, stage: GrowthStage, tile: number): void {
    const size = LOOK[crop][stage].scale * QUALITY_SIZE[quality ?? "normal"];
    const { lift } = LOOK[crop][stage];
    const { wide, tall } = popScale(drawn.age);
    lean.setFromAxisAngle(sideways, drawn.shiver > 0 ? Math.sin(time * SHIVER.rate) * SHIVER.turn : 0).multiply(drawn.turn);
    matrix.compose(at.set(drawn.x, lift, drawn.z), lean, scale.set(size * wide, size * tall * (1 - DUCK.share * drawn.low), size * wide));
    crops.draw(tile, crop, stage, matrix, quality, drawn.bitten);
    if (quality === "golden" && Math.random() < GOLDEN_SPARKS * frameSeconds) sparkle(at);
  }

  /** Soil only on land that is owned and cleared. It rises out of the ground when it comes. */
  function raise(index: number, tile: Tile, land: Owned, seconds: number): boolean {
    const drawn = tiles[index];
    if (!drawn) return false;
    const goal = Number(isTileOpen(index, land) && !tile.overgrown);
    const before = drawn.shown;
    drawn.shown = before < 0 ? goal : before + (goal - before) * (1 - Math.exp(-RISE_RATE * seconds));
    if (Math.abs(drawn.shown - goal) < 0.002) drawn.shown = goal;
    if (drawn.shown === before) return false;
    const { x, z } = tileCenter(index);
    const wide = drawn.shown > 0 ? 0.85 + 0.15 * drawn.shown : 0;
    soil.setMatrixAt(index, matrix.compose(at.set(x, 0, z), lean.identity(), scale.set(wide, drawn.shown, wide)));
    return true;
  }

  return {
    group,
    ripeAt: crops.ripeAt,
    /** Something is eating this crop. Call every frame while it lasts. */
    shiver(tile: number): void {
      const drawn = tiles[tile];
      if (drawn) drawn.shiver = SHIVER.seconds;
    },
    /** This crop stands before something that must be seen. Call every frame while it lasts. */
    duck(tile: number): void {
      const drawn = tiles[tile];
      if (drawn) drawn.ducks = true;
    },
    /** A slug has eaten `share` of this crop, from 0 to 1. Call every frame while it eats; the bites fade after. */
    bite(tile: number, share: number): void {
      const drawn = tiles[tile];
      if (drawn) drawn.eaten = share;
    },
    /** `land`: only its tiles are drawn. */
    update(current: readonly Tile[], highlighted: number | null, seconds: number, land: Owned = HOME_ONLY): void {
      const ease = 1 - Math.exp(-SOAK_RATE * seconds);
      const settle = 1 - Math.exp(-SOIL_RATE * seconds);
      time += seconds;
      frameSeconds = seconds;
      soilTime.value = time;
      crops.clear();
      const moved = current.map((tile, index) => raise(index, tile, land, seconds)).includes(true);
      current.forEach((tile, index) => {
        const drawn = tiles[index];
        if (!drawn) return;
        drawn.wetness += (Number(tile.watered) - drawn.wetness) * ease;
        drawn.level += (tile.soil - drawn.level) * settle;
        drawn.compost += (Number(tile.composted) - drawn.compost) * settle;
        soil.setColorAt(index, soilColor(drawn.level, drawn.wetness, color));
        ground.setXYZW(index, drawn.level, drawn.compost, drawn.wetness, hash(index, 11));
        drawn.bitten = bittenNow(drawn.bitten, drawn.eaten, seconds);
        drawn.eaten = null;
        drawn.low += (Number(drawn.ducks) - drawn.low) * (1 - Math.exp(-DUCK.rate * seconds));
        drawn.ducks = false;
        if (!tile.crop) {
          Object.assign(drawn, { look: "", bitten: 0 });
          return;
        }
        const stage = growthStage(tile);
        const look = `${tile.crop}${stage}`;
        if (look !== drawn.look) Object.assign(drawn, { look, age: drawn.look === "" ? 0 : GROWN_HEAD_START, bitten: drawn.look.startsWith(tile.crop) ? drawn.bitten : 0 });
        drawn.age += seconds;
        drawn.shiver -= seconds;
        // One from a golden seed shines from the day it is planted, so both know which to guard.
        placeCrop(drawn, { crop: tile.crop, quality: tile.golden && tile.quality === null ? "golden" : tile.quality }, stage, index);
      });
      if (soil.instanceColor) soil.instanceColor.needsUpdate = true;
      if (moved) soil.instanceMatrix.needsUpdate = true;
      ground.needsUpdate = true;
      highlight.visible = highlighted !== null;
      if (highlighted !== null) {
        const { x, z } = tileCenter(highlighted);
        highlight.position.set(x, highlight.position.y, z);
      }
    },
  };
}
