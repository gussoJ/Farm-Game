import { BackSide, BufferGeometry, Color, type Matrix4, Mesh, ShaderMaterial } from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE } from "../art/palette";

/** Width of the line around the thing in reach, in meters, and how much of that comes and goes. */
const WIDTH = 0.055;
const BREATH = 0.016;
const BREATHS_PER_SECOND = 1.1;
const EASE_RATE = 14;
/** A little brighter than cream, but not so bright that it blooms. */
const BRIGHTNESS = 1.15;

/** Something that can be outlined. */
export interface Outlined {
  readonly geometry: BufferGeometry;
  readonly matrix: Matrix4;
}

const vertexShader = /* glsl */ `
  uniform float width;
  void main() {
    vec4 place = modelMatrix * vec4(position, 1.0);
    place.xyz += normalize(mat3(modelMatrix) * normal) * width;
    gl_Position = projectionMatrix * viewMatrix * place;
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 color;
  void main() {
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** The same shape with rounded corners. The models have hard edges, where a wider copy would tear open. */
function shell(geometry: BufferGeometry): BufferGeometry {
  const bare = new BufferGeometry();
  bare.setAttribute("position", geometry.getAttribute("position"));
  bare.setIndex(geometry.getIndex());
  const joined = mergeVertices(bare, 0.002);
  joined.computeVertexNormals();
  return joined;
}

/** A light line around whatever the interact key would use. */
export function createGlow() {
  const shells = new Map<BufferGeometry, BufferGeometry>();
  const uniforms = { width: { value: 0 }, color: { value: new Color(PALETTE.cream).multiplyScalar(BRIGHTNESS) } };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, side: BackSide });
  const mesh = new Mesh<BufferGeometry, ShaderMaterial>(new BufferGeometry(), material);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  mesh.visible = false;
  let shown: BufferGeometry | null = null;
  let strength = 0;
  let clock = 0;

  return {
    mesh,
    update(target: Outlined | null, seconds: number): void {
      clock += seconds;
      const moved = target !== null && (target.geometry !== shown || target.matrix.elements[12] !== mesh.matrix.elements[12]);
      if (moved) {
        shown = target.geometry;
        const outline = shells.get(shown) ?? shell(shown);
        shells.set(shown, outline);
        mesh.geometry = outline;
        strength = 0;
      }
      if (target) mesh.matrix.copy(target.matrix);
      mesh.matrixWorldNeedsUpdate = true;
      strength += (Number(target !== null) - strength) * (1 - Math.exp(-EASE_RATE * seconds));
      mesh.visible = strength > 0.03;
      uniforms.width.value = strength * (WIDTH + Math.sin(clock * Math.PI * 2 * BREATHS_PER_SECOND) * BREATH);
    },
    dispose(): void {
      material.dispose();
      for (const outline of shells.values()) outline.dispose();
    },
  };
}
