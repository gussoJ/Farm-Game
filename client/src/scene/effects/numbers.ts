import {
  AlwaysDepth,
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Point } from "../../../../shared/state";
import { PALETTE } from "../../art/palette";

/** Numbers there is room for at first. With every one of them up the pool doubles. */
const CAPACITY = 24;
const MAX_DIGITS = 3;
const LIFE_SECONDS = 0.75;
/** Meters a number rises, and how tall its digits are. */
const RISE = 0.75;
const DIGIT_SIZE = 0.42;
/** Width of a digit as a share of its height. */
const DIGIT_WIDTH = 0.58;
/** The cross two weapons leave on a pest: seconds, and meters from tip to tip. Wider than a body, so its arms show past the numbers and the stars. */
const CROSS = { seconds: 0.65, size: 1.65 } as const;
const FONT = '800 92px "Baloo 2"';
const CELL = { width: 64, height: 110 } as const;

/** The digits side by side, cream with a thick dark edge so they read on grass, on soil and at night. */
function drawDigits(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CELL.width * 10;
  canvas.height = CELL.height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const draw = () => {
    const context = canvas.getContext("2d");
    if (!context) return;
    Object.assign(context, { font: FONT, textAlign: "center", textBaseline: "middle", lineJoin: "round", lineWidth: 18 });
    context.strokeStyle = `#${new Color(PALETTE.mud).multiplyScalar(0.35).getHexString()}`;
    context.fillStyle = "#ffffff";
    for (let digit = 0; digit < 10; digit += 1) {
      const spot = [String(digit), (digit + 0.5) * CELL.width, CELL.height * 0.56] as const;
      context.strokeText(...spot);
      context.fillText(...spot);
    }
    texture.needsUpdate = true;
  };
  // The page shows the same font, so it is nearly always here already. Without it, the fallback still reads.
  document.fonts.load(FONT).then(draw, draw);
  return texture;
}

const vertexShader = /* glsl */ `
  attribute vec4 spot;
  attribute vec4 glyph;
  varying vec2 vUv;
  varying vec2 vLook;
  varying vec2 vPlace;
  void main() {
    vPlace = position.xy / ${(DIGIT_WIDTH / 2).toFixed(2)};
    vUv = vec2((uv.x + glyph.x) / 10.0, uv.y);
    vLook = glyph.zw;
    vec4 at = modelViewMatrix * vec4(spot.xyz, 1.0);
    at.xy += (position.xy + vec2(glyph.y, 0.0)) * spot.w;
    gl_Position = projectionMatrix * at;
  }
`;
/** look: how much of it shows, and 0 for a plain number, 1 for a strong one and 2 for a cross, which is drawn here: four arms that narrow to their tips. */
const fragmentShader = /* glsl */ `
  uniform sampler2D digits;
  uniform vec3 plain;
  uniform vec3 strong;
  uniform vec3 light;
  uniform vec3 ink;
  varying vec2 vUv;
  varying vec2 vLook;
  varying vec2 vPlace;
  void main() {
    if (vLook.y > 1.5) {
      vec2 arm = abs(vPlace);
      float along = (arm.x + arm.y) * 0.5;
      float wide = 0.14 * (1.05 - along) - abs(arm.x - arm.y) * 0.5;
      // Open in the middle, where the pest is.
      if (wide < -0.05 || along > 1.0 || along < 0.22) discard;
      gl_FragColor = vec4(mix(ink, light, smoothstep(-0.01, 0.01, wide)), vLook.x);
      return;
    }
    vec4 color = texture2D(digits, vUv);
    color.rgb *= mix(plain, strong, vLook.y);
    color.a *= vLook.x;
    if (color.a < 0.1) discard;
    gl_FragColor = color;
  }
`;

interface Shown {
  readonly at: Vector3;
  value: number;
  strong: boolean;
  size: number;
  age: number;
  /** Whose hit it is, or null when that pest is never thrown. */
  pest: number | null;
  /** The cross of two weapons, and no number. */
  cross: boolean;
}

const lifeOf = ({ cross }: Shown): number => (cross ? CROSS.seconds : LIFE_SECONDS);

/** Scattered a little, so quick hits on one slug do not cover each other. */
const scatter = (target: Vector3, { x, y, z }: Vector3): Vector3 => target.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.3);

/**
 * Small numbers that pop out of whatever was hit and float up. All of them are one draw. `landing` is where the number
 * of a pest that is flying off its crop goes, or null for one that is not: a new number waits for it to land. `drawnAt` is where
 * any pest is drawn now, for a cross to stay on it.
 */
export function createNumbers(landing: (pest: number) => Vector3 | null, drawnAt: (pest: number) => Point | null = () => null) {
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(DIGIT_WIDTH, 1);
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute("uv", quad.getAttribute("uv"));
  const digitsOf = (room: number) => new InstancedBufferAttribute(new Float32Array(room * MAX_DIGITS * 4), 4).setUsage(DynamicDrawUsage);
  let spot = digitsOf(CAPACITY);
  let glyph = digitsOf(CAPACITY);
  geometry.setAttribute("spot", spot);
  geometry.setAttribute("glyph", glyph);
  geometry.instanceCount = 0;
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      digits: { value: drawDigits() },
      // A little brighter than white, because tone mapping takes some away. Below what glows.
      plain: { value: new Color(PALETTE.cream).multiplyScalar(1.3) },
      strong: { value: new Color(PALETTE.gold).multiplyScalar(1.45) },
      light: { value: new Color(PALETTE.blue).lerp(new Color(PALETTE.cream), 0.35).multiplyScalar(1.9) },
      ink: { value: new Color(0x1d1a22) },
    },
    transparent: true,
    // Always in front, and it says so in the depth buffer, so outlines of things behind are not drawn across it.
    depthFunc: AlwaysDepth,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  // Over the ring of a crop being taken, which is where a mole is hit.
  mesh.renderOrder = 11;
  const blank = (): Shown => ({ at: new Vector3(), value: 0, strong: false, size: 1, age: LIFE_SECONDS, pest: null, cross: false });
  const pool = Array.from({ length: CAPACITY }, blank);

  /** A number that is over. With all of them still up there are twice as many, so a new one never takes one away. */
  function unused(): Shown | undefined {
    const free = pool.find((shown) => shown.age >= lifeOf(shown));
    if (free) return free;
    const more = Array.from({ length: pool.length }, blank);
    pool.push(...more);
    // Every frame writes the digits afresh, so the new room needs none of the old.
    geometry.setAttribute("spot", (spot = digitsOf(pool.length)));
    geometry.setAttribute("glyph", (glyph = digitsOf(pool.length)));
    return more[0];
  }

  function place({ at, value, strong, size: scale, age }: Shown, first: number): number {
    const t = age / LIFE_SECONDS;
    const pop = 1 + 0.7 * Math.exp(-age * 22);
    const size = DIGIT_SIZE * pop * scale * (strong ? 1.35 : 1);
    const y = at.y + RISE * (1 - (1 - t) ** 3);
    const digits = value < 10 ? 1 : value < 100 ? 2 : MAX_DIGITS;
    for (let index = 0; index < digits; index += 1) {
      const digit = Math.floor(value / 10 ** (digits - 1 - index)) % 10;
      spot.setXYZW(first + index, at.x, y, at.z, size);
      glyph.setXYZW(first + index, digit, (index - (digits - 1) / 2) * DIGIT_WIDTH * 0.82, Math.min(1, (1 - t) * 4), Number(strong));
    }
    return digits;
  }

  /** On its pest for as long as that is there, big at first and gone at once at the end. */
  function placeCross({ at, age, pest }: Shown, index: number): number {
    const on = pest === null ? null : drawnAt(pest);
    if (on) at.set(on.x, at.y, on.z);
    spot.setXYZW(index, at.x, at.y, at.z, (CROSS.size / DIGIT_WIDTH) * (1 + 0.5 * Math.exp(-age * 20)));
    glyph.setXYZW(index, 0, 0, Math.min(1, (1 - age / CROSS.seconds) * 5), 2);
    return 1;
  }

  return {
    mesh,
    /** A cross of light on a pest that two different weapons hit, `at` its middle. */
    cross(at: Vector3, pest: number): void {
      const shown = unused();
      if (!shown) return;
      shown.at.copy(at);
      Object.assign(shown, { age: 0, pest, cross: true });
    },
    /** Shows a whole number from 0 to 999. `strong` is gold, for the final blow or a weak point; `size` makes it bigger still. */
    add(value: number, at: Vector3, strong: boolean, size = 1, pest: number | null = null): void {
      const shown = unused();
      if (!shown) return;
      scatter(shown.at, at);
      Object.assign(shown, { value: Math.min(999, Math.round(value)), strong, size, age: 0, pest, cross: false });
    },
    update(seconds: number): void {
      let drawn = 0;
      // Crosses first, so the numbers lie over them.
      for (const shown of pool) {
        if (!shown.cross || shown.age >= CROSS.seconds) continue;
        shown.age += seconds;
        if (shown.age < CROSS.seconds) drawn += placeCross(shown, drawn);
      }
      for (const shown of pool) {
        if (shown.cross || shown.age >= LIFE_SECONDS) continue;
        const spotToCome = shown.age === 0 && shown.pest !== null ? landing(shown.pest) : null;
        if (spotToCome) {
          scatter(shown.at, spotToCome);
          continue;
        }
        shown.age += seconds;
        if (shown.age < LIFE_SECONDS) drawn += place(shown, drawn);
      }
      geometry.instanceCount = drawn;
      if (drawn === 0) return;
      spot.needsUpdate = true;
      glyph.needsUpdate = true;
    },
  };
}
