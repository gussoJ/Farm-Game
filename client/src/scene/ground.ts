import { CanvasTexture, Color, Mesh, MeshToonMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import type { Point } from "../../../shared/state";
import { FIELD_CENTER, FIELD_COLUMNS, FIELD_ROWS, KITCHEN, TILE_SIZE, WELL, WORKBENCH } from "../../../shared/tuning";
import { noise } from "../art/noise";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";

/** Width of the painted area in meters. Beyond it the ground is plain grass in the fog. */
const PAINTED_SIZE = 34;
const PIXELS = 1024;
const WORLD_SIZE = 180;
const PATH_WIDTH = 0.75;
/** Meters over which grass patches shrink away at the edge of the painted area. */
const PATCH_FADE = 5;

const FIELD_HALF = { x: (FIELD_COLUMNS * TILE_SIZE) / 2, z: (FIELD_ROWS * TILE_SIZE) / 2 };
const FIELD_TOP = { x: FIELD_CENTER.x, z: FIELD_CENTER.z - FIELD_HALF.z - 1.1 };
export const BARN_DOOR = { x: 6, z: -13 } as const;

/** The gateway in the fence, where the van stops beside the crate. */
const GATEWAY = { x: 14, z: KITCHEN.crate.z } as const;

/** Where people walk every day: well to field, field to kitchen, all around the counter, to the barn, to the van, and to the workbench. */
const PATHS: readonly (readonly [Point, Point])[] = [
  [WELL, { x: -4.6, z: FIELD_TOP.z }],
  [{ x: -4.6, z: FIELD_TOP.z }, { x: 5, z: FIELD_TOP.z }],
  [{ x: 5, z: FIELD_TOP.z }, { x: 5.4, z: -6.8 }],
  [{ x: 2.6, z: -7.3 }, { x: 10, z: -6.7 }],
  [{ x: 2.8, z: -7.9 }, { x: 9, z: -7.7 }],
  [{ x: 3, z: -8.7 }, { x: 8.6, z: -8.5 }],
  [{ x: 8.6, z: -8.5 }, { x: 7, z: -10.6 }],
  [{ x: 7, z: -10.6 }, BARN_DOOR],
  [{ x: 10, z: -6.9 }, GATEWAY],
  [{ x: 10, z: -7.9 }, { x: GATEWAY.x, z: GATEWAY.z - 0.6 }],
  [{ x: -4.8, z: FIELD_TOP.z }, { x: -5.6, z: 2.2 }],
  [{ x: -5.6, z: 2.2 }, { x: -7, z: WORKBENCH.z + 1.1 }],
  [{ x: -7, z: WORKBENCH.z + 1.1 }, { x: -9.8, z: WORKBENCH.z + 1.2 }],
  [{ x: -7.4, z: WORKBENCH.z + 0.3 }, { x: -9.6, z: WORKBENCH.z + 0.2 }],
];

function distanceToSegment({ x, z }: Point, [from, to]: readonly [Point, Point]): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const t = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - from.x - dx * t, z - from.z - dz * t);
}

/** Meters to the closest worn path. */
export function distanceToPath(point: Point): number {
  return Math.min(...PATHS.map((path) => distanceToSegment(point, path)));
}

/** Meters outside the field's edge. Zero or less is on it. */
function distanceToField({ x, z }: Point): number {
  return Math.max(Math.abs(x - FIELD_CENTER.x) - FIELD_HALF.x, Math.abs(z - FIELD_CENTER.z) - FIELD_HALF.z);
}

export function isOnField({ x, z }: Point, margin: number): boolean {
  return Math.abs(x - FIELD_CENTER.x) < FIELD_HALF.x + margin && Math.abs(z - FIELD_CENTER.z) < FIELD_HALF.z + margin;
}

const mix = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), t);

/** Worn ground, and the thin grass along its edge. The van's road uses the same two. */
export const EARTH = {
  dirt: mix(PALETTE.soil, PALETTE.cream, 0.28).getHex(),
  edge: mix(PALETTE.soil, PALETTE.grass, 0.3).getHex(),
} as const;

/** Paints grass in three close greens, with worn dirt where people walk. Never one flat color. */
function paintGround(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = PIXELS;
  canvas.height = PIXELS;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the ground");
  const image = context.createImageData(PIXELS, PIXELS);

  const grass = new Color(PALETTE.grass);
  const tones = {
    light: mix(PALETTE.grass, PALETTE.gold, 0.16),
    dark: mix(PALETTE.grass, PALETTE.leaf, 0.35),
    dirt: new Color(EARTH.dirt),
    dirtEdge: new Color(EARTH.edge),
  };
  const bytes = (color: Color) => {
    const hex = color.getHex(SRGBColorSpace);
    return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255] as const;
  };
  const paint = { grass: bytes(grass), light: bytes(tones.light), dark: bytes(tones.dark), dirt: bytes(tones.dirt), dirtEdge: bytes(tones.dirtEdge) };

  for (let row = 0; row < PIXELS; row += 1) {
    for (let column = 0; column < PIXELS; column += 1) {
      const point = { x: (column / PIXELS - 0.5) * PAINTED_SIZE, z: (row / PIXELS - 0.5) * PAINTED_SIZE };
      const wobble = (noise(point.x * 1.7, point.z * 1.7) - 0.5) * 0.7 + (noise(point.x * 6, point.z * 6) - 0.5) * 0.25;
      const hills = noise(point.x * 0.35 + 9, point.z * 0.35) * 0.7 + noise(point.x * 1.3, point.z * 1.3 + 4) * 0.3;
      // Patches shrink away toward the edge, so the painted area has no visible border.
      const inside = PAINTED_SIZE / 2 - Math.max(Math.abs(point.x), Math.abs(point.z));
      const patch = 0.5 + (hills - 0.5) * Math.min(1, inside / PATCH_FADE);
      const worn = Math.min(distanceToPath(point), distanceToField(point) + PATH_WIDTH * 0.55) + wobble;
      let tone: readonly [number, number, number] = paint.grass;
      if (worn < PATH_WIDTH - 0.22) tone = paint.dirt;
      else if (worn < PATH_WIDTH) tone = paint.dirtEdge;
      else if (patch > 0.62) tone = paint.light;
      else if (patch < 0.36) tone = paint.dark;
      const at = (row * PIXELS + column) * 4;
      image.data.set([...tone, 255], at);
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createGround(): readonly Mesh[] {
  const { gradientMap } = toonMaterial();
  const near = new Mesh(
    new PlaneGeometry(PAINTED_SIZE, PAINTED_SIZE),
    new MeshToonMaterial({ gradientMap, map: paintGround() }),
  );
  const far = new Mesh(new PlaneGeometry(WORLD_SIZE, WORLD_SIZE), new MeshToonMaterial({ gradientMap, color: PALETTE.grass }));
  // Low enough that the two surfaces can never flicker against each other.
  far.position.y = -0.06;
  for (const mesh of [near, far]) {
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
  }
  return [near, far];
}
