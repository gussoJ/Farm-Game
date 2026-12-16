import { type PerspectiveCamera, ShaderMaterial, Vector2, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/*
 * On any flat surface, one over the distance changes evenly across the screen. Wherever it does not,
 * there is an edge: a silhouette or a crease. That finds outlines without drawing anything twice.
 */
const fragmentShader = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2 texel;
  uniform vec2 nearFar;
  varying vec2 vUv;

  float inverseDistance(vec2 offset) {
    float depth = texture2D(tDepth, vUv + offset * texel).x;
    return mix(1.0 / nearFar.x, 1.0 / nearFar.y, depth);
  }

  void main() {
    vec4 color = texture2D(tDiffuse, vUv);
    float center = inverseDistance(vec2(0.0));
    float across = inverseDistance(vec2(1.0, 0.0)) + inverseDistance(vec2(-1.0, 0.0)) - 2.0 * center;
    float down = inverseDistance(vec2(0.0, 1.0)) + inverseDistance(vec2(0.0, -1.0)) - 2.0 * center;
    float bend = max(abs(across), abs(down)) / center;
    float edge = smoothstep(0.006, 0.02, bend);
    // Far things fade into the fog, so their outlines do too.
    edge *= 1.0 - smoothstep(22.0, 42.0, 1.0 / center);
    gl_FragColor = vec4(mix(color.rgb, color.rgb * vec3(0.3, 0.24, 0.3), edge), color.a);
  }
`;

/** Draws thin dark outlines. Needs the scene's depth, which the composer's targets carry along. */
export class OutlinePass extends Pass {
  private readonly material: ShaderMaterial;
  private readonly quad: FullScreenQuad;

  constructor(camera: PerspectiveCamera) {
    super();
    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        texel: { value: new Vector2() },
        nearFar: { value: new Vector2(camera.near, camera.far) },
      },
    });
    this.quad = new FullScreenQuad(this.material);
  }

  override setSize(width: number, height: number): void {
    (this.material.uniforms["texel"]?.value as Vector2).set(1 / width, 1 / height);
  }

  override render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget): void {
    Object.assign(this.material.uniforms["tDiffuse"] ?? {}, { value: read.texture });
    Object.assign(this.material.uniforms["tDepth"] ?? {}, { value: read.depthTexture });
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}
