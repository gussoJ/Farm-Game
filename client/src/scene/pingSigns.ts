import { CanvasTexture, Color, SRGBColorSpace } from "three";
import type { PingKind } from "../../../shared/state";
import { PALETTE } from "../art/palette";

/** The order of the pictures, side by side. */
export const PING_KINDS: readonly PingKind[] = ["enemy", "partner", "stove", "crate", "crop", "place"];
const CELL = 128;
/** Everything is drawn on a square 24 units wide, with a thick line and no fill, unless it says so. */
const UNITS = 24;

type Draw = (path: CanvasRenderingContext2D) => void;

const heart: Draw = (path) => {
  path.moveTo(12, 19.4);
  path.bezierCurveTo(2.5, 13, 4, 5.2, 8.4, 5.2);
  path.bezierCurveTo(10.4, 5.2, 11.6, 6.6, 12, 7.8);
  path.bezierCurveTo(12.4, 6.6, 13.6, 5.2, 15.6, 5.2);
  path.bezierCurveTo(20, 5.2, 21.5, 13, 12, 19.4);
  path.fill();
};
const flame: Draw = (path) => {
  path.moveTo(12.6, 3);
  path.bezierCurveTo(13.6, 7, 18.4, 9, 18.4, 14.2);
  path.bezierCurveTo(18.4, 18.4, 15.6, 21, 12, 21);
  path.bezierCurveTo(8.4, 21, 5.6, 18.4, 5.6, 14.6);
  path.bezierCurveTo(5.6, 11.6, 7.4, 10.2, 8.2, 8.2);
  path.bezierCurveTo(9.4, 9, 9.8, 10, 10, 11);
  path.bezierCurveTo(11.6, 9, 12.4, 6, 12.6, 3);
  path.fill();
};
const alarm: Draw = (path) => {
  path.moveTo(9.9, 3.6);
  path.lineTo(14.1, 3.6);
  path.lineTo(13.3, 14.2);
  path.lineTo(10.7, 14.2);
  path.closePath();
  path.fill();
  path.beginPath();
  path.arc(12, 18.4, 2.3, 0, Math.PI * 2);
  path.fill();
};
const box: Draw = (path) => {
  path.lineWidth = 2.2;
  path.strokeRect(4.6, 6.4, 14.8, 11.6);
  path.moveTo(4.6, 12.2);
  path.lineTo(19.4, 12.2);
  path.moveTo(9, 6.4);
  path.lineTo(9, 18);
  path.moveTo(15, 6.4);
  path.lineTo(15, 18);
  path.stroke();
};
const sprout: Draw = (path) => {
  path.lineWidth = 2.2;
  path.moveTo(12, 20.4);
  path.quadraticCurveTo(12.4, 15, 12, 11.4);
  path.stroke();
  path.beginPath();
  path.moveTo(12, 12.6);
  path.bezierCurveTo(5.4, 13.4, 3.4, 9, 3.6, 5);
  path.bezierCurveTo(8.6, 4.6, 12, 7, 12, 12.6);
  path.moveTo(12, 14.4);
  path.bezierCurveTo(12, 9.4, 15.4, 7, 20.4, 7.6);
  path.bezierCurveTo(20.4, 12.4, 17.4, 15, 12, 14.4);
  path.fill();
};
const flag: Draw = (path) => {
  path.lineWidth = 2.4;
  path.moveTo(7, 20.6);
  path.lineTo(7, 4);
  path.stroke();
  path.beginPath();
  path.moveTo(7, 4);
  path.lineTo(19.4, 8.2);
  path.lineTo(7, 12.6);
  path.fill();
};
const SIGNS: Readonly<Record<PingKind, Draw>> = { enemy: alarm, partner: heart, stove: flame, crate: box, crop: sprout, place: flag };

/** All signs in a row, dark on nothing, drawn by code so they stay sharp. */
export function drawPingSigns(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * PING_KINDS.length;
  canvas.height = CELL;
  const path = canvas.getContext("2d");
  if (path) {
    const ink = `#${new Color(PALETTE.mud).multiplyScalar(0.4).getHexString()}`;
    Object.assign(path, { fillStyle: ink, strokeStyle: ink, lineCap: "round", lineJoin: "round" });
    PING_KINDS.forEach((kind, index) => {
      path.save();
      path.translate(index * CELL, 0);
      path.scale(CELL / UNITS, CELL / UNITS);
      path.beginPath();
      SIGNS[kind](path);
      path.restore();
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
