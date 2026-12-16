import { BufferAttribute, type BufferGeometry, Color, DataTexture, MeshToonMaterial, NearestFilter, RedFormat } from "three";

/** Three bands of light: shadow, half light and full light. */
const RAMP = new Uint8Array([110, 190, 255]);

const ramp = new DataTexture(RAMP, RAMP.length, 1, RedFormat);
ramp.minFilter = NearestFilter;
ramp.magFilter = NearestFilter;
ramp.needsUpdate = true;

/** The one look everything shares. Colors come from the points of each model. */
export function toonMaterial(): MeshToonMaterial {
  return new MeshToonMaterial({ gradientMap: ramp, vertexColors: true });
}

/** Paints a whole piece of a model in one color. */
export function paint(geometry: BufferGeometry, hex: number): BufferGeometry {
  const color = new Color(hex);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) color.toArray(colors, index * 3);
  return geometry.setAttribute("color", new BufferAttribute(colors, 3));
}
