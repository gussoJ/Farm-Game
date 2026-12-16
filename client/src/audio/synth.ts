// A small sound generator: layers of simple waves and filtered noise, added together.
// The idea of describing a whole sound effect with a handful of numbers comes from ZzFX by Frank Force
// (MIT License, https://github.com/KilledByAPixel/ZzFX). This is new code; none of ZzFX is copied here.
import { nextRandom } from "../../../shared/random";

/** Samples per second of every generated sound. */
export const RATE = 44_100;

/** One value, or several that are glided through evenly over the layer's life. */
type Glide = number | readonly number[];

export interface Layer {
  readonly wave: "sine" | "triangle" | "saw" | "noise";
  /** Hertz. Noise has no pitch. */
  readonly pitch?: Glide;
  /** Strength next to the other layers. */
  readonly gain?: number;
  /** Seconds before it starts. */
  readonly at?: number;
  /** Seconds to swell up, stay, and die away. */
  readonly attack?: number;
  readonly hold?: number;
  readonly fall: number;
  /** `at` is in hertz. A higher `q` rings more. */
  readonly filter?: { readonly type: "low" | "high" | "band"; readonly at: Glide; readonly q?: number };
  readonly vibrato?: { readonly hertz: number; readonly depth: number };
  /** Plays it `count` times at uneven moments spread `over` seconds, up to `spread` octaves higher or lower. */
  readonly scatter?: { readonly count: number; readonly over: number; readonly spread?: number };
}

/** Long enough that no sound starts with a click. */
const SOFTEST_START = 0.002;
/** A fall ends 60 dB down, which is where the ear loses it. */
const FALL_RATE = Math.log(1000);
/** Samples between updates of a moving filter. */
const FILTER_STEP = 32;
const SEED = 20_261;

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    const [value, next] = nextRandom(state);
    state = next;
    return value;
  };
}

/** Where a glide is at `progress`, from 0 to 1. Moves in equal musical steps. */
function glide(values: Glide, progress: number): number {
  if (typeof values === "number") return values;
  const place = Math.min(1, progress) * (values.length - 1);
  const from = values[Math.floor(place)] ?? 0;
  const to = values[Math.ceil(place)] ?? from;
  return from === to ? from : from * (to / from) ** (place % 1);
}

/** Rounds off the jump in a saw wave, which would otherwise add harsh false notes. */
function sawEdge(phase: number, step: number): number {
  if (phase < step) return 2 * (phase / step) - (phase / step) ** 2 - 1;
  if (phase > 1 - step) return ((phase - 1) / step) ** 2 + 2 * ((phase - 1) / step) + 1;
  return 0;
}

function waveAt(wave: Layer["wave"], phase: number, step: number, random: () => number): number {
  switch (wave) {
    case "sine":
      return Math.sin(2 * Math.PI * phase);
    case "triangle":
      return 1 - 4 * Math.abs(((phase + 0.75) % 1) - 0.5);
    case "saw":
      return 2 * phase - 1 - sawEdge(phase, step);
    case "noise":
      return random() * 2 - 1;
  }
}

/** The standard two-pole filter from Robert Bristow-Johnson's Audio EQ Cookbook. */
function createFilter({ type, at, q = 0.7 }: NonNullable<Layer["filter"]>, detune: number) {
  let [a1, a2, b0, b1, b2] = [0, 0, 0, 0, 0];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  const aim = (progress: number) => {
    const turn = (2 * Math.PI * Math.min(glide(at, progress) * detune, RATE * 0.45)) / RATE;
    const [cos, alpha] = [Math.cos(turn), Math.sin(turn) / (2 * q)];
    const side = type === "low" ? (1 - cos) / 2 : (1 + cos) / 2;
    const band = type === "band";
    const a0 = 1 + alpha;
    b0 = (band ? alpha : side) / a0;
    b1 = (band ? 0 : type === "low" ? 1 - cos : -1 - cos) / a0;
    b2 = (band ? -alpha : side) / a0;
    a1 = (-2 * cos) / a0;
    a2 = (1 - alpha) / a0;
  };
  return (value: number, index: number, progress: number): number => {
    if (index === 0 || (typeof at !== "number" && index % FILTER_STEP === 0)) aim(progress);
    const out = b0 * value + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, value, y1, out];
    return out;
  };
}

interface Grain {
  readonly start: number;
  readonly gain: number;
  readonly detune: number;
}

function grainsOf({ at = 0, gain = 1, scatter }: Layer, random: () => number): readonly Grain[] {
  if (!scatter) return [{ start: at, gain, detune: 1 }];
  const { count, over, spread = 0 } = scatter;
  return Array.from({ length: count }, (_, index) => ({
    start: at + (over * (index + random())) / count,
    gain: gain * (0.3 + 0.7 * random()),
    detune: 2 ** ((random() * 2 - 1) * spread),
  }));
}

const secondsOf = ({ attack = 0, hold = 0, fall }: Layer): number => Math.max(attack, SOFTEST_START) + hold + fall;

function addGrain(out: Float32Array, layer: Layer, grain: Grain, random: () => number): void {
  const { wave, pitch = 0, hold = 0, fall, vibrato } = layer;
  const attack = Math.max(layer.attack ?? 0, SOFTEST_START);
  const seconds = secondsOf(layer);
  const filter = layer.filter && createFilter(layer.filter, grain.detune);
  const start = Math.round(grain.start * RATE);
  const length = Math.floor(seconds * RATE);
  let phase = 0;
  for (let index = 0; index < length; index += 1) {
    const time = index / RATE;
    const wobble = vibrato ? 2 ** (vibrato.depth * Math.sin(2 * Math.PI * vibrato.hertz * time)) : 1;
    const step = (glide(pitch, time / seconds) * grain.detune * wobble) / RATE;
    const raw = waveAt(wave, phase, step, random);
    phase = (phase + step) % 1;
    const falling = Math.max(0, time - attack - hold) / fall;
    const level = Math.min(1, time / attack) * Math.exp(-FALL_RATE * falling) * (1 - falling);
    const value = (filter ? filter(raw, index, time / seconds) : raw) * level * grain.gain;
    out[start + index] = (out[start + index] ?? 0) + value;
  }
}

/** Draws a sound. The same layers always give the same samples. */
export function render(layers: readonly Layer[]): Float32Array {
  const random = createRandom(SEED);
  const parts = layers.map((layer) => ({ layer, grains: grainsOf(layer, random) }));
  const seconds = parts.flatMap(({ layer, grains }) => grains.map(({ start }) => start + secondsOf(layer)));
  const out = new Float32Array(Math.ceil(Math.max(0, ...seconds) * RATE) + 1);
  for (const { layer, grains } of parts) for (const grain of grains) addGrain(out, layer, grain, random);
  return out;
}

/** Cuts a sound to `length` samples and lays what rings past the end over the beginning, so it repeats without a seam. */
export function fold(samples: Float32Array, length: number): Float32Array {
  const out = new Float32Array(length);
  samples.forEach((value, index) => (out[index % length] = (out[index % length] ?? 0) + value));
  return out;
}

/** A finished generated sound, or one round of a loop when it has a length in `seconds`. */
export function generate(layers: readonly Layer[], seconds?: number): Float32Array {
  const samples = render(layers);
  return seconds === undefined ? samples : fold(samples, Math.round(seconds * RATE));
}
