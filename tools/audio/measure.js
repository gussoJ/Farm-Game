import { loudness, peak } from "../../client/src/audio/loudness";

const WINDOW = 2048;
const HOP = 512;

const decibels = (gain) => 20 * Math.log10(gain);

/** Fourier transform of one stretch of sound. Returns the power at each of WINDOW / 2 evenly spaced pitches. */
function powers(samples, start) {
  const real = Float64Array.from({ length: WINDOW }, (_, at) => (samples[start + at] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * at) / WINDOW)));
  const imaginary = new Float64Array(WINDOW);
  for (let at = 1, mirror = 0; at < WINDOW; at += 1) {
    let bit = WINDOW >> 1;
    for (; mirror & bit; bit >>= 1) mirror ^= bit;
    mirror ^= bit;
    if (at < mirror) [real[at], real[mirror]] = [real[mirror], real[at]];
  }
  for (let size = 2; size <= WINDOW; size *= 2) {
    for (let at = 0; at < WINDOW; at += 1) {
      const step = at % size;
      if (step >= size / 2) continue;
      const turn = (-2 * Math.PI * step) / size;
      const pair = at + size / 2;
      const r = real[pair] * Math.cos(turn) - imaginary[pair] * Math.sin(turn);
      const i = real[pair] * Math.sin(turn) + imaginary[pair] * Math.cos(turn);
      [real[pair], imaginary[pair]] = [real[at] - r, imaginary[at] - i];
      real[at] += r;
      imaginary[at] += i;
    }
  }
  return real.subarray(0, WINDOW / 2).map((value, at) => value ** 2 + imaginary[at] ** 2);
}

/** Plays a buffer through the browser's own audio engine, faster than real time, and measures what comes out. */
export async function measure(buffer) {
  const context = new OfflineAudioContext(1, buffer.length, buffer.sampleRate);
  const source = new AudioBufferSourceNode(context, { buffer });
  source.connect(context.destination);
  source.start();
  const samples = (await context.startRendering()).getChannelData(0);

  const spectrogram = [];
  for (let start = 0; start === 0 || start + HOP < samples.length; start += HOP) spectrogram.push(powers(samples, start - WINDOW / 4));
  const spectrum = spectrogram.reduce((sum, column) => sum.map((value, at) => value + column[at]), new Float64Array(WINDOW / 2));
  const hertz = buffer.sampleRate / WINDOW;
  const strongest = spectrum.indexOf(Math.max(...spectrum)) * hertz;
  const total = spectrum.reduce((sum, value) => sum + value, 0);
  const sumSquares = samples.reduce((sum, value) => sum + value ** 2, 0);
  return {
    samples,
    spectrogram,
    hertz,
    loudness: loudness(samples, buffer.sampleRate),
    rms: decibels(Math.sqrt(sumSquares / samples.length)),
    peak: decibels(peak(samples)),
    seconds: samples.length / buffer.sampleRate,
    strongest,
    /** Share of all energy in the single narrow band above 2.5 kHz that has the most. High means a piercing tone. */
    piercing: Math.max(...spectrum.map((value, at) => (at * hertz < 2500 ? 0 : value + (spectrum[at - 1] ?? 0) + (spectrum[at + 1] ?? 0)))) / total,
  };
}
