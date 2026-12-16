/** A repeatable random number from 0 to 1 for a grid point. */
export function hash(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Soft random hills from 0 to 1, about one unit apart. */
export function noise(x: number, z: number): number {
  const left = Math.floor(x);
  const back = Math.floor(z);
  const tx = smooth(x - left);
  const tz = smooth(z - back);
  const near = hash(left, back) * (1 - tx) + hash(left + 1, back) * tx;
  const far = hash(left, back + 1) * (1 - tx) + hash(left + 1, back + 1) * tx;
  return near * (1 - tz) + far * tz;
}
