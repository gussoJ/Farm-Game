import { BoxGeometry, type BufferGeometry } from "three";
import { merge } from "../art/models";
import { PALETTE } from "../art/palette";
import { paint } from "../art/toon";

const box = (color: number, [width, height, length]: readonly [number, number, number], [y, z]: readonly [number, number]): BufferGeometry => {
  const geometry = new BoxGeometry(width, height, length).translate(0, y, z);
  geometry.deleteAttribute("uv");
  return paint(geometry, color);
};

/** Temporary boxes for models that have not arrived. Delete this file as soon as they do. It must not ship. */
export const STAND_INS: Readonly<Record<string, () => BufferGeometry>> = {
  Van: () => merge([box(PALETTE.cream, [2, 1.6, 4.4], [1.2, 0]), box(PALETTE.slate, [2.02, 0.5, 2.6], [0.3, 0])]),
};
