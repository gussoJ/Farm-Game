import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import { growthStage, tileCenter } from "../../../shared/field";
import type { Phase, Point, Slot, Tile } from "../../../shared/state";
import {
  FARM_HALF_SIZE,
  FIELD_COLUMNS,
  FIELD_ROWS,
  NIGHT_MAX_SLUGS,
  OBSTACLES,
  SHOOTER,
  TILE_SIZE,
} from "../../../shared/tuning";
import { PALETTE } from "../art/palette";
import type { Pose } from "../net/interpolation";
import { createStage } from "./stage";

// shortcut: gray stand-ins so the rules can be played while the Quaternius downloads are blocked.
// Every mesh in this file is replaced by the real models before M1 is finished.

const TILE_COUNT = FIELD_COLUMNS * FIELD_ROWS;
const MAX_SHOTS = 64;
const DOWNED_TILT = Math.PI / 2.2;

export interface Actor extends Pose {
  readonly slot: Slot;
  readonly downed: boolean;
}

export interface Frame {
  readonly seconds: number;
  readonly phase: Phase;
  readonly focus: Point;
  readonly aim: Point | null;
  readonly actors: readonly Actor[];
  readonly slugs: readonly Pose[];
  readonly tiles: readonly Tile[];
  /** The tile that a click would affect, if any. */
  readonly highlight: number | null;
}

interface Seed extends Pose {
  readonly range: number;
}

const solid = (color: number) => new MeshStandardMaterial({ color, roughness: 0.9 });

function instances(geometry: BufferGeometry, color: number, count: number): InstancedMesh {
  const mesh = new InstancedMesh(geometry, solid(color), count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // Positions change every frame, so the bounds used to skip off-screen objects would go stale.
  mesh.frustumCulled = false;
  return mesh;
}

function flat(width: number, depth: number, color: number, height: number): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, depth), solid(color));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = height;
  return mesh;
}

export function createScene(canvas: HTMLCanvasElement) {
  const stage = createStage(canvas);
  const farmSize = FARM_HALF_SIZE * 2 + 1;
  const soil = instances(new BoxGeometry(TILE_SIZE * 0.94, 0.1, TILE_SIZE * 0.94), 0xffffff, TILE_COUNT);
  const crops = instances(new ConeGeometry(0.3, 1, 6), PALETTE.standIn, TILE_COUNT);
  const slugMeshes = instances(new SphereGeometry(0.45, 12, 8), PALETTE.standIn, NIGHT_MAX_SLUGS);
  const seedMeshes = instances(new SphereGeometry(0.09, 8, 6), PALETTE.seed, MAX_SHOTS);
  const highlight = flat(TILE_SIZE, TILE_SIZE, PALETTE.highlight, 0.08);
  (highlight.material as MeshStandardMaterial).transparent = true;
  (highlight.material as MeshStandardMaterial).opacity = 0.35;
  const bodies = ([PALETTE.playerOne, PALETTE.playerTwo] as const).map((color) => {
    const body = new Mesh(new CapsuleGeometry(0.35, 0.9), solid(color));
    const nose = new Mesh(new BoxGeometry(0.5, 0.12, 0.12), solid(PALETTE.standIn));
    nose.position.set(0.4, 0.2, 0);
    body.add(nose);
    body.rotation.order = "YXZ";
    return body;
  });
  const obstacles = OBSTACLES.map((box) => {
    const mesh = new Mesh(new BoxGeometry(box.halfWidth * 2, 1.2, box.halfDepth * 2), solid(PALETTE.standIn));
    mesh.position.set(box.x, 0.6, box.z);
    return mesh;
  });
  stage.add(flat(farmSize, farmSize, PALETTE.grass, 0), soil, crops, slugMeshes, seedMeshes, highlight);
  stage.add(...bodies, ...obstacles);

  const matrix = new Matrix4();
  const dry = new Color(PALETTE.soil);
  const wet = new Color(PALETTE.wetSoil);
  let drawnTiles: readonly Tile[] | null = null;
  let seeds: readonly Seed[] = [];

  function drawTiles(tiles: readonly Tile[]): void {
    if (tiles === drawnTiles) return;
    drawnTiles = tiles;
    tiles.forEach((tile, index) => {
      const { x, z } = tileCenter(index);
      soil.setMatrixAt(index, matrix.makeTranslation(x, 0, z));
      soil.setColorAt(index, tile.watered ? wet : dry);
      const height = tile.crop ? growthStage(tile) * 0.25 : 0;
      matrix.makeScale(height === 0 ? 0 : 1, height, height === 0 ? 0 : 1).setPosition(x, height / 2, z);
      crops.setMatrixAt(index, matrix);
    });
    soil.instanceMatrix.needsUpdate = true;
    crops.instanceMatrix.needsUpdate = true;
    if (soil.instanceColor) soil.instanceColor.needsUpdate = true;
  }

  function place(mesh: InstancedMesh, points: readonly Point[], height: number): void {
    mesh.count = Math.min(points.length, mesh.instanceMatrix.count);
    points.slice(0, mesh.count).forEach(({ x, z }, index) => {
      mesh.setMatrixAt(index, matrix.makeTranslation(x, height, z));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  function flySeeds(seconds: number): void {
    const step = SHOOTER.speed * seconds;
    seeds = seeds
      .map((seed) => ({
        ...seed,
        x: seed.x + Math.cos(seed.angle) * step,
        z: seed.z + Math.sin(seed.angle) * step,
        range: seed.range - step,
      }))
      .filter((seed) => seed.range > 0);
    place(seedMeshes, seeds, 0.8);
  }

  return {
    groundAt: (clientX: number, clientY: number) => stage.groundAt(clientX, clientY),
    shoot(from: Pose): void {
      seeds = [...seeds, { ...from, range: SHOOTER.range }].slice(-MAX_SHOTS);
    },
    /** Removes the seed that just hit something at `at`. */
    stopSeed(at: Point): void {
      const closest = seeds.reduce<Seed | undefined>((best, seed) => {
        const gap = (each: Seed) => Math.hypot(each.x - at.x, each.z - at.z);
        return best && gap(best) <= gap(seed) ? best : seed;
      }, undefined);
      seeds = seeds.filter((seed) => seed !== closest);
    },
    render(frame: Frame): void {
      drawTiles(frame.tiles);
      flySeeds(frame.seconds);
      place(slugMeshes, frame.slugs, 0.3);
      bodies.forEach((body, slot) => {
        const actor = frame.actors.find((each) => each.slot === (slot as Slot));
        body.visible = actor !== undefined;
        if (!actor) return;
        body.position.set(actor.x, actor.downed ? 0.4 : 0.8, actor.z);
        body.rotation.set(0, -actor.angle, actor.downed ? DOWNED_TILT : 0);
      });
      highlight.visible = frame.highlight !== null;
      if (frame.highlight !== null) {
        const { x, z } = tileCenter(frame.highlight);
        highlight.position.set(x, highlight.position.y, z);
      }
      stage.render(frame.focus, frame.aim, frame.phase, frame.seconds);
    },
  };
}

export type GameScene = ReturnType<typeof createScene>;
