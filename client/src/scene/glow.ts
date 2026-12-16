import {
  AlwaysStencilFunc,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  type Matrix4,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  ReplaceStencilOp,
  ShaderMaterial,
} from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE } from "../art/palette";

/** Width of the line around the thing in reach, in meters, and how much of that comes and goes. */
const WIDTH = 0.062;
const BREATH = 0.014;
const BREATHS_PER_SECOND = 1.1;
const EASE_RATE = 14;
/** A little brighter than cream, but not so bright that it blooms. */
const BRIGHTNESS = 1.2;
/** Keeps the line above the ground, where a plain wider copy would sink into it. */
const GROUND = 0.03;
/** After everything solid, so the mask knows what is in front. */
const ORDER = 5;

/** Something that can be outlined. */
export interface Outlined {
  /** A closed shape, without gaps to look through. */
  readonly geometry: BufferGeometry;
  readonly matrix: Matrix4;
}

const vertexShader = /* glsl */ `
  uniform float width;
  void main() {
    vec4 place = modelMatrix * vec4(position, 1.0);
    place.xyz += normalize(mat3(modelMatrix) * normal) * width;
    place.y = max(place.y, ${GROUND.toFixed(2)});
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
  // Marks where the thing itself is, so the line is only drawn around it and never across it.
  const mask = new Mesh<BufferGeometry, MeshBasicMaterial>(
    new BufferGeometry(),
    new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: AlwaysStencilFunc,
      stencilZPass: ReplaceStencilOp,
    }),
  );
  const uniforms = { width: { value: 0 }, color: { value: new Color(PALETTE.cream).multiplyScalar(BRIGHTNESS) } };
  const line = new Mesh<BufferGeometry, ShaderMaterial>(
    new BufferGeometry(),
    new ShaderMaterial({ vertexShader, fragmentShader, uniforms, side: DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: NotEqualStencilFunc }),
  );
  const group = new Group();
  group.add(mask, line);
  group.matrixAutoUpdate = false;
  group.visible = false;
  for (const [index, mesh] of [mask, line].entries()) {
    mesh.renderOrder = ORDER + index;
    mesh.frustumCulled = false;
  }
  let shown: BufferGeometry | null = null;
  let strength = 0;
  let clock = 0;

  return {
    group,
    update(target: Outlined | null, seconds: number): void {
      clock += seconds;
      if (target && (target.geometry !== shown || !target.matrix.equals(group.matrix))) {
        shown = target.geometry;
        const outline = shells.get(shown) ?? shell(shown);
        shells.set(shown, outline);
        mask.geometry = outline;
        line.geometry = outline;
        group.matrix.copy(target.matrix);
        group.matrixWorldNeedsUpdate = true;
        strength = 0;
      }
      strength += (Number(target !== null) - strength) * (1 - Math.exp(-EASE_RATE * seconds));
      group.visible = strength > 0.03;
      uniforms.width.value = strength * (WIDTH + Math.sin(clock * Math.PI * 2 * BREATHS_PER_SECOND) * BREATH);
    },
    dispose(): void {
      mask.material.dispose();
      line.material.dispose();
      for (const outline of shells.values()) outline.dispose();
    },
  };
}
