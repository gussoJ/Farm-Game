/** The stretch that decides how loud a short sound seems, in seconds. The ear adds up about this much. */
const EAR_SECONDS = 0.2;
/** Below this pitch the ear, and a laptop speaker, lose strength quickly. */
const EAR_HERTZ = 500;
/** Highest sample a leveled sound may reach. */
const CEILING = 0.89;

const toDecibels = (gain: number): number => 20 * Math.log10(gain);

export function peak(samples: Float32Array): number {
  return samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
}

/** Roughly what the ear makes of a sound: a gentle cut of the low end, close to the A curve used in noise meters. */
function earWeighted(samples: Float32Array, rate: number): Float32Array {
  const keep = 1 / (1 + (2 * Math.PI * EAR_HERTZ) / rate);
  let before = 0;
  let out = 0;
  return samples.map((value) => {
    out = keep * (out + value - before);
    before = value;
    return out;
  });
}

/** Loudness of the loudest stretch, in decibels below full scale. */
export function loudness(samples: Float32Array, rate: number): number {
  const heard = earWeighted(samples, rate);
  const stretch = Math.round(EAR_SECONDS * rate);
  let sum = 0;
  let most = 0;
  heard.forEach((value, index) => {
    sum += value ** 2 - (heard[index - stretch] ?? 0) ** 2;
    most = Math.max(most, sum);
  });
  return toDecibels(Math.sqrt(most / stretch));
}

/** Scales a sound to the loudness asked for, stopping short of clipping. Works the same for a generated sound and a file. */
export function leveled(samples: Float32Array, rate: number, decibels: number): Float32Array {
  const highest = peak(samples);
  if (highest === 0) return samples;
  const gain = Math.min(10 ** ((decibels - loudness(samples, rate)) / 20), CEILING / highest);
  return samples.map((value) => value * gain);
}
