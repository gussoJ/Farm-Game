import { AlwaysDepth, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import { tileCenter } from "../../../shared/field";
import type { Taking } from "../../../shared/stealing";
import { PALETTE } from "../art/palette";

/** A ring over a crop that is being taken. */
export interface CropRing {
  readonly tile: number;
  /** Share of the ring that is filled, from 0 to 1. Full means the crop is gone. */
  readonly fill: number;
  /** How much of it shows, from 0 to 1. */
  readonly shown: number;
  /** Seconds since it burst because its thief was knocked off, or null while it still counts. */
  readonly burst: number | null;
}

/** How quickly a ring comes, follows its meal, and goes once nobody is at the crop, per second. It goes slowly, so a thief that only flinches keeps it. */
const RATE = { show: 14, fill: 12, hide: 4 } as const;
/** Less of a ring than this is not drawn. */
const UNSEEN = 0.02;
/** How long a burst is seen, in seconds, and how much wider the ring flies apart. */
const BURST = { seconds: 0.35, wider: 0.9 } as const;
/** Meters across, and how high over the soil: above the crop and its thief, and not so high that it hides the next row. */
const SIZE = 1;
const HEIGHT = 1.3;
/** From this full on the ring beats: beats a second, and how much bigger it gets on each. */
const ALARM = { from: 0.7, beats: 2.6, size: 0.14 } as const;
/** Every crop of a busy night at once, and the bursts of those just saved. */
const CAPACITY = 48;
/** Tilted to face the camera, which always looks down from the same side: up and back as in stage.ts. */
const FACING = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.atan2(10.7, 9));

const ease = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);

/** The rings a moment later: one for each crop being taken, as `takings` from the rules has them. */
export function ringsAfter(rings: readonly CropRing[], takings: readonly Taking[], seconds: number): readonly CropRing[] {
  const share = new Map(takings.map((taking) => [taking.tile, taking.share]));
  const kept = rings.flatMap((ring): readonly CropRing[] => {
    if (ring.burst !== null) return ring.burst + seconds > BURST.seconds ? [] : [{ ...ring, burst: ring.burst + seconds }];
    const wanted = share.get(ring.tile);
    if (wanted === undefined) return ring.shown < UNSEEN ? [] : [{ ...ring, shown: ring.shown * (1 - ease(RATE.hide, seconds)) }];
    return [{ ...ring, fill: ring.fill + (wanted - ring.fill) * ease(RATE.fill, seconds), shown: ring.shown + (1 - ring.shown) * ease(RATE.show, seconds) }];
  });
  const live = new Set(kept.filter((ring) => ring.burst === null).map((ring) => ring.tile));
  const fresh = takings.filter((taking) => !live.has(taking.tile)).map((taking): CropRing => ({ tile: taking.tile, fill: taking.share, shown: 0, burst: null }));
  return [...kept, ...fresh];
}

/** The thief at this crop was knocked off: its ring flies apart. */
export function burstAt(rings: readonly CropRing[], tile: number): readonly CropRing[] {
  const live = rings.find((ring) => ring.tile === tile && ring.burst === null);
  // The word can come before the first picture of the thief eating.
  return [...rings.filter((ring) => ring !== live), { tile, fill: live?.fill ?? 0, shown: 1, burst: 0 }];
}

/** The crop is gone, and its ring with it. */
export const goneAt = (rings: readonly CropRing[], tile: number): readonly CropRing[] => rings.filter((ring) => ring.tile !== tile || ring.burst !== null);

const vertexShader = /* glsl */ `
  attribute vec2 look;
  varying vec2 spot;
  varying vec2 shape;
  void main() {
    spot = uv * 2.0 - 1.0;
    shape = look;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

/** look: how full, and how far through its burst (below zero: not burst). Drawn like the stove's dial in ring.ts. */
const fragmentShader = /* glsl */ `
  uniform vec3 color;
  uniform vec3 plate;
  uniform vec3 light;
  varying vec2 spot;
  varying vec2 shape;

  float line(vec2 from, vec2 to) {
    vec2 along = to - from;
    vec2 here = spot - from;
    return length(here - along * clamp(dot(here, along) / dot(along, along), 0.0, 1.0));
  }

  void main() {
    float away = length(spot);
    float soft = fwidth(away) + 0.001;
    // Clockwise from the top.
    float turn = atan(spot.x, spot.y) / 6.2831853;
    turn = turn < 0.0 ? turn + 1.0 : turn;
    if (shape.y >= 0.0) {
      // Burst: the band breaks into eight pieces that thin out as they fly apart.
      float gone = shape.y;
      float pieces = step(gone * 0.8, abs(fract(turn * 8.0) - 0.5) * 2.0);
      float inner = mix(0.62, 0.9, gone);
      float flying = smoothstep(inner - soft, inner, away) * (1.0 - smoothstep(0.96 - soft, 0.96, away)) * pieces;
      if (flying < 0.5) discard;
      gl_FragColor = vec4(mix(light, color, smoothstep(0.0, 0.35, gone)), 1.0);
      return;
    }
    float fill = shape.x;
    float disc = 1.0 - smoothstep(0.98 - soft, 0.98, away);
    if (disc < 0.5) discard;
    float rim = smoothstep(0.88 - soft, 0.88, away);
    float band = smoothstep(0.46 - soft, 0.46, away) * (1.0 - smoothstep(0.82 - soft, 0.82, away));
    float arc = fill >= 1.0 ? 1.0 : 1.0 - smoothstep(fill - 0.004, fill + 0.004, turn);
    // A bright line where the arc ends, so how full it is reads from far off.
    float front = fill >= 1.0 ? 0.0 : 1.0 - smoothstep(0.012, 0.02, abs(turn - fill));
    vec3 shade = mix(plate, mix(plate * 2.4, mix(color, light, front), max(arc, front)), band);
    shade = mix(shade, light, rim);
    // An exclamation mark, as on the stove's warning, so it does not rely on red alone.
    float mark = min(line(vec2(0.0, 0.22), vec2(0.0, -0.02)), line(vec2(0.0, -0.2), vec2(0.0, -0.21)));
    shade = mix(light, shade, smoothstep(0.07 - soft, 0.07, mark));
    gl_FragColor = vec4(shade, disc);
  }
`;

/** Rings over every crop being taken, in the warm red of the warnings, and the burst of each whose thief is knocked off. One draw for all. */
export function createCropRings(popped: (at: Vector3) => void) {
  const geometry = new PlaneGeometry(SIZE, SIZE);
  const looks = new InstancedBufferAttribute(new Float32Array(CAPACITY * 2), 2).setUsage(DynamicDrawUsage);
  geometry.setAttribute("look", looks);
  const uniforms = {
    // Brighter than the palette, because the final tone curve dims everything, but too dark to bloom: as in ring.ts.
    color: { value: new Color(PALETTE.red).multiplyScalar(1.6) },
    plate: { value: new Color(PALETTE.slate).multiplyScalar(0.4) },
    light: { value: new Color(PALETTE.cream).multiplyScalar(1.2) },
  };
  // Always in front, and still in the depth buffer, so the outlines of things behind it do not show through.
  const mesh = new InstancedMesh(geometry, new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthFunc: AlwaysDepth }), CAPACITY);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.name = "crop rings";
  mesh.renderOrder = 10;
  mesh.count = 0;
  mesh.visible = false;
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  let rings: readonly CropRing[] = [];
  let clock = 0;

  function put({ tile, fill, shown, burst }: CropRing): void {
    if (mesh.count >= CAPACITY) return;
    const { x, z } = tileCenter(tile);
    const gone = burst === null ? -1 : burst / BURST.seconds;
    const alarm = Math.min(1, Math.max(0, (fill - ALARM.from) / (1 - ALARM.from)));
    const beat = burst === null ? Math.abs(Math.sin(clock * Math.PI * ALARM.beats)) * ALARM.size * alarm : gone * BURST.wider;
    matrix.compose(at.set(x, HEIGHT, z), FACING, size.setScalar(shown * (1 + beat)));
    mesh.setMatrixAt(mesh.count, matrix);
    looks.setXY(mesh.count, fill, gone);
    mesh.count += 1;
  }

  return {
    mesh,
    /** The thief at this crop was knocked off. */
    burst(tile: number): void {
      rings = burstAt(rings, tile);
      const { x, z } = tileCenter(tile);
      popped(at.set(x, HEIGHT, z));
    },
    /** The crop was eaten or carried off. */
    gone(tile: number): void {
      rings = goneAt(rings, tile);
    },
    update(takings: readonly Taking[], seconds: number): void {
      clock += seconds;
      rings = ringsAfter(rings, takings, seconds);
      mesh.count = 0;
      for (const ring of rings) put(ring);
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      looks.needsUpdate = true;
    },
    reset(): void {
      rings = [];
      mesh.count = 0;
      mesh.visible = false;
    },
  };
}
