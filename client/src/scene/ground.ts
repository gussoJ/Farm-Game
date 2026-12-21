import { CanvasTexture, ClampToEdgeWrapping, Color, LinearFilter, Mesh, MeshToonMaterial, PlaneGeometry, Vector2, Vector3, Vector4 } from "three";
import { ALL_ENTRANCES, FENCE_LINE, HOME_ONLY, type Owned, WORLD_BOUNDS, ZONES } from "../../../shared/world";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { EAST_FIELD } from "./land";
import { BUYING_SECONDS, eased, lampsFor, MOST_LAMPS, pathsFor, wornFor } from "./layout";
import { nightShade } from "./seeThrough";
import { fenceAround } from "./view";

export { distanceToPath, isOnField } from "./layout";

/** The painted rectangle, in meters. Beyond it the ground carries on as woodland floor. */
const PAINTED = { minX: -54, maxX: 54, minZ: -48, maxZ: 42 } as const;
const WIDTH = PAINTED.maxX - PAINTED.minX;
const DEPTH = PAINTED.maxZ - PAINTED.minZ;
/** Pixels per meter of the path map. Edges are drawn sharp in the shader, so this can stay coarse. */
const PATH_PIXELS = 8;
/** The ground reaches this far, in meters, so it always meets the fog. */
const GROUND_SIZE = 400;
/** Path edges are drawn several times, wider and fainter, so the shader has a slope to cut along. */
const SOFT_EDGE = [0.9, 0.5, 0.2, 0] as const;
/** How much the ground is lifted at night, as a share of its own color, so a dark slug reads against it. */
const MOONLIT = 0.12;
/** How far night moves the ground's color toward the night hue, and that hue. */
const NIGHT_SHIFT = 0.85;
const NIGHT_HUE = ["0.18", "0.26", "0.68"] as const;
/** The cool tint the moon adds to the ground, so the night reads blue rather than green. */
const MOON_TINT = new Color(0x2a3c9a);
/** Meters over which one kind of land blends into the next. */
const ZONE_BLUR = 3;
/** Where a lamp that is not lit this time stands, so it lights nothing. */
const NOWHERE = new Vector3(1e4, 1e4, 1);
/** The wild meadow starts this far beyond a fence, in meters, along x and along z. */
const WILD_FROM = { x: 1.5, z: 1.2 } as const;
/** Where the wild meadow east and south of the farm gives way to woodland floor and the edge of the painted ground. */
const WILD_END = { x: WORLD_BOUNDS.maxX + WILD_FROM.x, z: WORLD_BOUNDS.maxZ + WILD_FROM.z + 12 } as const;

const mix = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), t);

/** Worn ground, and the thin grass along its edge. The van's road uses the same two. */
export const EARTH = {
  dirt: mix(PALETTE.soil, PALETTE.cream, 0.28).getHex(),
  edge: mix(PALETTE.soil, PALETTE.grass, 0.3).getHex(),
} as const;

function canvas(width: number, height: number): CanvasRenderingContext2D {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const context = element.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the ground");
  return context;
}

/** Wipes a map black, in meters with the painted rectangle's corner at the origin. */
function wipe(context: CanvasRenderingContext2D): void {
  const { width, height } = context.canvas;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.filter = "none";
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.setTransform(width / WIDTH, 0, 0, height / DEPTH, (-PAINTED.minX * width) / WIDTH, (-PAINTED.minZ * height) / DEPTH);
}

function texture(context: CanvasRenderingContext2D): CanvasTexture {
  const map = new CanvasTexture(context.canvas);
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.minFilter = map.magFilter = LinearFilter;
  map.generateMipmaps = false;
  // Rows run with z, as painted.
  map.flipY = false;
  return map;
}

/** Where people walk with this land owned, as a soft white line on black. */
function paintPaths(context: CanvasRenderingContext2D, land: Owned): void {
  wipe(context);
  context.globalCompositeOperation = "lighter";
  context.lineCap = context.lineJoin = "round";
  const [paths, worn] = [pathsFor(land), wornFor(land)];
  for (const extra of SOFT_EDGE) {
    for (const { points, width, faint } of paths) {
      context.strokeStyle = `rgba(255, 0, 0, ${faint ? 0.17 : 0.25})`;
      context.lineWidth = width + extra;
      context.beginPath();
      for (const { x, z } of points) context.lineTo(x, z);
      context.stroke();
    }
    context.fillStyle = "rgba(255, 0, 0, 0.25)";
    for (const { x, z, halfWidth, halfDepth } of worn) {
      context.beginPath();
      context.roundRect(x - halfWidth - extra / 2, z - halfDepth - extra / 2, halfWidth * 2 + extra, halfDepth * 2 + extra, 0.8 + extra / 2);
      context.fill();
    }
  }
}

/** Where a zone's fence stands on one side. */
const fenceOf = (id: "east" | "south", side: "maxX" | "maxZ"): number => (ZONES.find((zone) => zone.id === id)?.[side] ?? 0) + FENCE_LINE.east - 18;

/**
 * What kind of land each place is with this land owned: red for long wild grass, green for woodland floor, blue for the barn
 * yard. The paddock and the east field are meadow once bought; beyond the outer fence the grass stays long.
 */
function paintZones(context: CanvasRenderingContext2D, land: Owned): void {
  wipe(context);
  context.filter = `blur(${ZONE_BLUR / 2}px)`;
  context.fillStyle = "#0f0";
  context.fillRect(PAINTED.minX, PAINTED.minZ, WIDTH, DEPTH);
  context.fillStyle = "#000";
  context.fillRect(WORLD_BOUNDS.minX + 13.5, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 16, PAINTED.maxZ - WORLD_BOUNDS.minZ);
  context.fillStyle = "#f00";
  const east = (land.east ? fenceOf("east", "maxX") : FENCE_LINE.east) + WILD_FROM.x;
  const south = (land.south ? fenceOf("south", "maxZ") : FENCE_LINE.south) + WILD_FROM.z;
  context.fillRect(east, FENCE_LINE.north + WILD_FROM.z, WILD_END.x - east, FENCE_LINE.south - FENCE_LINE.north + 12);
  context.fillRect(FENCE_LINE.west + WILD_FROM.x, south, FENCE_LINE.east - FENCE_LINE.west, WILD_END.z - south);
  context.fillStyle = "#00f";
  context.fillRect(-26, WORLD_BOUNDS.minZ + 2, 48, FENCE_LINE.north - WORLD_BOUNDS.minZ - 4);
}

/** A map painted for one combination of land, and the one it is changing from. */
function pair(width: number, height: number, paint: (context: CanvasRenderingContext2D, land: Owned) => void) {
  const maps = [canvas(width, height), canvas(width, height)].map((context) => ({ context, texture: texture(context) }));
  const uniforms = { before: { value: maps[0]?.texture }, after: { value: maps[1]?.texture } };
  return {
    uniforms,
    /** Paints the new land over the older of the two, and makes the newer the one changed from. */
    paint(land: Owned, instant: boolean): void {
      const [older, newer] = [maps.find(({ texture: map }) => map === uniforms.before.value), maps.find(({ texture: map }) => map === uniforms.after.value)];
      if (!older || !newer) return;
      const target = instant ? newer : older;
      paint(target.context, land);
      target.texture.needsUpdate = true;
      if (instant) return;
      uniforms.before.value = newer.texture;
      uniforms.after.value = older.texture;
    },
  };
}

const NOISE = /* glsl */ `
  vec2 slope(vec2 cell) {
    float angle = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453) * 6.2831853;
    return vec2(cos(angle), sin(angle));
  }
  // Gradient noise: smooth, with no square cells showing through.
  float bumps(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = dot(slope(cell), f);
    float b = dot(slope(cell + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(slope(cell + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
    float d = dot(slope(cell + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float hills(vec2 p) {
    return bumps(p) + 0.5 * bumps(mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + 17.0) + 0.25 * bumps(mat2(0.8, 0.6, -0.6, 0.8) * p * 4.1 - 9.0);
  }
  // A sharp step with an edge one pixel wide, so painted shapes stay crisp without stair steps.
  float cut(float edge, float value) {
    float width = max(fwidth(value), 1e-4);
    return smoothstep(edge - width, edge + width, value);
  }
`;

const PAINT = /* glsl */ `
  vec2 spot = vGround;
  vec2 mapAt = (spot - groundCorner) / groundSize;
  // Halfway through buying land, the paths and the meadow of before fade into those of after.
  float worn = mix(texture2D(pathBefore, mapAt).r, texture2D(pathAfter, mapAt).r, landChange);
  vec3 land = mix(texture2D(zoneBefore, mapAt).rgb, texture2D(zoneAfter, mapAt).rgb, landChange);
  float meadow = hills(spot * 0.075);
  float fine = hills(spot * 0.9);
  // Three meadow tones in big soft shapes, darker toward the fence and the trees, lighter in the middle.
  vec4 fence = mix(fenceBefore, fenceAfter, landChange);
  vec2 fromMiddle = abs(spot - (fence.xy + fence.zw) * 0.5) / ((fence.zw - fence.xy) * 0.5);
  float outward = smoothstep(0.45, 1.15, max(fromMiddle.x, fromMiddle.y));
  vec3 grass = mix(grassColor, grassLight, cut(0.02, meadow - outward * 0.5 + fine * 0.05));
  grass = mix(grass, grassDark, cut(0.2, -meadow + outward * 0.55 + fine * 0.05));
  // The old east field: soil furrows under the weeds, one under each row of plants.
  vec2 inField = step(fieldArea.xy, spot) * step(spot, fieldArea.zw);
  float fromRow = abs(fract((spot.y - fieldArea.y) / fieldRow + 0.5) - 0.5) * fieldRow;
  float furrow = (1.0 - cut(0.5, fromRow + fine * 0.18)) * inField.x * inField.y * cut(-0.2, hills(spot * 0.25 + 3.0));
  float wild = land.r * (0.75 + 0.25 * cut(0.0, hills(spot * 0.21 + 5.0)));
  grass = mix(grass, mix(wildColor, grassLight, cut(0.25, fine)), wild);
  grass = mix(grass, dirtDark * 0.85, furrow * 0.75);
  vec3 floorColor = mix(forestColor, forestDark, cut(0.1, hills(spot * 0.35 - 3.0) + fine * 0.15));
  grass = mix(grass, floorColor, land.g);
  grass = mix(grass, yardColor, land.b * cut(-0.15, hills(spot * 0.3 + 2.0)));
  float trodden = worn + fine * 0.16 + bumps(spot * 3.1) * 0.06;
  vec3 dirt = mix(dirtColor, dirtDark, cut(0.3, hills(spot * 0.6 + 7.0)) * 0.6);
  vec3 ground = mix(grass, dirtEdge, cut(0.46, trodden));
  ground = mix(ground, dirt, cut(0.66, trodden));
  diffuseColor.rgb *= ground;
`;

/** A soft red glow on the land near each way in, for the wave that is about to come through it. */
const DANGER = /* glsl */ `
  #include <emissivemap_fragment>
  // Moonlit ground: lifted a little at night, so dark pests stand out against it.
  // Night drains the ground's own color toward deep blue, paths included, so the lamps' pools stand out.
  // Under a lamp the ground keeps its own warm color.
  float warm = 0.0;
  for (int lamp = 0; lamp < ${MOST_LAMPS}; lamp++) warm = max(warm, 1.0 - smoothstep(lampSpot[lamp].z * 0.25, lampSpot[lamp].z * 0.75, distance(vGround, lampSpot[lamp].xy)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(${NIGHT_HUE.join(', ')}), moonlit * ${NIGHT_SHIFT.toFixed(2)} * (1.0 - warm));
  totalEmissiveRadiance += moonColor * moonlit * ${MOONLIT.toFixed(2)};
  for (int way = 0; way < ${ALL_ENTRANCES.length}; way++) {
    float near = 1.0 - smoothstep(1.5, 7.5, distance(vGround, wayOut[way]));
    float ripple = 0.85 + 0.15 * sin(dangerTime * 3.0 + distance(vGround, wayOut[way]) * 1.3);
    totalEmissiveRadiance += dangerColor * danger[way] * near * near * ripple;
  }
`;

export interface Ground {
  readonly mesh: Mesh;
  /** How strongly each way in glows red, from 0 to 1, in the order of ALL_ENTRANCES. */
  readonly danger: Float32Array;
  /** Moves the ripples on, and lifts the ground by how far into the night it is, from 0 to 1. */
  readonly tick: (seconds: number, night: number) => void;
  /** Paths, worn ground and meadows for this land owned, at once or changing over a moment as land is bought. */
  readonly setLand: (land: Owned, instant: boolean) => void;
}

/** Ground for the whole world: painted grass, worn paths, wild meadows, woodland floor, with no end in sight. */
export function createGround(): Ground {
  const material: MeshToonMaterial = toonMaterial();
  material.vertexColors = false;
  const danger = new Float32Array(ALL_ENTRANCES.length);
  const time = { value: 0 };
  const moonlit = { value: 0 };
  const change = { value: 1 };
  const paths = pair(WIDTH * PATH_PIXELS, DEPTH * PATH_PIXELS, paintPaths);
  const zones = pair(WIDTH, DEPTH, paintZones);
  const lampSpots = Array.from({ length: MOST_LAMPS }, () => NOWHERE.clone());
  // The meadow darkens toward the fence around everything owned.
  const fences = { before: { value: new Vector4() }, after: { value: new Vector4() } };
  const boxOf = (land: Owned) => {
    const { west, north, east, south } = fenceAround(land);
    return new Vector4(west, north, east, south);
  };
  const colors = {
    grassColor: PALETTE.grass,
    grassLight: mix(PALETTE.grass, PALETTE.gold, 0.34).getHex(),
    grassDark: mix(PALETTE.grass, PALETTE.leaf, 0.55).getHex(),
    wildColor: mix(PALETTE.grass, PALETTE.gold, 0.34).getHex(),
    forestColor: mix(PALETTE.leaf, PALETTE.pine, 0.45).getHex(),
    forestDark: mix(PALETTE.pine, PALETTE.mud, 0.35).getHex(),
    yardColor: mix(PALETTE.grass, PALETTE.soil, 0.3).getHex(),
    dirtColor: EARTH.dirt,
    dirtDark: mix(EARTH.dirt, PALETTE.soil, 0.45).getHex(),
    dirtEdge: EARTH.edge,
  };
  const uniforms = {
    ...Object.fromEntries(Object.entries(colors).map(([name, hex]) => [name, { value: new Color(hex) }])),
    pathBefore: paths.uniforms.before,
    pathAfter: paths.uniforms.after,
    zoneBefore: zones.uniforms.before,
    zoneAfter: zones.uniforms.after,
    landChange: change,
    groundCorner: { value: new Vector2(PAINTED.minX, PAINTED.minZ) },
    groundSize: { value: new Vector2(WIDTH, DEPTH) },
    fenceBefore: fences.before,
    fenceAfter: fences.after,
    fieldArea: { value: new Vector4(EAST_FIELD.minX, EAST_FIELD.firstRow - EAST_FIELD.row / 2, EAST_FIELD.maxX, EAST_FIELD.firstRow + EAST_FIELD.row * (EAST_FIELD.rows - 0.5)) },
    fieldRow: { value: EAST_FIELD.row },
    // Halfway out to where pests gather, so the glow sits on the land beyond the gap.
    wayOut: { value: ALL_ENTRANCES.map(({ x, z, spawn }) => new Vector2((x * 2 + spawn.x) / 3, (z * 2 + spawn.z) / 3)) },
    danger: { value: danger },
    dangerTime: time,
    moonlit,
    moonColor: { value: MOON_TINT },
    lampSpot: { value: lampSpots },
    dangerColor: { value: new Color(PALETTE.red).multiplyScalar(0.9) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;");
    const declared = Object.keys(colors).map((name) => `uniform vec3 ${name};`).join("\n");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec2 vGround;\nuniform sampler2D pathBefore;\nuniform sampler2D pathAfter;\nuniform sampler2D zoneBefore;\nuniform sampler2D zoneAfter;\nuniform float landChange;\nuniform vec2 groundCorner;\nuniform vec2 groundSize;\nuniform vec4 fenceBefore;\nuniform vec4 fenceAfter;\nuniform vec4 fieldArea;\nuniform float fieldRow;\n${declared}\nuniform vec2 wayOut[${ALL_ENTRANCES.length}];\nuniform float danger[${ALL_ENTRANCES.length}];\nuniform float dangerTime;\nuniform float moonlit;\nuniform vec3 lampSpot[${MOST_LAMPS}];\nuniform vec3 moonColor;\nuniform vec3 dangerColor;\n${NOISE}`,
      )
      .replace("#include <map_fragment>", PAINT)
      .replace("#include <emissivemap_fragment>", DANGER);
  };
  const mesh = new Mesh(new PlaneGeometry(GROUND_SIZE, GROUND_SIZE).rotateX(-Math.PI / 2), material);
  mesh.receiveShadow = true;
  let changing = 1;
  function setLand(land: Owned, instant: boolean): void {
    fences.before.value = instant ? boxOf(land) : fences.after.value;
    fences.after.value = boxOf(land);
    paths.paint(land, instant);
    zones.paint(land, instant);
    changing = instant ? 1 : 0;
    change.value = eased(changing);
    const lamps = lampsFor(land);
    lampSpots.forEach((spot, index) => {
      const lamp = lamps[index];
      spot.copy(lamp ? new Vector3(lamp.x, lamp.z, lamp.reach) : NOWHERE);
    });
  }
  setLand(HOME_ONLY, true);
  return {
    mesh,
    danger,
    tick: (seconds, night) => {
      time.value += seconds;
      moonlit.value = night;
      nightShade.value = night;
      changing = Math.min(1, changing + seconds / BUYING_SECONDS);
      change.value = eased(changing);
    },
    setLand,
  };
}
