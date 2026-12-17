import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, type MeshToonMaterial, NotEqualStencilFunc, Quaternion, ReplaceStencilOp, Vector3 } from "three";
import { hash } from "../art/noise";
import { paint, toonMaterial } from "../art/toon";
import { isOnField } from "./ground";

/** Just above the grass, and above the furrows on the field, in meters. */
const ON_GRASS = 0.03;
const ON_SOIL = 0.165;
/** Seconds a stain takes to spread out. */
const SPREAD_SECONDS = 0.12;
/** Any number that glow.ts does not use for its line. */
const STENCIL = 2;
const UP = new Vector3(0, 1, 0);
const RIM = 54;
const LOBES = 9;

/** Corners of flat triangles that face up, as x and z. */
type Flat = readonly (readonly [x: number, z: number])[];

function blob(x: number, z: number, radius: number, corners: number, rough: (corner: number) => number): Flat {
  const corner = (index: number): readonly [number, number] => {
    const angle = (index / corners) * Math.PI * 2;
    const reach = radius * rough(index % corners);
    return [x + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
  };
  return Array.from({ length: corners }, (_, index) => [[x, z], corner(index + 1), corner(index)] as const).flat();
}

/** A burst of juice about 1 m in radius, and some drops that flew further. */
export function splat(): BufferGeometry {
  // Round lobes of different lengths, like something wet that hit the ground.
  const tongue = (corner: number) => {
    const lobe = (corner / RIM) * LOBES;
    return 0.7 + Math.sin((lobe % 1) * Math.PI) ** 0.7 * (0.12 + hash(Math.floor(lobe), 41) * 0.34);
  };
  const drops = Array.from({ length: 9 }, (_, index) => {
    const angle = ((index + hash(index, 43) * 0.7) / 9) * Math.PI * 2;
    const away = 1.08 + hash(index, 44) * 0.3;
    return blob(Math.cos(angle) * away, Math.sin(angle) * away, 0.05 + hash(index, 45) * 0.07, 6, () => 1);
  });
  return flat([...blob(0, 0, 1, RIM, tongue), ...drops.flat()]);
}

/** A soft-edged puddle, 1 m in radius. */
export const puddle = (): BufferGeometry => flat(blob(0, 0, 1, 12, (corner) => 0.82 + hash(corner, 46) * 0.3));

function flat(corners: Flat): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(corners.flatMap(([x, z]) => [x, 0, z]), 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(corners.flatMap(() => [0, 1, 0]), 3));
  return paint(geometry, 0xffffff);
}

/** Lets every copy have its own strength. */
function fading(material: MeshToonMaterial): MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float strength;\nvarying float vStrength;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStrength = strength;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vStrength;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vStrength;");
  };
  return material;
}

export interface Decal {
  readonly x: number;
  readonly z: number;
  /** Which way it is stretched, in radians. */
  readonly angle: number;
  /** Half its length and half its width, in meters. */
  readonly length: number;
  readonly width: number;
  readonly color: Color;
  /** Strength at first, from 0 to 1, and the seconds until all of it has faded. */
  readonly strength: number;
  readonly life: number;
}

interface Stain {
  readonly matrix: Matrix4;
  readonly color: Color;
  strength: number;
  age: number;
  life: number;
}

/** Flat stains on the ground that fade away, in one draw. When the pool is full, the oldest makes room. */
export function createDecals(geometry: BufferGeometry, capacity: number) {
  const strengths = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute("strength", strengths);
  // Every spot on the screen is covered once, or overlapping stains would show as darker scales.
  const once = { stencilWrite: true, stencilRef: STENCIL, stencilFunc: NotEqualStencilFunc, stencilZPass: ReplaceStencilOp };
  const material = fading(Object.assign(toonMaterial(), { transparent: true, depthWrite: false, ...once }));
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.setColorAt(0, new Color());
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  const pool = Array.from({ length: capacity }, (): Stain => ({ matrix: new Matrix4(), color: new Color(), strength: 0, age: 0, life: 0 }));
  let next = 0;
  const spread = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();

  return {
    mesh,
    add({ x, z, angle, length, width, color, strength, life }: Decal): void {
      const stain = pool[next];
      next = (next + 1) % capacity;
      if (!stain) return;
      at.set(x, isOnField({ x, z }, 0) ? ON_SOIL : ON_GRASS, z);
      stain.matrix.compose(at, turn.setFromAxisAngle(UP, -angle), size.set(length, 1, width));
      stain.color.copy(color);
      stain.strength = strength;
      stain.age = 0;
      stain.life = life;
    },
    update(seconds: number): void {
      let drawn = 0;
      for (const stain of pool) {
        if (stain.age >= stain.life) continue;
        stain.age += seconds;
        if (stain.age >= stain.life) continue;
        const wide = 1 - (1 - Math.min(1, stain.age / SPREAD_SECONDS)) ** 3;
        mesh.setMatrixAt(drawn, spread.copy(stain.matrix).scale(size.set(wide, 1, wide)));
        mesh.setColorAt(drawn, stain.color);
        // Stays strong for a while, then goes slowly.
        strengths.setX(drawn, stain.strength * (1 - (stain.age / stain.life) ** 2));
        drawn += 1;
      }
      mesh.count = drawn;
      if (drawn === 0) return;
      mesh.instanceMatrix.needsUpdate = true;
      strengths.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}

export type Decals = ReturnType<typeof createDecals>;
