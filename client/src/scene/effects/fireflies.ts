import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, Points, PointsMaterial } from "three";
import { hash } from "../../art/noise";
import { PALETTE } from "../../art/palette";

const COUNT = 22;
/** How big each glow is, in meters, and how bright. */
const SIZE = 0.34;
const GLOW = 2.4;
/** Share of the rest of the way they fade in or out each second, at dusk and dawn. */
const FADE_RATE = 0.8;

/** A soft round glow. Points are squares without it. */
function softDot(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    const light = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    light.addColorStop(0, "#ffffff");
    light.addColorStop(0.22, "#bbbbbb");
    light.addColorStop(1, "#000000");
    context.fillStyle = light;
    context.fillRect(0, 0, 32, 32);
  }
  return new CanvasTexture(canvas);
}

/** Along the edge of the woods, on the sides the camera sees. */
const HOMES = Array.from({ length: COUNT }, (_, index) => {
  const across = hash(index, 91) * 2 - 1;
  const deep = 10.6 + hash(index, 92) * 4;
  const side = index % 3;
  return { x: side === 0 ? -deep : side === 1 ? deep : across * 12, z: side === 2 ? -deep : across * 9, y: 0.7 + hash(index, 93) * 1.3 };
});

/** A few slow lights that only come out at night. */
export function createFireflies() {
  const position = new BufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry().setAttribute("position", position).setAttribute("color", color);
  const points = new Points(
    geometry,
    new PointsMaterial({ map: softDot(), size: SIZE, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false }),
  );
  points.frustumCulled = false;
  points.visible = false;
  const light = new Color(PALETTE.gold).lerp(new Color(PALETTE.grass), 0.45).multiplyScalar(GLOW);
  let shown = 0;
  let time = 0;

  return {
    points,
    update(isNight: boolean, seconds: number): void {
      shown += (Number(isNight) - shown) * (1 - Math.exp(-FADE_RATE * seconds));
      points.visible = shown > 0.02;
      if (!points.visible) return;
      time += seconds;
      HOMES.forEach(({ x, y, z }, index) => {
        const own = time * (0.25 + (index % 5) * 0.05) + index * 2.1;
        position.setXYZ(index, x + Math.sin(own) * 1.1, y + Math.sin(own * 1.7) * 0.35, z + Math.cos(own * 0.8) * 1.1);
        // Dark most of the time, with a slow blink of its own.
        const blink = shown * Math.max(0, Math.sin(time * 1.1 + index * 1.9)) ** 2;
        color.setXYZ(index, light.r * blink, light.g * blink, light.b * blink);
      });
      position.needsUpdate = true;
      color.needsUpdate = true;
    },
  };
}
