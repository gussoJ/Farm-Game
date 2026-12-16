import { BoxGeometry, type BufferGeometry, Mesh, type Object3D } from "three";
import { merge } from "../art/models";
import { PALETTE } from "../art/palette";
import { paint, toonMaterial } from "../art/toon";

/**
 * Temporary boxes: no pack we have contains a vehicle. Must not ship.
 * The real one needs its wheels on y 0, its middle on the origin, its nose toward +z, and about the size in VAN_SIZE (van.ts).
 */
export function createVanObject(): Object3D {
  const box = (color: number, width: number, height: number, length: number, y: number, z: number): BufferGeometry => {
    const geometry = new BoxGeometry(width, height, length).translate(0, y, z);
    geometry.deleteAttribute("uv");
    return paint(geometry, color);
  };
  const van = new Mesh(
    merge([
      box(PALETTE.cream, 2, 1.7, 3.1, 1.25, -0.65),
      box(PALETTE.red, 2, 1.1, 1.3, 0.95, 1.55),
      box(PALETTE.slate, 2.02, 0.4, 3.4, 0.2, 0),
    ]),
    toonMaterial(),
  );
  van.castShadow = true;
  van.receiveShadow = true;
  return van;
}
