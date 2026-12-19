import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import type { Models } from "../art/models";
import { PALETTE } from "../art/palette";
import { paint, toonMaterial } from "../art/toon";
import type { Point } from "../../../shared/state";
import type { Lob, Patch, Phase2State } from "./phase2";

/** Most globs, clods and patches at once. */
const CAPACITY = 24;
/** How high a glob and a clod fly at the top of their arc, in meters. */
const ARC = { glob: 2.4, clod: 3.2 } as const;
/** Meters across a glob and a clod. */
const SIZE = { glob: 0.34, clod: 0.42 } as const;
/** Seconds a patch takes to shrink away as it dries. */
const SPREAD = 0.25;
/** Where a patch's wobbly rim lies on average, as a share of half the square it is drawn on. */
export const PATCH_RIM = 0.82;
/** Slime green with a glowing yellow middle, so a glob is easy to follow at night. */
const GLOB = new Color(0xb8e05a);
const COLORS = { spit: new Color(0x9ccc5a).multiplyScalar(0.8), pulp: new Color(PALETTE.red).lerp(new Color(PALETTE.carrot), 0.3) } as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Meters across the square a patch is drawn on. The rules slow at full size from the first tick, so it is as wide as they say at once. */
export function patchWidth({ radius, seconds, since }: Pick<Patch, "radius" | "seconds" | "since">): number {
  return ((radius * 2) / PATCH_RIM) * (0.4 + 0.6 * clamp((seconds - since) / SPREAD));
}

/** A lumpy drop, so it does not read as a ball. */
function dropGeometry() {
  const geometry = new IcosahedronGeometry(0.5, 1);
  const position = geometry.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const bump = 1 + 0.14 * Math.sin(position.getX(index) * 11 + position.getY(index) * 7);
    position.setXYZ(index, position.getX(index) * bump, position.getY(index) * bump * 0.85, position.getZ(index) * bump * 1.2);
  }
  geometry.computeVertexNormals();
  return paint(geometry.deleteAttribute("uv"), GLOB.getHex());
}

const patchVertex = /* glsl */ `
  attribute vec4 look;
  varying vec2 spot;
  varying vec4 shape;
  void main() {
    spot = uv * 2.0 - 1.0;
    shape = look;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
/** A wobbly puddle with a darker rim and a few lighter bubbles, by its color, a seed, and how much of it is left. */
const patchFragment = /* glsl */ `
  varying vec2 spot;
  varying vec4 shape;
  void main() {
    float turn = atan(spot.y, spot.x);
    float edge = ${PATCH_RIM.toFixed(2)} + 0.08 * sin(turn * 5.0 + shape.w * 6.0) + 0.05 * sin(turn * 11.0 + shape.w);
    float away = length(spot) / edge;
    if (away > 1.0) discard;
    float rim = smoothstep(0.78, 0.95, away);
    float bubble = step(0.93, fract(sin(dot(floor(spot * 6.0), vec2(12.9, 78.2)) + shape.w) * 43758.5));
    vec3 color = shape.rgb * (1.0 - rim * 0.35) + bubble * 0.18;
    gl_FragColor = vec4(color, 0.85);
  }
`;

/** Globs and clods in the air, and the puddles and pulp they leave. Three draws for all. */
export function createLobs(models: Models) {
  const glob = new InstancedMesh(dropGeometry(), Object.assign(toonMaterial(), { emissive: GLOB.clone().multiplyScalar(0.45) }), CAPACITY);
  const clod = new InstancedMesh(paint(models.prop("Rock_2").clone(), PALETTE.mud), toonMaterial(), CAPACITY);
  const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const looks = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(DynamicDrawUsage);
  plane.setAttribute("look", looks);
  const patches = new InstancedMesh(plane, new ShaderMaterial({ vertexShader: patchVertex, fragmentShader: patchFragment, transparent: true, depthWrite: false }), CAPACITY);
  patches.renderOrder = 1;
  const meshes = [glob, clod, patches];
  for (const mesh of meshes) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
  }
  clod.castShadow = true;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const size = new Vector3();
  const at = new Vector3();
  const spin = new Vector3();

  function fly(mesh: InstancedMesh, lob: Lob, arc: number, scale: number): void {
    if (mesh.count >= CAPACITY) return;
    const t = clamp(lob.since / lob.seconds);
    at.set(lob.from.x + (lob.to.x - lob.from.x) * t, 0.6 + arc * 4 * t * (1 - t), lob.from.z + (lob.to.z - lob.from.z) * t);
    turn.setFromAxisAngle(spin.set(1, 0, 0.4).normalize(), lob.since * 9 + lob.id);
    // A glob stretches along its fall.
    const stretch = 1 + 0.35 * Math.abs(1 - 2 * t);
    mesh.setMatrixAt(mesh.count, matrix.compose(at, turn, size.set(scale, scale * stretch, scale)));
    mesh.count += 1;
  }

  function spread(patch: Patch): void {
    if (patches.count >= CAPACITY) return;
    const width = patchWidth(patch);
    patches.setMatrixAt(patches.count, matrix.compose(at.set(patch.x, 0.19, patch.z), turn.identity(), size.set(width, 1, width)));
    const { r, g, b } = COLORS[patch.kind];
    looks.setXYZW(patches.count, r, g, b, patch.id * 0.37);
    patches.count += 1;
  }

  return {
    meshes,
    /** Calls `each` with every glob in the air, for its shadow patch. */
    eachGlob(each: (at: Point) => void, { globs }: Phase2State): void {
      for (const lob of globs) {
        const t = clamp(lob.since / lob.seconds);
        each({ x: lob.from.x + (lob.to.x - lob.from.x) * t, z: lob.from.z + (lob.to.z - lob.from.z) * t });
      }
    },
    update({ globs, clods, patches: lying }: Phase2State): void {
      for (const mesh of meshes) mesh.count = 0;
      for (const each of globs) fly(glob, each, ARC.glob, SIZE.glob);
      for (const each of clods) fly(clod, each, ARC.clod, SIZE.clod);
      for (const each of lying) spread(each);
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      looks.needsUpdate = true;
    },
  };
}
